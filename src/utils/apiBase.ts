/**
 * Resolves backend API URLs so requests work both on the web (same-origin relative paths)
 * and inside a bundled Capacitor Android APK (using VITE_API_BASE_URL).
 */
const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
const API_BASE = RAW_API_BASE.trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE ? `${API_BASE}${normalizedPath}` : normalizedPath;
}
