export function parseCoordinateText(text) {
  const points = [];
  for (const line of String(text || "").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(",").map((part) => Number(part.trim()));
    if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) continue;
    points.push([parts[0], parts[1]]);
  }
  return points;
}

export function openRing(points) {
  if (points.length >= 2) {
    const first = points[0];
    const last = points[points.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) return points.slice(0, -1);
  }
  return points;
}

export function closeRing(points) {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points[points.length - 1];
  if (first[0] === last[0] && first[1] === last[1]) return points;
  return [...points, [first[0], first[1]]];
}

export function pointsToText(points) {
  return points.map(([latitude, longitude]) => `${latitude},${longitude}`).join("\n");
}
