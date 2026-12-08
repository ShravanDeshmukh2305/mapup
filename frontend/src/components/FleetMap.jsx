import { useEffect, useMemo, useRef } from "react";
import { CircleMarker, MapContainer, Polygon, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { CATEGORY_COLORS, labelFor } from "../constants";

function ClickCatcher({ onClick }) {
  useMapEvents({
    click(event) {
      onClick?.(event.latlng.lat, event.latlng.lng);
    }
  });
  return null;
}

function FitOnce({ pointsKey }) {
  const map = useMap();
  const fitted = useRef(false);

  useEffect(() => {
    if (fitted.current || !pointsKey) return;
    const points = pointsKey.split("|").map((pair) => pair.split(",").map(Number));
    fitted.current = true;
    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }
    map.fitBounds(points, { padding: [28, 28], maxZoom: 15 });
  }, [map, pointsKey]);

  return null;
}

export default function FleetMap({
  mapKey,
  geofences = [],
  markers = [],
  draftPoints = [],
  draftLocation = null,
  onClick
}) {
  const pointsKey = useMemo(() => {
    const points = [
      ...geofences.flatMap((geofence) => geofence.coordinates || []),
      ...markers.map((marker) => [marker.lat, marker.lng])
    ];
    return points.map(([latitude, longitude]) => `${latitude},${longitude}`).join("|");
  }, [geofences, markers]);

  const closedDraft = draftPoints.length >= 3 ? [...draftPoints, draftPoints[0]] : draftPoints;

  return (
    <div className="map-frame">
      <MapContainer
        key={mapKey}
        center={[37.7749, -122.4194]}
        zoom={12}
        className="map"
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitOnce pointsKey={pointsKey} />
        {onClick && <ClickCatcher onClick={onClick} />}
        {geofences.map((geofence) => (
          <Polygon
            key={geofence.id}
            positions={geofence.coordinates.map(([latitude, longitude]) => [latitude, longitude])}
            pathOptions={{
              color: CATEGORY_COLORS[geofence.category] || "#2563eb",
              weight: 2,
              fillColor: CATEGORY_COLORS[geofence.category] || "#2563eb",
              fillOpacity: 0.16
            }}
          >
            <Popup>
              <strong>{geofence.name}</strong>
              <br />
              {labelFor(geofence.category)}
            </Popup>
          </Polygon>
        ))}
        {closedDraft.length >= 4 && (
          <Polygon positions={closedDraft} pathOptions={{ color: "#0f172a", dashArray: "6 6", weight: 2, fillOpacity: 0.08 }} />
        )}
        {draftPoints.map(([latitude, longitude], index) => (
          <CircleMarker
            key={`draft-${index}`}
            center={[latitude, longitude]}
            radius={5}
            pathOptions={{ color: "#0f172a", fillColor: "#0f172a", fillOpacity: 1, weight: 1 }}
          />
        ))}
        {draftLocation && (
          <CircleMarker
            center={[draftLocation.lat, draftLocation.lng]}
            radius={9}
            pathOptions={{ color: "#ffffff", weight: 2, fillColor: "#f59e0b", fillOpacity: 1 }}
          >
            <Popup>New location</Popup>
          </CircleMarker>
        )}
        {markers.map((marker) => (
          <CircleMarker
            key={marker.id}
            center={[marker.lat, marker.lng]}
            radius={8}
            pathOptions={{ color: "#ffffff", weight: 2, fillColor: "#1d4ed8", fillOpacity: 1 }}
          >
            <Popup>
              <strong>{marker.label}</strong>
              <br />
              {marker.detail}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      <div className="legend">
        {Object.entries(CATEGORY_COLORS).map(([category, color]) => (
          <span key={category}><i style={{ background: color }} />{labelFor(category)}</span>
        ))}
      </div>
    </div>
  );
}
