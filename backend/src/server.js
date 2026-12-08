import express from "express";
import cors from "cors";
import http from "http";
import { WebSocket, WebSocketServer } from "ws";
import { openStore } from "./store.js";
import { ALERT_EVENT_TYPES, GEOFENCE_CATEGORIES, normalizeCoordinates, pointInPolygon } from "./geo.js";
import { HttpError } from "./errors.js";
import { elapsedNs } from "./time.js";
import { createId } from "./ids.js";

const locationLocks = new Map();

function withVehicleLock(vehicleId, task) {
  const previous = locationLocks.get(vehicleId) || Promise.resolve();
  const run = previous.then(task, task);
  locationLocks.set(vehicleId, run.then(() => {}, () => {}));
  return run;
}

function send(req, res, status, payload) {
  res.status(status).json({ ...payload, time_ns: elapsedNs(req.startNs) });
}

function route(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

function requiredString(value, field) {
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpError(400, `${field} is required`);
  }
  return value.trim();
}

function requireFiniteNumber(value, field) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new HttpError(400, `${field} must be a number`);
  }
  return value;
}

function parseTimestamp(value, field) {
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpError(400, `${field} is required`);
  }
  if (Number.isNaN(Date.parse(value))) {
    throw new HttpError(400, `${field} must be a valid ISO 8601 timestamp`);
  }
  return value;
}

function parseLimit(value) {
  if (value === undefined || value === "") return 50;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1) {
    throw new HttpError(400, "limit must be a positive integer");
  }
  return Math.min(limit, 500);
}

function parseOptionalInstant(value, field) {
  if (value === undefined || value === "") return undefined;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new HttpError(400, `${field} must be a valid ISO 8601 timestamp`);
  return ms;
}

function ruleMatches(rule, geofenceId, vehicleId, eventType) {
  if (rule.status !== "active") return false;
  if (rule.geofence_id !== geofenceId) return false;
  if (rule.vehicle_id && rule.vehicle_id !== vehicleId) return false;
  return rule.event_type === "both" || rule.event_type === eventType;
}

