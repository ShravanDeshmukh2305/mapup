import Field from "../components/Field";
import { formatWhen, labelFor } from "../constants";

export default function AlertsPage({
  form,
  setForm,
  onSubmit,
  busy,
  geofences,
  vehicles,
  rules,
  filters,
  setFilters,
  onFilter,
  liveAlerts,
  onClearLive
}) {
  return (
    <div className="content split-layout">
      <section className="panel">
        <div className="panel-title">
          <div>
            <p>Rule builder</p>
            <h2>Configure alert</h2>
          </div>
        </div>
        <form onSubmit={onSubmit}>
          <Field label="Geofence">
            <select value={form.geofence_id} onChange={(event) => setForm((current) => ({ ...current, geofence_id: event.target.value }))} required>
              <option value="">Select geofence</option>
              {geofences.map((geofence) => (
                <option key={geofence.id} value={geofence.id}>{geofence.name} · {labelFor(geofence.category)}</option>
              ))}
            </select>
          </Field>
          <Field label="Vehicle">
            <select value={form.vehicle_id} onChange={(event) => setForm((current) => ({ ...current, vehicle_id: event.target.value }))}>
              <option value="">All vehicles</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_number}</option>
              ))}
            </select>
          </Field>
          <Field label="Event">
            <select value={form.event_type} onChange={(event) => setForm((current) => ({ ...current, event_type: event.target.value }))}>
              <option value="entry">Entry</option>
              <option value="exit">Exit</option>
              <option value="both">Entry and exit</option>
            </select>
          </Field>
          <p className="hint">Restricted zones are the usual place for an entry rule. Leave the vehicle blank to watch the whole fleet.</p>
          <button className="primary" type="submit" disabled={busy}>Activate rule</button>
        </form>
      </section>
      <section className="panel">
        <div className="panel-title">
          <div>
            <p>WebSocket</p>
            <h2>Live notifications</h2>
          </div>
          <button className="ghost" type="button" onClick={onClearLive} disabled={!liveAlerts.length}>Clear</button>
        </div>
        {liveAlerts.length ? liveAlerts.map((alert) => (
          <article className={`live-alert ${alert.geofence.category === "restricted_zone" ? "restricted" : ""}`} key={alert.event_id}>
            <span className={alert.event_type}>{alert.event_type}</span>
            <div>
              <strong>{alert.vehicle.vehicle_number} · {alert.vehicle.driver_name}</strong>
              <p>{alert.geofence.geofence_name} · {labelFor(alert.geofence.category)}</p>
              <small>{alert.location.latitude}, {alert.location.longitude} · {formatWhen(alert.timestamp)}</small>
            </div>
          </article>
        )) : <div className="empty">No live alerts yet. Configure a rule, then move a vehicle across a boundary.</div>}
      </section>
      <section className="panel full-width">
        <div className="panel-toolbar">
          <div>
            <p>Active configuration</p>
            <h2>Alert rules</h2>
          </div>
        </div>
        <div className="history-filters">
          <select value={filters.geofence_id} onChange={(event) => setFilters({ ...filters, geofence_id: event.target.value })}>
            <option value="">All geofences</option>
            {geofences.map((geofence) => <option key={geofence.id} value={geofence.id}>{geofence.name}</option>)}
          </select>
          <select value={filters.vehicle_id} onChange={(event) => setFilters({ ...filters, vehicle_id: event.target.value })}>
            <option value="">All vehicles</option>
            {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_number}</option>)}
          </select>
          <button className="primary" type="button" onClick={onFilter}>Apply filters</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Geofence</th><th>Vehicle</th><th>Event</th><th>Status</th><th>Created</th></tr>
            </thead>
            <tbody>
              {rules.length ? rules.map((rule) => (
                <tr key={rule.alert_id}>
                  <td>{rule.geofence_name}</td>
                  <td>{rule.vehicle_number || "All vehicles"}</td>
                  <td><span className={`tag ${rule.event_type}`}>{rule.event_type}</span></td>
                  <td><span className="tag">{rule.status}</span></td>
                  <td>{formatWhen(rule.created_at)}</td>
                </tr>
              )) : (
                <tr><td colSpan="5" className="empty-cell">No alert rules match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
