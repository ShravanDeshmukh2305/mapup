# Geofence fleet control

A vehicle tracking app with polygonal geofences, entry and exit detection, and live alerts.

- `backend` — Node.js REST API and WebSocket server
- `frontend` — React dashboard (Vite)
- MongoDB when `MONGO_URI` is set; in-memory storage otherwise

Every API response includes `time_ns`, the handler duration in nanoseconds measured with `process.hrtime.bigint()`.

## Run locally

```bash
npm run install:all
npm run dev:backend
npm run dev:frontend
```

Open http://localhost:5173. The API is at http://localhost:3001 and live alerts are at `ws://localhost:3001/ws/alerts`.

```bash
npm test
```

## Docker Compose

```bash
docker compose up --build
```

- Dashboard: http://localhost:8080
- API: http://localhost:3001
- MongoDB: localhost:27017

The browser talks to `localhost:3001` directly, so that URL is baked into the frontend image.

## Using the dashboard

1. Create a geofence by clicking corners on the map, pasting `latitude,longitude` lines, or using the sample zone.
2. Register a vehicle.
3. Select it and click the map to set a location. The first fix inside a zone counts as an entry.
4. Add an alert rule for entry, exit, or both. Leave the vehicle blank to watch every vehicle.
5. Live toasts and the Alerts page show matching events as they happen. History keeps every entry and exit.
