export const GEOFENCE_CATEGORIES = [
  "delivery_zone",
  "restricted_zone",
  "toll_zone",
  "customer_area"
];

export const ALERT_EVENT_TYPES = ["entry", "exit", "both"];

const RANGE_EPSILON = 1e-9;

function fail(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

export function normalizeCoordinates(coordinates) {
  if (!Array.isArray(coordinates)) {
    throw fail("coordinates must be an array of [latitude, longitude] pairs");
  }
  if (coordinates.length < 4) {
    throw fail("coordinates must contain at least 4 points (3 unique points plus a closing point)");
  }

  const points = coordinates.map((point, index) => {
    if (!Array.isArray(point) || point.length !== 2) {
      throw fail(`coordinates[${index}] must be a [latitude, longitude] pair`);
    }
    const [latitude, longitude] = point;
    if (typeof latitude !== "number" || typeof longitude !== "number" ||
        !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw fail(`coordinates[${index}] must contain numeric latitude and longitude`);
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw fail(`coordinates[${index}] is outside the valid latitude/longitude range`);
    }
    return [latitude, longitude];
  });

  const first = points[0];
  const last = points[points.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    throw fail("The first and last coordinates must be identical");
  }

  const unique = new Set(points.slice(0, -1).map(([latitude, longitude]) => `${latitude},${longitude}`));
  if (unique.size < 3) {
    throw fail("A geofence needs at least 3 unique points plus a closing point");
  }

  return points;
}

function pointOnSegment(latitude, longitude, start, end) {
  const [lat1, lng1] = start;
  const [lat2, lng2] = end;
  const cross = (longitude - lng1) * (lat2 - lat1) - (latitude - lat1) * (lng2 - lng1);
  if (Math.abs(cross) > RANGE_EPSILON) return false;
  const minLat = Math.min(lat1, lat2) - RANGE_EPSILON;
  const maxLat = Math.max(lat1, lat2) + RANGE_EPSILON;
  const minLng = Math.min(lng1, lng2) - RANGE_EPSILON;
  const maxLng = Math.max(lng1, lng2) + RANGE_EPSILON;
  return latitude >= minLat && latitude <= maxLat && longitude >= minLng && longitude <= maxLng;
}

// Ray casting on [latitude, longitude] rings. Points on the boundary count as inside.
export function pointInPolygon(latitude, longitude, polygon) {
  for (let index = 0; index < polygon.length - 1; index += 1) {
    if (pointOnSegment(latitude, longitude, polygon[index], polygon[index + 1])) return true;
  }

  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const latI = polygon[index][0];
    const lngI = polygon[index][1];
    const latJ = polygon[previous][0];
    const lngJ = polygon[previous][1];
    const crossesLatitude = (latI > latitude) !== (latJ > latitude);
    if (!crossesLatitude) continue;
    const intersectionLng = ((lngJ - lngI) * (latitude - latI)) / (latJ - latI) + lngI;
    if (longitude < intersectionLng) inside = !inside;
  }
  return inside;
}
