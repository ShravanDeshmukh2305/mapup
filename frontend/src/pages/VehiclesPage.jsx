import Field from "../components/Field";
import FleetMap from "../components/FleetMap";
export default function VehiclesPage({
  vehicleForm,
  setVehicleForm,
  onCreateVehicle,
  locationForm,
  setLocationForm,
  onUpdateLocation,
  locationResult,
  onMapClick,
  busy,
  vehicles,
  geofences,
  markers,
  locations,
  draftLocation
}) {
  return (
    <div className="content split-layout">
      <section className="panel">
        <div className="panel-title">
          <div>
            <p>Fleet registry</p>
            <h2>Register vehicle</h2>
          </div>
        </div>
        <form onSubmit={onCreateVehicle}>
          <Field label="Vehicle number">
            <input placeholder="KA-01-AB-1234" value={vehicleForm.vehicle_number} onChange={(event) => setVehicleForm((current) => ({ ...current, vehicle_number: event.target.value }))} required />
          </Field>
          <Field label="Driver name">
            <input value={vehicleForm.driver_name} onChange={(event) => setVehicleForm((current) => ({ ...current, driver_name: event.target.value }))} required />
          </Field>
          <Field label="Vehicle type">
            <select value={vehicleForm.vehicle_type} onChange={(event) => setVehicleForm((current) => ({ ...current, vehicle_type: event.target.value }))}>
              <option value="truck">Truck</option>
              <option value="car">Car</option>
              <option value="van">Van</option>
              <option value="motorcycle">Motorcycle</option>
            </select>
          </Field>
          <Field label="Phone">
            <input placeholder="+1234567890" value={vehicleForm.phone} onChange={(event) => setVehicleForm((current) => ({ ...current, phone: event.target.value }))} required />
          </Field>
          <button className="primary" type="submit" disabled={busy}>Register vehicle</button>
        </form>
      </section>
      <section className="panel">
        <div className="panel-title">
          <div>
            <p>Telemetry</p>
            <h2>Update location</h2>
          </div>
        </div>
        <form onSubmit={onUpdateLocation}>
          <Field label="Vehicle">
            <select value={locationForm.vehicle_id} onChange={(event) => setLocationForm((current) => ({ ...current, vehicle_id: event.target.value }))} required>
              <option value="">Select vehicle</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_number} · {vehicle.driver_name}</option>
              ))}
            </select>
          </Field>
          <div className="field-row">
            <Field label="Latitude">
              <input type="number" step="any" value={locationForm.latitude} onChange={(event) => setLocationForm((current) => ({ ...current, latitude: event.target.value }))} required />
            </Field>
            <Field label="Longitude">
              <input type="number" step="any" value={locationForm.longitude} onChange={(event) => setLocationForm((current) => ({ ...current, longitude: event.target.value }))} required />
            </Field>
          </div>
          <Field label="Timestamp">
            <input type="datetime-local" value={locationForm.timestamp} onChange={(event) => setLocationForm((current) => ({ ...current, timestamp: event.target.value }))} required />
          </Field>
          <p className="hint">Click the map to fill latitude and longitude. The first position inside a zone is treated as an entry.</p>
          <button className="primary" type="submit" disabled={busy}>Update location</button>
        </form>
        {locationResult && (
          <div className="result-card">
            <strong>
              {locationResult.current_geofences.length
                ? `Inside ${locationResult.current_geofences.length} geofence${locationResult.current_geofences.length === 1 ? "" : "s"}`
                : "Outside every geofence"}
            </strong>
            {locationResult.current_geofences.length > 0 && (
              <ul>
                {locationResult.current_geofences.map((geofence) => (
                  <li key={geofence.geofence_id}>{geofence.geofence_name}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
      <section className="panel map-panel full-width">
        <div className="panel-title">
          <div>
            <p>Location map</p>
            <h2>Click to set coordinates</h2>
          </div>
        </div>
        <FleetMap
          mapKey="vehicles"
          geofences={geofences}
          markers={markers}
          draftLocation={draftLocation}
          onClick={onMapClick}
        />
      </section>
      <section className="panel full-width">
        <div className="panel-toolbar">
          <div>
            <p>Registered fleet</p>
            <h2>Vehicles</h2>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Driver</th>
                <th>Type</th>
                <th>Phone</th>
                <th>Location</th>
                <th>Geofence status</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.length ? vehicles.map((vehicle) => {
                const snapshot = locations[vehicle.id];
                const location = snapshot?.current_location;
                const zones = snapshot?.current_geofences || [];
                return (
                  <tr
                    key={vehicle.id}
                    className={locationForm.vehicle_id === vehicle.id ? "selected" : ""}
                    onClick={() => setLocationForm((current) => ({ ...current, vehicle_id: vehicle.id }))}
                  >
                    <td>{vehicle.vehicle_number}</td>
                    <td>{vehicle.driver_name}</td>
                    <td>{vehicle.vehicle_type}</td>
                    <td>{vehicle.phone}</td>
                    <td>{location ? `${location.latitude}, ${location.longitude}` : "No fix yet"}</td>
                    <td>
                      {zones.length
                        ? zones.map((zone) => (
                          <span key={zone.geofence_id} className={`tag ${zone.category}`}>{zone.geofence_name}</span>
                        ))
                        : <span className="tag outside">Outside</span>}
                    </td>
                  </tr>
                );
              }) : (
                <tr><td colSpan="6" className="empty-cell">No vehicles registered yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
