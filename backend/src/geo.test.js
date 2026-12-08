import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCoordinates, pointInPolygon } from "./geo.js";

const square = [
  [10, 10],
  [10, 11],
  [11, 11],
  [11, 10],
  [10, 10]
];

test("accepts a closed polygon and rejects an open one", () => {
  assert.equal(normalizeCoordinates(square).length, 5);
  assert.throws(() => normalizeCoordinates(square.slice(0, -1)), /identical/);
  assert.throws(() => normalizeCoordinates([[10, 10], [10, 11], [10, 10]]), /at least 4/);
  assert.throws(() => normalizeCoordinates([
    [95, 10],
    [10, 11],
    [11, 11],
    [95, 10]
  ]), /range/);
});

test("classifies interior, exterior, and boundary points", () => {
  assert.equal(pointInPolygon(10.5, 10.5, square), true);
  assert.equal(pointInPolygon(12, 12, square), false);
  assert.equal(pointInPolygon(10, 10, square), true);
  assert.equal(pointInPolygon(10.5, 10, square), true);
});
