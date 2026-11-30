import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { agentApi } from '@/features/agent/api';
import type { SpeechPayload } from '@/features/agent/types';
import { getApiBaseUrl } from '@/services/config';

export interface SpeakOptions {
  rate?: number;
  studentId?: string;
  onLoading?: () => void;
  onStart?: () => void;
  onDone?: () => void;
}

interface CachedPreparedAudio {
  url: string;
  expiresAt: number;
}

const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_EJA_SPEECH_RATE = 0.96;
const preparedAudioCache = new Map<string, CachedPreparedAudio>();

let speechToken = 0;
let audioModeConfigured = false;
let activeWebAudio: HTMLAudioElement | null = null;
let activeNativePlayer: AudioPlayer | null = null;
let activeNativeSub: { remove: () => void } | null = null;

function normalizePtBrPronunciation(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\bclaria\b/gi, 'Claría')
    .replace(/\beja\b/gi, 'Éja')
    .replace(/\bIA\b/g, 'inteligência artificial')
    .replace(/\b1º\b/g, 'primeiro')
    .replace(/\b2º\b/g, 'segundo');
}

function buildCacheKey(text: string, rate: number): string {
  const normalized = normalizePtBrPronunciation(text).toLowerCase();
  return `${getApiBaseUrl()}|ptbr-v3|${rate.toFixed(2)}|${normalized}`;
}

function isRealNeuralAudio(speech: SpeechPayload | null | undefined): speech is SpeechPayload {
  return Boolean(
    speech?.audio_url &&
      speech.audio_mime_type &&
      speech.audio_mime_type.toLowerCase() !== 'audio/wav'
  );
}

function resolveFullAudioUrl(audioUrl: string): string {
  return audioUrl.startsWith('http') ? audioUrl : `${getApiBaseUrl()}${audioUrl}`;
}

async function ensureNativeAudioMode(): Promise<void> {
  if (Platform.OS === 'web' || audioModeConfigured) return;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
    });
    audioModeConfigured = true;
  } catch {
    // Segue sem interromper reprodução caso o ambiente ignore audio mode
  }
}

function cleanupNativePlayer(): void {
  if (activeNativeSub) {
    try {
      activeNativeSub.remove();
    } catch {
      // noop
    }
    activeNativeSub = null;
  }
  if (activeNativePlayer) {
    try {
      activeNativePlayer.pause();
      activeNativePlayer.remove();
    } catch {
      // noop
    }
    activeNativePlayer = null;
  }
}

export async function stopSpeaking(): Promise<void> {
  speechToken += 1;

  try {
    await Speech.stop();
  } catch {
    // noop
  }

  if (activeWebAudio) {
    try {
      activeWebAudio.pause();
      activeWebAudio.src = '';
    } catch {
      // noop
    }
    activeWebAudio = null;
  }

  cleanupNativePlayer();
}

async function playRemoteAudioUrl(
  fullUrl: string,
  token: number,
  options: SpeakOptions
): Promise<boolean> {
  if (token !== speechToken) return false;

  if (Platform.OS === 'web' && typeof Audio !== 'undefined') {
    return new Promise<boolean>((resolve) => {
      const audio = new Audio(fullUrl);
      activeWebAudio = audio;
      let settled = false;

      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (activeWebAudio === audio) {
          activeWebAudio = null;
        }
        if (ok) {
          options.onDone?.();
        }
        resolve(ok);
      };

      audio.onplay = () => {
        if (token === speechToken) {
          options.onStart?.();
        }
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);

      audio.play().catch(() => finish(false));
    });
  }

  await ensureNativeAudioMode();
  if (token !== speechToken) return false;

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let started = false;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      cleanupNativePlayer();
      if (ok) {
        options.onDone?.();
      }
      resolve(ok);
    };

    try {
      const player = createAudioPlayer(fullUrl, { updateInterval: 150 });
      activeNativePlayer = player;

      activeNativeSub = player.addListener('playbackStatusUpdate', (status) => {
        if (token !== speechToken) {
          finish(true);
          return;
        }
        if (status.playing && !started) {
          started = true;
          options.onStart?.();
        }
        if (status.didJustFinish) {
          finish(true);
        }
      });

      // Fallback de segurança caso o player nunca reporte término
      safetyTimer = setTimeout(() => {
        finish(started);
      }, 30_000);

      player.play();
    } catch {
      finish(false);
    }
  });
}

