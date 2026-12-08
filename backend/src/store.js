import mongoose from "mongoose";

function clone(value) {
  return structuredClone(value);
}

function matchesWindow(timestamp, filters) {
  const time = Date.parse(timestamp);
  if (filters.startMs !== undefined && time < filters.startMs) return false;
  if (filters.endMs !== undefined && time > filters.endMs) return false;
  return true;
}

function createMemoryStore() {
  const geofences = [];
  const vehicles = [];
  const locations = new Map();
  const locationHistory = [];
  const alerts = [];
  const violations = [];
  const alertEvents = [];

  return {
    mode: "memory",
    async insertGeofence(doc) {
      geofences.push(clone(doc));
    },
    async listGeofences({ category } = {}) {
      return geofences
        .filter((item) => !category || item.category === category)
        .map((item) => clone(item));
    },
    async getGeofence(id) {
      const found = geofences.find((item) => item.id === id);
      return found ? clone(found) : null;
    },
    async insertVehicle(doc) {
      if (vehicles.some((item) => item.vehicle_number === doc.vehicle_number)) {
        const error = new Error("vehicle_number already exists");
        error.status = 409;
        throw error;
      }
      vehicles.push(clone(doc));
    },
    async listVehicles() {
      return vehicles.map((item) => clone(item));
    },
    async getVehicle(id) {
      const found = vehicles.find((item) => item.id === id);
      return found ? clone(found) : null;
    },
    async getLocation(vehicleId) {
      const found = locations.get(vehicleId);
      return found ? clone(found) : null;
    },
    async saveLocation(doc) {
      locations.set(doc.vehicle_id, clone(doc));
      locationHistory.push(clone(doc));
    },
    async insertAlert(doc) {
      alerts.push(clone(doc));
    },
    async listAlerts({ geofenceId, vehicleId } = {}) {
      return alerts
        .filter((item) => !geofenceId || item.geofence_id === geofenceId)
        .filter((item) => !vehicleId || item.vehicle_id === vehicleId)
        .map((item) => clone(item));
    },
    async insertViolation(doc) {
      violations.push(clone(doc));
    },
    async listViolations(filters, limit) {
      const rows = violations
        .filter((item) => !filters.vehicleId || item.vehicle_id === filters.vehicleId)
        .filter((item) => !filters.geofenceId || item.geofence_id === filters.geofenceId)
        .filter((item) => matchesWindow(item.timestamp, filters))
        .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
      return {
        total_count: rows.length,
        violations: rows.slice(0, limit).map((item) => clone(item))
      };
    },
    async insertAlertEvent(doc) {
      alertEvents.push(clone(doc));
    }
  };
}

const geofenceSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  name: String,
  description: String,
  coordinates: [[Number]],
  category: String,
  status: String,
  created_at: String
}, { versionKey: false, collection: "geofences" });

const vehicleSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  vehicle_number: { type: String, unique: true, required: true },
  driver_name: String,
  vehicle_type: String,
  phone: String,
  status: String,
  created_at: String
}, { versionKey: false, collection: "vehicles" });

const locationSchema = new mongoose.Schema({
  vehicle_id: { type: String, unique: true, required: true },
  latitude: Number,
  longitude: Number,
  timestamp: String,
  geofence_ids: [String]
}, { versionKey: false, collection: "vehicle_locations" });

const locationHistorySchema = new mongoose.Schema({
  vehicle_id: { type: String, index: true },
  latitude: Number,
  longitude: Number,
  timestamp: String,
  geofence_ids: [String]
}, { versionKey: false, collection: "location_updates" });

const alertSchema = new mongoose.Schema({
  alert_id: { type: String, unique: true, required: true },
  geofence_id: { type: String, index: true },
  vehicle_id: { type: String, default: null },
  event_type: String,
  status: String,
  created_at: String
}, { versionKey: false, collection: "alert_rules" });

const violationSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  vehicle_id: { type: String, index: true },
  vehicle_number: String,
  geofence_id: { type: String, index: true },
  geofence_name: String,
  event_type: String,
  latitude: Number,
  longitude: Number,
  timestamp: { type: String, index: true }
}, { versionKey: false, collection: "violations" });

const alertEventSchema = new mongoose.Schema({
  event_id: { type: String, unique: true },
  event_type: String,
  timestamp: String,
  vehicle: Object,
  geofence: Object,
  location: Object
}, { versionKey: false, collection: "alert_events" });

function model(name, schema) {
  return mongoose.models[name] || mongoose.model(name, schema);
}

function clean(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

async function connectMongo(uri) {
  let lastError;
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
      return;
    } catch (error) {
      lastError = error;
      console.error(`MongoDB connection attempt ${attempt} failed: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  throw lastError;
}

function createMongoStore() {
  const Geofence = model("Geofence", geofenceSchema);
  const Vehicle = model("Vehicle", vehicleSchema);
  const Location = model("VehicleLocation", locationSchema);
  const LocationHistory = model("LocationUpdate", locationHistorySchema);
  const Alert = model("AlertRule", alertSchema);
  const Violation = model("Violation", violationSchema);
  const AlertEvent = model("AlertEvent", alertEventSchema);

  return {
    mode: "mongo",
    async insertGeofence(doc) {
      await Geofence.create(doc);
    },
    async listGeofences({ category } = {}) {
      const query = category ? { category } : {};
      const rows = await Geofence.find(query).lean();
      return rows.map((row) => clean(row));
    },
    async getGeofence(id) {
      return clean(await Geofence.findOne({ id }).lean());
    },
    async insertVehicle(doc) {
      const existing = await Vehicle.findOne({ vehicle_number: doc.vehicle_number }).lean();
      if (existing) {
        const error = new Error("vehicle_number already exists");
        error.status = 409;
        throw error;
      }
      try {
        await Vehicle.create(doc);
      } catch (error) {
        if (error?.code === 11000) {
          const duplicate = new Error("vehicle_number already exists");
          duplicate.status = 409;
          throw duplicate;
        }
        throw error;
      }
    },
    async listVehicles() {
      const rows = await Vehicle.find().lean();
      return rows.map((row) => clean(row));
    },
    async getVehicle(id) {
      return clean(await Vehicle.findOne({ id }).lean());
    },
    async getLocation(vehicleId) {
      return clean(await Location.findOne({ vehicle_id: vehicleId }).lean());
    },
    async saveLocation(doc) {
      await Location.findOneAndUpdate(
        { vehicle_id: doc.vehicle_id },
        { $set: doc },
        { upsert: true }
      );
      await LocationHistory.create(doc);
    },
    async insertAlert(doc) {
      await Alert.create(doc);
    },
    async listAlerts({ geofenceId, vehicleId } = {}) {
      const query = {};
      if (geofenceId) query.geofence_id = geofenceId;
      if (vehicleId) query.vehicle_id = vehicleId;
      const rows = await Alert.find(query).lean();
      return rows.map((row) => clean(row));
    },
    async insertViolation(doc) {
      await Violation.create(doc);
    },
    async listViolations(filters, limit) {
      const query = {};
      if (filters.vehicleId) query.vehicle_id = filters.vehicleId;
      if (filters.geofenceId) query.geofence_id = filters.geofenceId;
      const rows = (await Violation.find(query).lean())
        .map((row) => clean(row))
        .filter((item) => matchesWindow(item.timestamp, filters))
        .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
      return {
        total_count: rows.length,
        violations: rows.slice(0, limit)
      };
    },
    async insertAlertEvent(doc) {
      await AlertEvent.create(doc);
    }
  };
}

export async function openStore({ memory = false } = {}) {
  if (memory || !process.env.MONGO_URI) return createMemoryStore();
  await connectMongo(process.env.MONGO_URI);
  console.log("MongoDB connected");
  return createMongoStore();
}