export async function createServer({ memory = false } = {}) {
  const store = await openStore({ memory });
  const app = express();

  app.use((req, res, next) => {
    req.startNs = process.hrtime.bigint();
    next();
  });
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws/alerts" });

  wss.on("connection", (socket) => {
    socket.isAlive = true;
    socket.on("pong", () => {
      socket.isAlive = true;
    });
    socket.on("error", () => {
      socket.terminate();
    });
  });

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.isAlive) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
    }
  }, 30000);
  heartbeat.unref();

  function broadcastAlert(message) {
    const payload = JSON.stringify(message);
    for (const socket of wss.clients) {
      if (socket.readyState === WebSocket.OPEN) socket.send(payload);
    }
  }

  app.get("/health", route(async (req, res) => {
    send(req, res, 200, { status: "ok", store: store.mode });
  }));

  app.post("/geofences", route(async (req, res) => {
    const name = requiredString(req.body?.name, "name");
    const category = requiredString(req.body?.category, "category");
    if (!GEOFENCE_CATEGORIES.includes(category)) {
      throw new HttpError(400, "category must be one of: delivery_zone, restricted_zone, toll_zone, customer_area");
    }
    let description = "";
    if (req.body?.description !== undefined && req.body?.description !== null) {
      if (typeof req.body.description !== "string") {
        throw new HttpError(400, "description must be a string");
      }
      description = req.body.description;
    }
    let coordinates;
    try {
      coordinates = normalizeCoordinates(req.body?.coordinates);
    } catch (error) {
      throw new HttpError(error.status || 400, error.message);
    }

    const geofence = {
      id: createId("geo"),
      name,
      description,
      coordinates,
      category,
      status: "active",
      created_at: new Date().toISOString()
    };
    await store.insertGeofence(geofence);
    send(req, res, 201, { id: geofence.id, name: geofence.name, status: geofence.status });
  }));

  app.get("/geofences", route(async (req, res) => {
    const category = req.query.category ? String(req.query.category) : "";
    if (category && !GEOFENCE_CATEGORIES.includes(category)) {
      throw new HttpError(400, "category must be one of: delivery_zone, restricted_zone, toll_zone, customer_area");
    }
    const geofences = await store.listGeofences({ category: category || undefined });
    send(req, res, 200, {
      geofences: geofences.map((geofence) => ({
        id: geofence.id,
        name: geofence.name,
        description: geofence.description,
        coordinates: geofence.coordinates,
        category: geofence.category,
        created_at: geofence.created_at
      }))
    });
  }));

  app.post("/vehicles", route(async (req, res) => {
    const vehicle = {
      id: createId("veh"),
      vehicle_number: requiredString(req.body?.vehicle_number, "vehicle_number"),
      driver_name: requiredString(req.body?.driver_name, "driver_name"),
      vehicle_type: requiredString(req.body?.vehicle_type, "vehicle_type"),
      phone: requiredString(req.body?.phone, "phone"),
      status: "active",
      created_at: new Date().toISOString()
    };
    await store.insertVehicle(vehicle);
    send(req, res, 201, {
      id: vehicle.id,
      vehicle_number: vehicle.vehicle_number,
      status: vehicle.status
    });
  }));

  app.get("/vehicles", route(async (req, res) => {
    const vehicles = await store.listVehicles();
    send(req, res, 200, {
      vehicles: vehicles.map((vehicle) => ({
        id: vehicle.id,
        vehicle_number: vehicle.vehicle_number,
        driver_name: vehicle.driver_name,
        vehicle_type: vehicle.vehicle_type,
        phone: vehicle.phone,
        status: vehicle.status,
        created_at: vehicle.created_at
      }))
    });
  }));

  app.post("/vehicles/location", route(async (req, res) => {
    const vehicleId = requiredString(req.body?.vehicle_id, "vehicle_id");
    const latitude = requireFiniteNumber(req.body?.latitude, "latitude");
    const longitude = requireFiniteNumber(req.body?.longitude, "longitude");
    const timestamp = parseTimestamp(req.body?.timestamp, "timestamp");
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new HttpError(400, "latitude or longitude is outside the valid range");
    }

    const result = await withVehicleLock(vehicleId, async () => {
      const vehicle = await store.getVehicle(vehicleId);
      if (!vehicle) throw new HttpError(404, "Vehicle not found");

      const geofences = await store.listGeofences();
      const previous = await store.getLocation(vehicleId);
      const previousIds = new Set(previous?.geofence_ids || []);
      const currentGeofences = geofences.filter((geofence) => pointInPolygon(latitude, longitude, geofence.coordinates));
      const currentIds = new Set(currentGeofences.map((geofence) => geofence.id));

      await store.saveLocation({
        vehicle_id: vehicleId,
        latitude,
        longitude,
        timestamp,
        geofence_ids: [...currentIds]
      });

      // No earlier fix means the vehicle was outside every fence. The first ping inside a zone is an entry.
      const events = [];
      for (const geofence of currentGeofences) {
        if (!previousIds.has(geofence.id)) events.push({ geofence, event_type: "entry" });
      }
      for (const geofence of geofences) {
        if (previousIds.has(geofence.id) && !currentIds.has(geofence.id)) {
          events.push({ geofence, event_type: "exit" });
        }
      }

      const rules = await store.listAlerts();
      for (const event of events) {
        const violation = {
          id: createId("viol"),
          vehicle_id: vehicleId,
          vehicle_number: vehicle.vehicle_number,
          geofence_id: event.geofence.id,
          geofence_name: event.geofence.name,
          event_type: event.event_type,
          latitude,
          longitude,
          timestamp
        };
        await store.insertViolation(violation);

        const matched = rules.some((rule) => ruleMatches(rule, event.geofence.id, vehicleId, event.event_type));
        if (!matched) continue;

        const message = {
          event_id: createId("evt"),
          event_type: event.event_type,
          timestamp,
          vehicle: {
            vehicle_id: vehicleId,
            vehicle_number: vehicle.vehicle_number,
            driver_name: vehicle.driver_name
          },
          geofence: {
            geofence_id: event.geofence.id,
            geofence_name: event.geofence.name,
            category: event.geofence.category
          },
          location: { latitude, longitude }
        };
        await store.insertAlertEvent(message);
        // Deliver after the handler continues so the HTTP response is not waiting on clients.
        setImmediate(() => {
          try {
            broadcastAlert(message);
          } catch (error) {
            console.error("Alert broadcast failed:", error.message);
          }
        });
      }

      return {
        vehicle_id: vehicleId,
        location_updated: true,
        current_geofences: currentGeofences.map((geofence) => ({
          geofence_id: geofence.id,
          geofence_name: geofence.name,
          status: "inside"
        }))
      };
    });

    send(req, res, 200, result);
  }));

  app.get("/vehicles/location/:vehicle_id", route(async (req, res) => {
    const vehicle = await store.getVehicle(req.params.vehicle_id);
    if (!vehicle) throw new HttpError(404, "Vehicle not found");
    const location = await store.getLocation(vehicle.id);
    const geofences = location ? await store.listGeofences() : [];
    const currentGeofences = location
      ? geofences
        .filter((geofence) => (location.geofence_ids || []).includes(geofence.id))
        .map((geofence) => ({
          geofence_id: geofence.id,
          geofence_name: geofence.name,
          category: geofence.category
        }))
      : [];

    send(req, res, 200, {
      vehicle_id: vehicle.id,
      vehicle_number: vehicle.vehicle_number,
      current_location: location
        ? {
          latitude: location.latitude,
          longitude: location.longitude,
          timestamp: location.timestamp
        }
        : null,
      current_geofences: currentGeofences
    });
  }));

  app.post("/alerts/configure", route(async (req, res) => {
    const geofenceId = requiredString(req.body?.geofence_id, "geofence_id");
    const eventType = requiredString(req.body?.event_type, "event_type");
    if (!ALERT_EVENT_TYPES.includes(eventType)) {
      throw new HttpError(400, "event_type must be one of: entry, exit, both");
    }
    const geofence = await store.getGeofence(geofenceId);
    if (!geofence) throw new HttpError(404, "Geofence not found");

    let vehicleId = null;
    if (req.body?.vehicle_id !== undefined && req.body?.vehicle_id !== null && req.body?.vehicle_id !== "") {
      vehicleId = requiredString(req.body.vehicle_id, "vehicle_id");
      const vehicle = await store.getVehicle(vehicleId);
      if (!vehicle) throw new HttpError(404, "Vehicle not found");
    }

    const alert = {
      alert_id: createId("alert"),
      geofence_id: geofenceId,
      vehicle_id: vehicleId,
      event_type: eventType,
      status: "active",
      created_at: new Date().toISOString()
    };
    await store.insertAlert(alert);
    send(req, res, 201, {
      alert_id: alert.alert_id,
      geofence_id: alert.geofence_id,
      vehicle_id: alert.vehicle_id,
      event_type: alert.event_type,
      status: alert.status
    });
  }));

  app.get("/alerts", route(async (req, res) => {
    const geofenceId = req.query.geofence_id ? String(req.query.geofence_id) : "";
    const vehicleId = req.query.vehicle_id ? String(req.query.vehicle_id) : "";
    const [rules, geofences, vehicles] = await Promise.all([
      store.listAlerts({
        geofenceId: geofenceId || undefined,
        vehicleId: vehicleId || undefined
      }),
      store.listGeofences(),
      store.listVehicles()
    ]);
    send(req, res, 200, {
      alerts: rules.map((rule) => {
        const geofence = geofences.find((item) => item.id === rule.geofence_id);
        const vehicle = vehicles.find((item) => item.id === rule.vehicle_id);
        return {
          alert_id: rule.alert_id,
          geofence_id: rule.geofence_id,
          geofence_name: geofence?.name || "",
          vehicle_id: rule.vehicle_id,
          vehicle_number: vehicle?.vehicle_number || null,
          event_type: rule.event_type,
          status: rule.status,
          created_at: rule.created_at
        };
      })
    });
  }));

  app.get("/violations/history", route(async (req, res) => {
    const limit = parseLimit(req.query.limit);
    const filters = {
      vehicleId: req.query.vehicle_id ? String(req.query.vehicle_id) : "",
      geofenceId: req.query.geofence_id ? String(req.query.geofence_id) : "",
      startMs: parseOptionalInstant(req.query.start_date, "start_date"),
      endMs: parseOptionalInstant(req.query.end_date, "end_date")
    };
    const history = await store.listViolations(filters, limit);
    send(req, res, 200, history);
  }));

  app.use((req, res) => {
    send(req, res, 404, { error: "Not found" });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const invalidJson = error?.type === "entity.parse.failed";
    const status = invalidJson ? 400 : (error.status || 500);
    const message = invalidJson
      ? "Invalid JSON body"
      : (status === 500 ? "Internal server error" : error.message);
    if (status === 500) console.error(error);
    send(req, res, status, { error: message });
  });

  return { app, server, store, wss };
}
