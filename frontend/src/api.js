const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";
export const WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:3001/ws/alerts";

export async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}
