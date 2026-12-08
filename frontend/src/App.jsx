import { useEffect, useMemo, useRef, useState } from "react";
import { api, WS_URL } from "./api";
import { SAMPLE_POLYGON } from "./constants";
import { closeRing, openRing, parseCoordinateText, pointsToText } from "./geoForm";
import Dashboard from "./pages/Dashboard";
import GeofencesPage from "./pages/GeofencesPage";
import VehiclesPage from "./pages/VehiclesPage";
import AlertsPage from "./pages/AlertsPage";
import HistoryPage from "./pages/HistoryPage";

const PAGES = [
  ["dashboard", "Overview", "Fleet position and live alerts"],
  ["geofences", "Geofences", "Draw and manage virtual boundaries"],
  ["vehicles", "Vehicles", "Register vehicles and update locations"],
  ["alerts", "Alerts", "Rules and real-time notifications"],
  ["history", "History", "Entry and exit events"]
];

function nowLocalInput() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function App() {
  const [page, setPage] = useState("dashboard");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [allGeofences, setAllGeofences] = useState([]);
  const [listedGeofences, setListedGeofences] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [filteredAlerts, setFilteredAlerts] = useState([]);
  const [violations, setViolations] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [locations, setLocations] = useState({});
  const [liveAlerts, setLiveAlerts] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [locationResult, setLocationResult] = useState(null);
  const [geofenceForm, setGeofenceForm] = useState({
    name: "",
    description: "",
    coordinates: "",
    category: "delivery_zone"
  });
  const [vehicleForm, setVehicleForm] = useState({
    vehicle_number: "",
    driver_name: "",
    vehicle_type: "truck",
    phone: ""
  });
  const [locationForm, setLocationForm] = useState({
    vehicle_id: "",
    latitude: "",
    longitude: "",
    timestamp: nowLocalInput()
  });
  const [alertForm, setAlertForm] = useState({
    geofence_id: "",
    vehicle_id: "",
    event_type: "entry"
  });
  const [alertFilters, setAlertFilters] = useState({ geofence_id: "", vehicle_id: "" });
  const [historyFilters, setHistoryFilters] = useState({
    vehicle_id: "",
    geofence_id: "",
    start_date: "",
    end_date: "",
    limit: "50"
  });

  const historyFiltersRef = useRef(historyFilters);
  const vehiclesRef = useRef(vehicles);
  historyFiltersRef.current = historyFilters;
  vehiclesRef.current = vehicles;

  const draft = useMemo(
    () => openRing(parseCoordinateText(geofenceForm.coordinates)),
    [geofenceForm.coordinates]
  );

  async function loadGeofences(category = categoryFilter) {
    const all = await api("/geofences");
    const listed = category
      ? await api(`/geofences?category=${encodeURIComponent(category)}`)
      : all;
    setAllGeofences(all.geofences);
    setListedGeofences(listed.geofences);
  }

  async function loadVehicles() {
    const data = await api("/vehicles");
    setVehicles(data.vehicles);
    vehiclesRef.current = data.vehicles;
    await loadLocations(data.vehicles);
    return data.vehicles;
  }

  async function loadLocations(list = vehiclesRef.current) {
    const entries = await Promise.all(list.map(async (vehicle) => {
      const location = await api(`/vehicles/location/${vehicle.id}`);
      return [vehicle.id, location];
    }));
    setLocations(Object.fromEntries(entries));
  }

  async function loadAlerts(filters = { geofence_id: "", vehicle_id: "" }) {
    const params = new URLSearchParams();
    if (filters.geofence_id) params.set("geofence_id", filters.geofence_id);
    if (filters.vehicle_id) params.set("vehicle_id", filters.vehicle_id);
    const [all, filtered] = await Promise.all([
      api("/alerts"),
      api(`/alerts${params.size ? `?${params}` : ""}`)
    ]);
    setAlerts(all.alerts);
    setFilteredAlerts(filtered.alerts);
  }

  async function loadHistory(filters = historyFiltersRef.current) {
    const params = new URLSearchParams();
    if (filters.vehicle_id) params.set("vehicle_id", filters.vehicle_id);
    if (filters.geofence_id) params.set("geofence_id", filters.geofence_id);
    if (filters.start_date) params.set("start_date", new Date(filters.start_date).toISOString());
    if (filters.end_date) params.set("end_date", new Date(filters.end_date).toISOString());
    if (filters.limit) params.set("limit", filters.limit);
    const data = await api(`/violations/history${params.size ? `?${params}` : ""}`);
    setViolations(data.violations);
    setTotalCount(data.total_count);
  }

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        await Promise.all([loadGeofences(""), loadVehicles(), loadAlerts(), loadHistory(historyFiltersRef.current)]);
      } catch (requestError) {
        if (!ignore) setError(requestError.message);
      } finally {
        if (!ignore) setLoading(false);
      }
    })();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let socket;
    let stopped = false;
    let retry;

    const connect = () => {
      socket = new WebSocket(WS_URL);
      socket.onopen = () => setConnected(true);
      socket.onmessage = (event) => {
        const alert = JSON.parse(event.data);
        setLiveAlerts((current) => [alert, ...current].slice(0, 30));
        setToasts((current) => [alert, ...current].slice(0, 4));
        window.setTimeout(() => {
          setToasts((current) => current.filter((item) => item.event_id !== alert.event_id));
        }, 7000);
        loadLocations().catch(() => {});
        loadHistory().catch(() => {});
      };
      socket.onclose = () => {
        setConnected(false);
        if (!stopped) retry = window.setTimeout(connect, 2000);
      };
      socket.onerror = () => socket.close();
    };

    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      socket?.close();
    };
  }, []);

  function dismissToast(eventId) {
    setToasts((current) => current.filter((item) => item.event_id !== eventId));
  }

  function updateCoordinateText(points) {
    setGeofenceForm((current) => ({ ...current, coordinates: pointsToText(points) }));
  }

  function addDraftPoint(latitude, longitude) {
    const point = [Number(latitude.toFixed(6)), Number(longitude.toFixed(6))];
    updateCoordinateText([...draft, point]);
  }

  function setLocationFromMap(latitude, longitude) {
    setLocationForm((current) => ({
      ...current,
      latitude: latitude.toFixed(6),
      longitude: longitude.toFixed(6),
      timestamp: nowLocalInput()
    }));
    setPage("vehicles");
  }

  async function createGeofence(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const coordinates = closeRing(draft);
      await api("/geofences", {
        method: "POST",
        body: JSON.stringify({
          name: geofenceForm.name,
          description: geofenceForm.description,
          category: geofenceForm.category,
          coordinates
        })
      });
      setGeofenceForm({ name: "", description: "", coordinates: "", category: "delivery_zone" });
      await loadGeofences(categoryFilter);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function createVehicle(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await api("/vehicles", { method: "POST", body: JSON.stringify(vehicleForm) });
      setVehicleForm({ vehicle_number: "", driver_name: "", vehicle_type: "truck", phone: "" });
      setLocationForm((current) => ({ ...current, vehicle_id: created.id }));
      await loadVehicles();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateLocation(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api("/vehicles/location", {
        method: "POST",
        body: JSON.stringify({
          vehicle_id: locationForm.vehicle_id,
          latitude: Number(locationForm.latitude),
          longitude: Number(locationForm.longitude),
          timestamp: new Date(locationForm.timestamp).toISOString()
        })
      });
      setLocationResult(result);
      await Promise.all([loadLocations(), loadHistory()]);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function configureAlert(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/alerts/configure", {
        method: "POST",
        body: JSON.stringify({
          geofence_id: alertForm.geofence_id,
          event_type: alertForm.event_type,
          ...(alertForm.vehicle_id ? { vehicle_id: alertForm.vehicle_id } : {})
        })
      });
      setAlertForm((current) => ({ ...current, geofence_id: "", vehicle_id: "" }));
      await loadAlerts(alertFilters);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function applyCategory(value) {
    setCategoryFilter(value);
    try {
      await loadGeofences(value);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const markers = useMemo(() => Object.entries(locations).flatMap(([vehicleId, snapshot]) => {
    if (!snapshot?.current_location) return [];
    const vehicle = vehicles.find((item) => item.id === vehicleId);
    const zones = snapshot.current_geofences || [];
    return [{
      id: vehicleId,
      lat: snapshot.current_location.latitude,
      lng: snapshot.current_location.longitude,
      label: vehicle?.vehicle_number || vehicleId,
      detail: zones.length ? zones.map((zone) => zone.geofence_name).join(", ") : "Outside all geofences"
    }];
  }), [locations, vehicles]);

  const draftLocation = Number.isFinite(Number(locationForm.latitude)) && Number.isFinite(Number(locationForm.longitude)) && locationForm.latitude !== "" && locationForm.longitude !== ""
    ? { lat: Number(locationForm.latitude), lng: Number(locationForm.longitude) }
    : null;

  const currentPage = PAGES.find(([id]) => id === page);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">G</div>
          <div>
            <strong>Geofence</strong>
            <span>Fleet control</span>
          </div>
        </div>
        <nav>
          {PAGES.map(([id, label]) => (
            <button key={id} className={page === id ? "active" : ""} onClick={() => setPage(id)} type="button">
              {label}
            </button>
          ))}
        </nav>
        <div className={`live-status ${connected ? "online" : ""}`}>
          <span />
          {connected ? "Live updates" : "Reconnecting"}
        </div>
      </aside>

      <main>
        <header className="topbar">
          <div>
            <p>Operations</p>
            <h1>{currentPage[1]}</h1>
          </div>
          <div className="topbar-meta">
            {loading && <span className="spinner">Loading</span>}
            <span className="subtitle">{currentPage[2]}</span>
          </div>
        </header>

        {error && (
          <div className="error-banner" role="alert">
            {error}
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error">×</button>
          </div>
        )}

        {page === "dashboard" && (
          <Dashboard
            geofences={allGeofences}
            vehicles={vehicles}
            alerts={alerts}
            violations={totalCount}
            markers={markers}
            liveAlerts={liveAlerts}
          />
        )}
        {page === "geofences" && (
          <GeofencesPage
            form={geofenceForm}
            setForm={setGeofenceForm}
            draft={draft}
            onMapClick={addDraftPoint}
            onUndo={() => updateCoordinateText(draft.slice(0, -1))}
            onClear={() => updateCoordinateText([])}
            onSample={() => updateCoordinateText(SAMPLE_POLYGON)}
            onSubmit={createGeofence}
            busy={busy}
            geofences={allGeofences}
            listed={listedGeofences}
            categoryFilter={categoryFilter}
            setCategoryFilter={applyCategory}
          />
        )}
        {page === "vehicles" && (
          <VehiclesPage
            vehicleForm={vehicleForm}
            setVehicleForm={setVehicleForm}
            onCreateVehicle={createVehicle}
            locationForm={locationForm}
            setLocationForm={setLocationForm}
            onUpdateLocation={updateLocation}
            locationResult={locationResult}
            onMapClick={setLocationFromMap}
            busy={busy}
            vehicles={vehicles}
            geofences={allGeofences}
            markers={markers}
            locations={locations}
            draftLocation={draftLocation}
          />
        )}
        {page === "alerts" && (
          <AlertsPage
            form={alertForm}
            setForm={setAlertForm}
            onSubmit={configureAlert}
            busy={busy}
            geofences={allGeofences}
            vehicles={vehicles}
            rules={filteredAlerts}
            filters={alertFilters}
            setFilters={setAlertFilters}
            onFilter={() => loadAlerts(alertFilters).catch((requestError) => setError(requestError.message))}
            liveAlerts={liveAlerts}
            onClearLive={() => setLiveAlerts([])}
          />
        )}
        {page === "history" && (
          <HistoryPage
            filters={historyFilters}
            setFilters={setHistoryFilters}
            onApply={() => loadHistory(historyFilters).catch((requestError) => setError(requestError.message))}
            violations={violations}
            totalCount={totalCount}
            vehicles={vehicles}
            geofences={allGeofences}
          />
        )}
      </main>

      <div className="toast-stack" aria-live="polite">
        {toasts.map((alert) => (
          <button
            key={alert.event_id}
            type="button"
            className={`toast ${alert.event_type} ${alert.geofence.category === "restricted_zone" ? "restricted" : ""}`}
            onClick={() => dismissToast(alert.event_id)}
          >
            <strong>{alert.event_type === "entry" ? "Entered" : "Exited"} {alert.geofence.geofence_name}</strong>
            <span>{alert.vehicle.vehicle_number} · {alert.vehicle.driver_name}</span>
            <small>{alert.geofence.category.replace(/_/g, " ")} · {alert.location.latitude}, {alert.location.longitude}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
