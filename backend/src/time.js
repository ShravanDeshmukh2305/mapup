// Nanoseconds from the start of the request. This is the Node.js equivalent of
// recording time at the start and end of a handler.
export function elapsedNs(start) {
  if (typeof start !== "bigint") return "0";
  return (process.hrtime.bigint() - start).toString();
}
