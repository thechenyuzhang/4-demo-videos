declare global {
  interface Window {
    __CAMPUSBITE_CONFIG__?: { apiUrl?: string }
  }
}

/** Resolves the API base URL: runtime config.js > build-time env > local default. */
export const API_URL: string = (
  window.__CAMPUSBITE_CONFIG__?.apiUrl ||
  (import.meta.env.VITE_API_URL as string | undefined) ||
  'http://localhost:4302'
).replace(/\/+$/, '')

export const WS_URL = API_URL.replace(/^http/, 'ws')

/** Absolute URL for an API-served asset path such as /assets/images/dishes/x.webp. */
export function assetUrl(path: string | undefined | null): string | undefined {
  if (!path) return undefined
  if (/^https?:\/\//.test(path)) return path
  return API_URL + path
}
