import { Platform } from 'react-native';

declare global {
  var __CAMPUSBITE_CONFIG__: { apiUrl?: string } | undefined;
}

function resolveApiUrl(): string {
  const runtime = typeof globalThis !== 'undefined' ? globalThis.__CAMPUSBITE_CONFIG__?.apiUrl : undefined;
  const url = runtime || process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'android' ? 'http://10.0.2.2:4302' : 'http://localhost:4302');
  return url.replace(/\/$/, '');
}

/** Base URL of the CampusBite Go API (runtime config → build env → local default). */
export const API_URL = resolveApiUrl();

/** WebSocket endpoint derived from the API URL. */
export const WS_URL = API_URL.replace(/^http/, 'ws') + '/api/v1/ws';

/** Absolute URL for an API-served asset path such as /assets/images/dishes/x.webp. */
export function assetUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//.test(path)) return path;
  return API_URL + path;
}
