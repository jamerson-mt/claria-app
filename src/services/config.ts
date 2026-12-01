import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { storage } from './storage';

const CUSTOM_API_URL_KEY = 'claria_custom_api_url_v1';

let cachedBaseUrl: string | null = null;

function isLoopbackHost(host: string): boolean {
  const lower = host.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1';
}

function extractHostFromUri(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const withoutScheme = trimmed.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  const hostPort = withoutScheme.split('/')[0];
  if (!hostPort) return null;

  const host = hostPort.split(':')[0]?.trim();
  if (!host || isLoopbackHost(host)) return null;
  return host;
}

/**
 * Descobre automaticamente o IP do computador na rede local via Expo Dev Server
 * (ex.: 192.168.0.7 a partir de Constants.expoConfig.hostUri = "192.168.0.7:8081").
 */
export function detectDevMachineHost(): string | null {
  if (Platform.OS === 'web') return null;

  const candidates: (string | null | undefined)[] = [
    Constants.expoConfig?.hostUri,
    (Constants as unknown as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig
      ?.debuggerHost,
    Constants.linkingUri,
  ];

  for (const candidate of candidates) {
    const host = extractHostFromUri(candidate);
    if (host) return host;
  }
  return null;
}

function resolveWebOrigin(): string | null {
  if (Platform.OS !== 'web') return null;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return null;
}

export function normalizeApiUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed === '/' || trimmed.toLowerCase() === 'same-origin') {
    return resolveWebOrigin() ?? '';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/ngrok/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return `http://${trimmed}`;
}

export function getTunnelHeaders(url?: string): Record<string, string> {
  const target = url ?? getApiBaseUrl();
  if (/ngrok/i.test(target)) {
    return { 'ngrok-skip-browser-warning': 'true' };
  }
  return {};
}

function replaceLoopbackIfNative(url: string): string {
  if (Platform.OS === 'web') return url;
  const devHost = detectDevMachineHost();
  if (!devHost) return url;
  return url.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)(:\d+)?/i, `$1${devHost}$3`);
}

export function resolveDefaultApiUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    if (envUrl === '/' || envUrl.toLowerCase() === 'same-origin') {
      return resolveWebOrigin() ?? 'http://localhost:8000';
    }
    return replaceLoopbackIfNative(normalizeApiUrl(envUrl));
  }

  const devHost = detectDevMachineHost();
  if (devHost) {
    return `http://${devHost}:8000`;
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }
  return 'http://localhost:8000';
}

export function getApiBaseUrl(): string {
  return cachedBaseUrl ?? resolveDefaultApiUrl();
}

export async function loadSavedApiBaseUrl(): Promise<string> {
  const saved = await storage.getItem(CUSTOM_API_URL_KEY);
  if (saved && saved.trim()) {
    cachedBaseUrl = replaceLoopbackIfNative(normalizeApiUrl(saved));
  } else {
    cachedBaseUrl = resolveDefaultApiUrl();
  }
  return cachedBaseUrl;
}

export async function setCustomApiBaseUrl(url: string | null): Promise<string> {
  const cleaned = url ? normalizeApiUrl(url) : '';
  if (!cleaned) {
    await storage.removeItem(CUSTOM_API_URL_KEY);
    cachedBaseUrl = resolveDefaultApiUrl();
    return cachedBaseUrl;
  }
  const resolved = replaceLoopbackIfNative(cleaned);
  await storage.setItem(CUSTOM_API_URL_KEY, resolved);
  cachedBaseUrl = resolved;
  return cachedBaseUrl;
}
