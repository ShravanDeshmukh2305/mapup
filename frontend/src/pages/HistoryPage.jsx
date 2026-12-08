import { formatWhen } from "../constants";

export default function HistoryPage({
  filters,
  setFilters,
  onApply,
  violations,
  totalCount,
  vehicles,
  geofences
}) {
  return (
    <div className="content">
      <section className="panel">
        <div className="panel-toolbar">
          <div>
            <p>Audit log</p>
            <h2>Violation history</h2>
          </div>
          <span className="count-label">{violations.length} of {totalCount}</span>
        </div>
        <div className="history-filters">
          <select value={filters.vehicle_id} onChange={(event) => setFilters({ ...filters, vehicle_id: event.target.value })}>
            <option value="">All vehicles</option>
            {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_number}</option>)}
          </select>
          <select value={filters.geofence_id} onChange={(event) => setFilters({ ...filters, geofence_id: event.target.value })}>
            <option value="">All geofences</option>
            {geofences.map((geofence) => <option key={geofence.id} value={geofence.id}>{geofence.name}</option>)}
          </select>
          <input type="datetime-local" value={filters.start_date} onChange={(event) => setFilters({ ...filters, start_date: event.target.value })} />
          <input type="datetime-local" value={filters.end_date} onChange={(event) => setFilters({ ...filters, end_date: event.target.value })} />
          <input type="number" min="1" max="500" value={filters.limit} onChange={(event) => setFilters({ ...filters, limit: event.target.value })} />
          <button className="primary" type="button" onClick={onApply}>Apply filters</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Time</th><th>Vehicle</th><th>Geofence</th><th>Event</th><th>Location</th></tr>
            </thead>
            <tbody>
              {violations.length ? violations.map((violation) => (
                <tr key={violation.id}>
                  <td>{formatWhen(violation.timestamp)}</td>
                  <td>{violation.vehicle_number}</td>
                  <td>{violation.geofence_name}</td>
                  <td><span className={`tag ${violation.event_type}`}>{violation.event_type}</span></td>
                  <td>{violation.latitude}, {violation.longitude}</td>
                </tr>
              )) : (
                <tr><td colSpan="5" className="empty-cell">No entry or exit events match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
