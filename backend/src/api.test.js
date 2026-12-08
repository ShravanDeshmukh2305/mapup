import test from "node:test";
import assert from "node:assert/strict";
import WebSocket from "ws";
import { createServer } from "./server.js";

const square = [
  [10, 10],
  [10, 11],
  [11, 11],
  [11, 10],
  [10, 10]
];

const restricted = [
  [10.4, 10.4],
  [10.4, 10.6],
  [10.6, 10.6],
  [10.6, 10.4],
  [10.4, 10.4]
];

let ctx;
let base;

function assertTime(body) {
  assert.match(body.time_ns, /^\d+$/);
}

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const body = await response.json();
  assertTime(body);
  return { status: response.status, body };
}

function collectMessages(socket) {
  const messages = [];
  socket.on("message", (data) => {
    messages.push(JSON.parse(data.toString()));
  });
  return {
    messages,
    waitFor(count, timeout = 2000) {
      return new Promise((resolve, reject) => {
        const started = Date.now();
        const timer = setInterval(() => {
          if (messages.length >= count) {
            clearInterval(timer);
            resolve(messages.slice());
          } else if (Date.now() - started > timeout) {
            clearInterval(timer);
            reject(new Error(`expected ${count} alerts, received ${messages.length}`));
          }
        }, 15);
      });
    }
  };
}

test.before(async () => {
  ctx = await createServer({ memory: true });
  await new Promise((resolve) => ctx.server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${ctx.server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve, reject) => {
    ctx.wss.close((error) => {
      if (error) reject(error);
      else ctx.server.close(resolve);
    });
  });
});

