import FleetMap from "../components/FleetMap";
import { formatWhen } from "../constants";

export default function Dashboard({ geofences, vehicles, alerts, violations, markers, liveAlerts }) {
  return (
    <div className="content">
      <div className="stats-grid">
        <article className="stat-card"><span>Geofences</span><strong>{geofences.length}</strong></article>
        <article className="stat-card"><span>Vehicles</span><strong>{vehicles.length}</strong></article>
        <article className="stat-card"><span>Alert rules</span><strong>{alerts.length}</strong></article>
        <article className="stat-card"><span>Recorded events</span><strong>{violations}</strong></article>
      </div>
      <div className="dashboard-grid">
        <section className="panel map-panel">
          <div className="panel-title">
            <div>
              <p>Live map</p>
              <h2>Boundaries and vehicles</h2>
            </div>
          </div>
          <FleetMap mapKey="dashboard" geofences={geofences} markers={markers} />
        </section>
        <section className="panel">
          <div className="panel-title">
            <div>
              <p>WebSocket</p>
              <h2>Recent alerts</h2>
            </div>
          </div>
          {liveAlerts.length ? liveAlerts.slice(0, 8).map((alert) => (
            <article className="alert-item" key={alert.event_id}>
              <span className={alert.event_type}>{alert.event_type}</span>
              <div>
                <strong>{alert.vehicle.vehicle_number}</strong>
                <p>{alert.geofence.geofence_name}</p>
              </div>
              <time>{formatWhen(alert.timestamp)}</time>
            </article>
          )) : <div className="empty">Waiting for a vehicle to enter or exit a watched zone.</div>}
        </section>
      </div>
    </div>
  );
}