async function speakWithDeviceFallback(
  text: string,
  token: number,
  options: SpeakOptions
): Promise<void> {
  if (token !== speechToken) return;
  const rate = options.rate ?? DEFAULT_EJA_SPEECH_RATE;

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      options.onDone?.();
      resolve();
    };

    try {
      options.onStart?.();
      Speech.speak(normalizePtBrPronunciation(text), {
        language: 'pt-BR',
        rate,
        pitch: 1.0,
        onDone: finish,
        onStopped: finish,
        onError: finish,
      });
    } catch {
      finish();
    }
  });
}

async function resolveBackendLaylaAudioUrl(
  text: string,
  rate: number,
  studentId?: string
): Promise<string | null> {
  const key = buildCacheKey(text, rate);
  const cached = preparedAudioCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  try {
    const prepared = await agentApi.prepareSpeech({
      text: normalizePtBrPronunciation(text),
      student_id: studentId,
      speech_rate: rate,
    });
    if (isRealNeuralAudio(prepared) && prepared.audio_url) {
      const fullUrl = resolveFullAudioUrl(prepared.audio_url);
      preparedAudioCache.set(key, {
        url: fullUrl,
        expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
      });
      return fullUrl;
    }
  } catch {
    // Backend indisponível ou ElevenLabs sem chave: segue para fallback local
  }
  return null;
}

/**
 * Pré-aquece o áudio da Layla no backend em segundo plano (sem exibir erros).
 */
export async function preloadSpeech(
  text: string,
  options: { rate?: number; studentId?: string } = {}
): Promise<void> {
  const clean = text.trim();
  if (!clean) return;
  const rate = options.rate ?? DEFAULT_EJA_SPEECH_RATE;
  await resolveBackendLaylaAudioUrl(clean, rate, options.studentId);
}

/**
 * Fala em português usando prioritariamente a voz neural Layla servida pelo claria-backend
 * (sem armazenar nenhuma chave da ElevenLabs no app), com fallback automático PT-BR.
 */
export async function speakPtBr(text: string, options: SpeakOptions = {}): Promise<void> {
  const clean = text.trim();
  if (!clean) {
    options.onDone?.();
    return;
  }

  await stopSpeaking();
  const token = speechToken;
  const rate = options.rate ?? DEFAULT_EJA_SPEECH_RATE;

  options.onLoading?.();
  const neuralUrl = await resolveBackendLaylaAudioUrl(clean, rate, options.studentId);
  if (token !== speechToken) return;

  if (neuralUrl) {
    const played = await playRemoteAudioUrl(neuralUrl, token, options);
    if (played || token !== speechToken) {
      return;
    }
    // Se a URL em cache expirou no servidor, limpa o cache local e cai no fallback
    preparedAudioCache.delete(buildCacheKey(clean, rate));
  }

  await speakWithDeviceFallback(clean, token, options);
}

/**
 * Reproduz a fala já retornada em um payload do Agente ClarIA (ex.: /calibrate ou /interact).
 */
export async function playAgentSpeech(
  speech: SpeechPayload | null | undefined,
  options: SpeakOptions = {}
): Promise<void> {
  if (!speech || !speech.should_speak) {
    return;
  }

  await stopSpeaking();
  const token = speechToken;

  if (isRealNeuralAudio(speech) && speech.audio_url) {
    const fullUrl = resolveFullAudioUrl(speech.audio_url);
    const played = await playRemoteAudioUrl(fullUrl, token, options);
    if (played || token !== speechToken) {
      return;
    }
  }

  await speakWithDeviceFallback(speech.text, token, {
    ...options,
    rate: speech.rate || options.rate || DEFAULT_EJA_SPEECH_RATE,
  });
}
