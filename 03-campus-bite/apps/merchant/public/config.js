// Runtime configuration for the merchant console.
// The container entrypoint overwrites this file, e.g.
//   window.__CAMPUSBITE_CONFIG__ = { apiUrl: "https://api.campusbite.example.com" }
// Leave apiUrl empty to use VITE_API_URL (build time) or http://localhost:4302.
window.__CAMPUSBITE_CONFIG__ = window.__CAMPUSBITE_CONFIG__ || { apiUrl: "" };