test("geofence, vehicle, location, alert, and history flow", async () => {
  const invalid = await request("/geofences", {
    method: "POST",
    body: JSON.stringify({
      name: "Open zone",
      coordinates: square.slice(0, -1),
      category: "delivery_zone"
    })
  });
  assert.equal(invalid.status, 400);

  const delivery = await request("/geofences", {
    method: "POST",
    body: JSON.stringify({
      name: "Downtown Delivery Zone",
      description: "Main delivery area",
      coordinates: square,
      category: "delivery_zone"
    })
  });
  assert.equal(delivery.status, 201);
  assert.equal(delivery.body.name, "Downtown Delivery Zone");
  assert.equal(delivery.body.status, "active");
  assert.match(delivery.body.id, /^geo_/);

  const restrictedZone = await request("/geofences", {
    method: "POST",
    body: JSON.stringify({
      name: "Yard",
      coordinates: restricted,
      category: "restricted_zone"
    })
  });
  assert.equal(restrictedZone.status, 201);

  const filtered = await request("/geofences?category=restricted_zone");
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.geofences.length, 1);
  assert.equal(filtered.body.geofences[0].category, "restricted_zone");

  const vehicle = await request("/vehicles", {
    method: "POST",
    body: JSON.stringify({
      vehicle_number: "KA-01-AB-1234",
      driver_name: "John Doe",
      vehicle_type: "truck",
      phone: "+1234567890"
    })
  });
  assert.equal(vehicle.status, 201);
  assert.match(vehicle.body.id, /^veh_/);

  const duplicate = await request("/vehicles", {
    method: "POST",
    body: JSON.stringify({
      vehicle_number: "KA-01-AB-1234",
      driver_name: "Jane Doe",
      vehicle_type: "car",
      phone: "+1987654321"
    })
  });
  assert.equal(duplicate.status, 409);

  const listed = await request("/vehicles");
  assert.equal(listed.body.vehicles.length, 1);
  assert.equal(listed.body.vehicles[0].driver_name, "John Doe");

  const missing = await request("/vehicles/location", {
    method: "POST",
    body: JSON.stringify({
      vehicle_id: "veh_missing",
      latitude: 10.5,
      longitude: 10.5,
      timestamp: "2025-01-15T10:35:00Z"
    })
  });
  assert.equal(missing.status, 404);

  const rule = await request("/alerts/configure", {
    method: "POST",
    body: JSON.stringify({
      geofence_id: restrictedZone.body.id,
      vehicle_id: vehicle.body.id,
      event_type: "entry"
    })
  });
  assert.equal(rule.status, 201);
  assert.equal(rule.body.event_type, "entry");
  assert.equal(rule.body.status, "active");

  const allVehiclesRule = await request("/alerts/configure", {
    method: "POST",
    body: JSON.stringify({
      geofence_id: delivery.body.id,
      event_type: "both"
    })
  });
  assert.equal(allVehiclesRule.status, 201);
  assert.equal(allVehiclesRule.body.vehicle_id, null);

  const socket = new WebSocket(base.replace("http", "ws") + "/ws/alerts");
  await new Promise((resolve, reject) => {
    socket.once("open", resolve);
    socket.once("error", reject);
  });
  const feed = collectMessages(socket);

  const inside = await request("/vehicles/location", {
    method: "POST",
    body: JSON.stringify({
      vehicle_id: vehicle.body.id,
      latitude: 10.5,
      longitude: 10.5,
      timestamp: "2025-01-15T10:35:00Z"
    })
  });
  assert.equal(inside.status, 200);
  assert.equal(inside.body.location_updated, true);
  assert.equal(inside.body.current_geofences.length, 2);
  assert.ok(inside.body.current_geofences.every((item) => item.status === "inside"));

  const entryMessages = await feed.waitFor(2);
  const categories = entryMessages.map((item) => item.geofence.category).sort();
  assert.deepEqual(categories, ["delivery_zone", "restricted_zone"]);
  assert.equal(entryMessages[0].vehicle.vehicle_number, "KA-01-AB-1234");
  assert.equal(entryMessages[0].location.latitude, 10.5);

  const stillInside = await request("/vehicles/location", {
    method: "POST",
    body: JSON.stringify({
      vehicle_id: vehicle.body.id,
      latitude: 10.52,
      longitude: 10.52,
      timestamp: "2025-01-15T10:36:00Z"
    })
  });
  assert.equal(stillInside.body.current_geofences.length, 2);

  const partial = await request("/vehicles/location", {
    method: "POST",
    body: JSON.stringify({
      vehicle_id: vehicle.body.id,
      latitude: 10.2,
      longitude: 10.2,
      timestamp: "2025-01-15T10:40:00Z"
    })
  });
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal(feed.messages.length, 2);
  assert.equal(partial.body.current_geofences.length, 1);
  assert.equal(partial.body.current_geofences[0].geofence_id, delivery.body.id);

  const outside = await request("/vehicles/location", {
    method: "POST",
    body: JSON.stringify({
      vehicle_id: vehicle.body.id,
      latitude: 12,
      longitude: 12,
      timestamp: "2025-01-15T10:45:00Z"
    })
  });
  assert.equal(outside.body.current_geofences.length, 0);
  const afterExit = await feed.waitFor(3);
  const exitMessage = afterExit[2];
  assert.equal(exitMessage.event_type, "exit");
  assert.equal(exitMessage.geofence.geofence_id, delivery.body.id);

  const current = await request(`/vehicles/location/${vehicle.body.id}`);
  assert.equal(current.status, 200);
  assert.equal(current.body.current_location.latitude, 12);
  assert.equal(current.body.current_geofences.length, 0);

  const alerts = await request(`/alerts?geofence_id=${restrictedZone.body.id}`);
  assert.equal(alerts.body.alerts.length, 1);
  assert.equal(alerts.body.alerts[0].geofence_name, "Yard");
  assert.equal(alerts.body.alerts[0].vehicle_number, "KA-01-AB-1234");

  const history = await request(`/violations/history?vehicle_id=${vehicle.body.id}&limit=2`);
  assert.equal(history.body.violations.length, 2);
  assert.ok(history.body.total_count >= 3);
  assert.ok(history.body.violations.every((item) => item.vehicle_number === "KA-01-AB-1234"));

  const dated = await request("/violations/history?start_date=2025-01-15T10:44:00Z&end_date=2025-01-15T10:46:00Z");
  assert.equal(dated.body.total_count, 1);
  assert.equal(dated.body.violations[0].event_type, "exit");

  socket.close();
});
