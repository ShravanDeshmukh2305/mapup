import Field from "../components/Field";
import FleetMap from "../components/FleetMap";
import { CATEGORIES, formatWhen, labelFor } from "../constants";

export default function GeofencesPage({
  form,
  setForm,
  draft,
  onMapClick,
  onUndo,
  onClear,
  onSample,
  onSubmit,
  busy,
  geofences,
  listed,
  categoryFilter,
  setCategoryFilter
}) {
  return (
    <div className="content split-layout">
      <section className="panel">
        <div className="panel-title">
          <div>
            <p>Create boundary</p>
            <h2>New geofence</h2>
          </div>
        </div>
        <form onSubmit={onSubmit}>
          <Field label="Name">
            <input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required />
          </Field>
          <Field label="Description">
            <textarea value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
          </Field>
          <Field label="Category">
            <select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}>
              {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Coordinates, one latitude,longitude per line">
            <textarea
              placeholder={"37.7749,-122.4194\n37.7849,-122.4194\n37.7849,-122.4094\n37.7749,-122.4094"}
              value={form.coordinates}
              onChange={(event) => setForm((current) => ({ ...current, coordinates: event.target.value }))}
            />
          </Field>
          <p className="hint">Click the map to add corners. The polygon closes automatically. {draft.length} {draft.length === 1 ? "point" : "points"} placed.</p>
          <div className="button-row">
            <button className="primary" type="submit" disabled={busy}>Create geofence</button>
            <button className="ghost" type="button" onClick={onSample}>Sample zone</button>
            <button className="ghost" type="button" onClick={onUndo} disabled={!draft.length}>Undo</button>
            <button className="ghost" type="button" onClick={onClear} disabled={!form.coordinates}>Clear</button>
          </div>
        </form>
      </section>
      <section className="panel map-panel">
        <div className="panel-title">
          <div>
            <p>Map drawing</p>
            <h2>Click to add points</h2>
          </div>
        </div>
        <FleetMap mapKey="geofences" geofences={geofences} draftPoints={draft} onClick={onMapClick} />
      </section>
      <section className="panel full-width">
        <div className="panel-toolbar">
          <div>
            <p>Managed boundaries</p>
            <h2>Geofences</h2>
          </div>
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Name</th><th>Description</th><th>Category</th><th>Created</th></tr>
            </thead>
            <tbody>
              {listed.length ? listed.map((geofence) => (
                <tr key={geofence.id}>
                  <td>{geofence.name}</td>
                  <td>{geofence.description || "—"}</td>
                  <td><span className={`tag ${geofence.category}`}>{labelFor(geofence.category)}</span></td>
                  <td>{formatWhen(geofence.created_at)}</td>
                </tr>
              )) : (
                <tr><td colSpan="4" className="empty-cell">No geofences in this category yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
