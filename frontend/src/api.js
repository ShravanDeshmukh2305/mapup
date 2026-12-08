const API_URL = import.meta.env.VITE_API_URL || "https://mapup-yton.onrender.com";
export const WS_URL = import.meta.env.VITE_WS_URL || "wss://mapup-yton.onrender.com/ws/alerts";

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
