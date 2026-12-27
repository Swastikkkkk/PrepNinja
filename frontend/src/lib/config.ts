// One backend for everything. VITE_API_URL points a build at another API.
export const API_BASE = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_ENGINE_URL ||
  (import.meta.env.PROD ? "https://prepninja-api.vercel.app" : "http://localhost:8080")
).replace(/\/$/, "");
