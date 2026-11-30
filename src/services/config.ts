import { Platform } from 'react-native';
import { storage } from './storage';

const CUSTOM_API_URL_KEY = 'claria_custom_api_url_v1';

let cachedBaseUrl: string | null = null;

function resolveDefaultApiUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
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
    cachedBaseUrl = saved.trim().replace(/\/+$/, '');
  } else {
    cachedBaseUrl = resolveDefaultApiUrl();
  }
  return cachedBaseUrl;
}

export async function setCustomApiBaseUrl(url: string | null): Promise<string> {
  const cleaned = url?.trim().replace(/\/+$/, '') ?? '';
  if (!cleaned) {
    await storage.removeItem(CUSTOM_API_URL_KEY);
    cachedBaseUrl = resolveDefaultApiUrl();
    return cachedBaseUrl;
  }
  await storage.setItem(CUSTOM_API_URL_KEY, cleaned);
  cachedBaseUrl = cleaned;
  return cachedBaseUrl;
}
