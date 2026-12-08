export const CATEGORIES = [
  ["delivery_zone", "Delivery zone"],
  ["restricted_zone", "Restricted zone"],
  ["toll_zone", "Toll zone"],
  ["customer_area", "Customer area"]
];

export const CATEGORY_COLORS = {
  delivery_zone: "#2563eb",
  restricted_zone: "#dc2626",
  toll_zone: "#d97706",
  customer_area: "#7c3aed"
};

export const SAMPLE_POLYGON = [
  [37.7749, -122.4194],
  [37.7849, -122.4194],
  [37.7849, -122.4094],
  [37.7749, -122.4094]
];

export function labelFor(value) {
  return CATEGORIES.find(([id]) => id === value)?.[1] || value?.replace(/_/g, " ") || "";
}

export function formatWhen(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}
