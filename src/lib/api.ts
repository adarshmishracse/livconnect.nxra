import { Platform } from 'react-native';

// Lazy-import SecureStore only on native to avoid web crash
let SecureStore: typeof import('expo-secure-store') | null = null;
if (Platform.OS !== 'web') {
  SecureStore = require('expo-secure-store');
}

function resolveApiUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001/api').replace(/\/$/, '');
  if (Platform.OS === 'web' || !/localhost|127\.0\.0\.1/.test(configured)) return configured;
  // On a physical device "localhost" is the phone itself; reuse the dev machine's IP that served the bundle.
  const hostUri: string | undefined = require('expo-constants').default?.expoConfig?.hostUri;
  const devHost = hostUri?.split(':')[0];
  return devHost ? configured.replace(/localhost|127\.0\.0\.1/, devHost) : configured;
}

const API_URL = resolveApiUrl();
const REQUEST_TIMEOUT_MS = 15000;

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    throw new ApiError(`Cannot reach the server at ${API_URL}. Check that the backend is running and your phone is on the same Wi-Fi.`, 0, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}
const TOKEN_KEY = 'auth_token';

async function getToken(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return localStorage.getItem(TOKEN_KEY);
    }
    return await SecureStore!.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setToken(token: string): Promise<void> {
  unauthorizedFired = false;
  if (Platform.OS === 'web') {
    localStorage.setItem(TOKEN_KEY, token);
    return;
  }
  await SecureStore!.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  if (Platform.OS === 'web') {
    localStorage.removeItem(TOKEN_KEY);
    return;
  }
  await SecureStore!.deleteItemAsync(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    public message: string,
    public statusCode: number,
    public code?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  method: string,
  path: string,
  data?: any,
  params?: Record<string, any>
): Promise<T> {
  const token = await getToken();

  let url = `${API_URL}${path}`;
  if (params) {
    const qs = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join('&');
    if (qs) url += `?${qs}`;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetchWithTimeout(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
  });

  const json = await res.json().catch(() => ({
    success: false,
    error: { message: 'Invalid response from server' },
  }));

  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('/auth/')) notifyUnauthorized();
    throw new ApiError(
      json.error?.message ?? 'Request failed',
      res.status,
      json.error?.code
    );
  }

  return json.data as T;
}

export type PaginatedResponse<T> = {
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
};

async function requestPaginated<T>(
  path: string,
  params?: Record<string, any>
): Promise<{ data: T[]; count: number }> {
  const token = await getToken();

  let url = `${API_URL}${path}`;
  if (params) {
    const qs = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join('&');
    if (qs) url += `?${qs}`;
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetchWithTimeout(url, { method: 'GET', headers });
  const json = await res.json().catch(() => ({ success: false, error: { message: 'Invalid response' } }));

  if (!res.ok) {
    if (res.status === 401 && token) notifyUnauthorized();
    throw new ApiError(json.error?.message ?? 'Request failed', res.status, json.error?.code);
  }

  return {
    data: json.data as T[],
    count: json.pagination?.total ?? (json.data as any[])?.length ?? 0,
  };
}

// A 401 on an authenticated call means the session expired or was revoked; the root layout
// registers a handler that clears the session and returns to login.
let unauthorizedHandler: (() => void) | null = null;
let unauthorizedFired = false;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
  unauthorizedFired = false;
}
function notifyUnauthorized() {
  if (unauthorizedFired || !unauthorizedHandler) return;
  unauthorizedFired = true;
  clearToken().catch(() => {}).finally(() => unauthorizedHandler?.());
}

function buildUrl(path: string, params?: Record<string, any>) {
  let url = path.startsWith('http') ? path : `${API_URL}${path}`;
  if (params) {
    const qs = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join('&');
    if (qs) url += `${url.includes('?') ? '&' : '?'}${qs}`;
  }
  return url;
}

export type UploadFile = { uri: string; name?: string; mimeType?: string };

/** Uploads an image/PDF picked on the device to POST /files and returns its public URL. */
async function upload(file: UploadFile): Promise<{ url: string }> {
  const token = await getToken();
  const name = file.name ?? file.uri.split('/').pop()?.split('?')[0] ?? `upload-${Date.now()}.jpg`;
  const type = file.mimeType ?? (name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(file.uri)).blob();
    form.append('file', blob, name);
  } else {
    form.append('file', { uri: file.uri, name, type } as any);
  }
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(`${API_URL}/files`, { method: 'POST', headers, body: form, signal: controller.signal });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(json.error?.message ?? 'Upload failed', res.status, json.error?.code);
    return json.data as { url: string };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('Upload failed. Check your connection and try again.', 0, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Downloads an authenticated file (Excel/PDF export, receipt) and hands it to the user:
 * web -> browser download, native -> saved to app storage then the share sheet.
 */
async function download(path: string, filename: string, params?: Record<string, any>): Promise<void> {
  const token = await getToken();
  const url = buildUrl(path, params);
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  if (Platform.OS === 'web') {
    const res = await fetch(url, { headers });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      throw new ApiError(json.error?.message ?? 'Download failed', res.status, json.error?.code);
    }
    const blob = await res.blob();
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
    return;
  }

  const FileSystem = require('expo-file-system') as typeof import('expo-file-system');
  const Sharing = require('expo-sharing') as typeof import('expo-sharing');
  const target = `${FileSystem.documentDirectory}${filename}`;
  const result = await FileSystem.downloadAsync(url, target, { headers });
  if (result.status >= 400) {
    await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => {});
    throw new ApiError(result.status === 401 ? 'Your session expired. Please log in again.' : 'Download failed', result.status);
  }
  if (await Sharing.isAvailableAsync()) {
    const mimeType = filename.endsWith('.pdf')
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    await Sharing.shareAsync(result.uri, { mimeType, dialogTitle: filename });
  }
}

/** Absolute URL for a stored file path such as `/uploads/abc.jpg` (backend serves it next to /api). */
export function fileUrl(pathOrUrl?: string | null): string | undefined {
  if (!pathOrUrl) return undefined;
  if (/^(https?:|data:|blob:|file:)/.test(pathOrUrl)) return pathOrUrl;
  return `${API_URL.replace(/\/api$/, '')}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

export const api = {
  get: <T>(path: string, params?: Record<string, any>) => request<T>('GET', path, undefined, params),
  post: <T>(path: string, data?: any) => request<T>('POST', path, data ?? {}),
  patch: <T>(path: string, data: any) => request<T>('PATCH', path, data),
  put: <T>(path: string, data: any) => request<T>('PUT', path, data),
  delete: <T>(path: string) => request<T>('DELETE', path),
  getPaginated: requestPaginated,
  upload,
  download,
};
