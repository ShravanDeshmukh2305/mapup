import crypto from "crypto";

export function createId(prefix) {
  return `${prefix}_${crypto.randomBytes(5).toString("hex")}`;
}
