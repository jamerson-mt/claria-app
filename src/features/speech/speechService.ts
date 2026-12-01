import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { agentApi } from '@/features/agent/api';
import type { SpeechPayload } from '@/features/agent/types';
import { getApiBaseUrl, getTunnelHeaders } from '@/services/config';

export interface SpeechCue {
  /** Trecho da frase que, ao ser pronunciado, ativa o destaque no elemento. */
  match: string;
  /** Identificador lógico do elemento na tela a receber destaque visual. */
  targetId: string;
}

export interface SpeakOptions {
  rate?: number;
  studentId?: string;
  cues?: SpeechCue[];
  onLoading?: () => void;
  onStart?: () => void;
  onHighlightChange?: (targetId: string | null) => void;
  onProgress?: (progress: number) => void;
  onDone?: () => void;
}

interface CueWindow {
  targetId: string;
  startRatio: number;
  endRatio: number;
}

interface CachedPreparedAudio {
  url: string;
  expiresAt: number;
}

const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_EJA_SPEECH_RATE = 0.96;
const MIN_VALID_MP3_BYTES = 512;
const preparedAudioCache = new Map<string, CachedPreparedAudio>();
const localAudioInFlight = new Map<string, Promise<string | null>>();

let speechToken = 0;
let currentNativeAudioMode: 'playback' | 'recording' | null = null;
let activeWebAudio: HTMLAudioElement | null = null;
let activeWebBlobUrl: string | null = null;
let activeWebRafId: number | null = null;
let activeNativePlayer: AudioPlayer | null = null;
let activeNativeSub: { remove: () => void } | null = null;
let activeFallbackTimer: ReturnType<typeof setInterval> | null = null;
let activeHighlightReset: (() => void) | null = null;
let speakingInProgress = false;

export function isSpeakingNow(): boolean {
  return speakingInProgress;
}

export function normalizePtBrPronunciation(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\bclaria\b/gi, 'Claríia')
    .replace(/\bclaría\b/gi, 'Claríia')
    .replace(/\beja\b/gi, 'Éja')
    .replace(/\bIA\b/g, 'inteligência artificial')
    .replace(/\b1º\b/g, 'primeiro')
    .replace(/\b2º\b/g, 'segundo');
}

function buildCacheKey(text: string, rate: number): string {
  const normalized = normalizePtBrPronunciation(text).toLowerCase();
  return `${getApiBaseUrl()}|ptbr-clariia-v5|${rate.toFixed(2)}|${normalized}`;
}

/**
 * Converte a lista de `cues` (trechos da fala -> targetId) em janelas proporcionais [0..1]
 * ponderadas pelas pausas naturais de pontuação em português.
 */
function buildCueTimeline(rawText: string, cues?: SpeechCue[]): CueWindow[] {
  if (!cues || cues.length === 0) return [];
  const clean = rawText.trim().replace(/\s+/g, ' ');
  if (!clean) return [];

  // Peso acumulado por caractere (vírgulas e pontos representam pausas mais longas)
  const cumulative: number[] = new Array(clean.length + 1).fill(0);
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    let weight = 1;
    if (ch === '.' || ch === '!' || ch === '?') {
      weight = 7;
    } else if (ch === ',' || ch === ';' || ch === ':') {
      weight = 4;
    } else if (ch === ' ') {
      weight = 0.6;
    }
    cumulative[i + 1] = cumulative[i] + weight;
  }

  const totalWeight = cumulative[clean.length] || 1;
  const lower = clean.toLowerCase();
  const windows: CueWindow[] = [];

  for (const cue of cues) {
    const needle = cue.match.trim().toLowerCase();
    if (!needle) continue;
    const startIdx = lower.indexOf(needle);
    if (startIdx < 0) continue;
    const endIdx = Math.min(clean.length, startIdx + needle.length);
    const startRatio = Math.max(0, cumulative[startIdx] / totalWeight - 0.02);
    const endRatio = Math.min(1, cumulative[endIdx] / totalWeight + 0.035);
    windows.push({
      targetId: cue.targetId,
      startRatio,
      endRatio,
    });
  }

  windows.sort((a, b) => a.startRatio - b.startRatio);
  return windows;
}

function resolveActiveCue(timeline: CueWindow[], progress: number): string | null {
  if (timeline.length === 0) return null;
  // Procura janela exata que cobre o progresso atual
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const item = timeline[i];
    if (progress >= item.startRatio && progress <= item.endRatio) {
      return item.targetId;
    }
  }
  return null;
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

function stableShortHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function buildLocalAudioFilename(fullUrl: string): string {
  const pathPart = fullUrl.split('?')[0] ?? fullUrl;
  const rawSlug = pathPart.split('/').pop() ?? 'audio';
  const safeSlug = rawSlug.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'audio';
  return `${safeSlug}_${stableShortHash(fullUrl)}.mp3`;
}

function isProbablyHtmlPayload(bytes: Uint8Array): boolean {
  let idx = 0;
  while (idx < bytes.length && idx < 32 && (bytes[idx] === 0x20 || bytes[idx] === 0x0a || bytes[idx] === 0x0d || bytes[idx] === 0x09)) {
    idx += 1;
  }
  // 0x3c = '<' (HTML/XML de página de erro ou aviso do túnel)
  return idx < bytes.length && bytes[idx] === 0x3c;
}

/**
 * Baixa o MP3 completo para o diretório de cache local do dispositivo (com suporte a headers
 * de túnel como ngrok) antes da reprodução. Assim o ExoPlayer/AVPlayer lê 100% do disco local,
 * eliminando pausas de buffering no meio das palavras mesmo em conexões instáveis.
 */
async function ensureLocalNativeAudioUri(fullUrl: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;

  const existingPromise = localAudioInFlight.get(fullUrl);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<string | null> => {
    try {
      const cacheDir = new Directory(Paths.cache, 'claria_tts');
      cacheDir.create({ intermediates: true, idempotent: true });

      const fileName = buildLocalAudioFilename(fullUrl);
      const targetFile = new File(cacheDir, fileName);

      if (targetFile.exists && targetFile.size >= MIN_VALID_MP3_BYTES) {
        return targetFile.uri;
      }

      const tmpFile = new File(
        cacheDir,
        `${fileName}.${Date.now()}.${Math.floor(Math.random() * 10000)}.part`
      );
      const headers = getTunnelHeaders(fullUrl);

      try {
        await File.downloadFileAsync(fullUrl, tmpFile, {
          headers: Object.keys(headers).length > 0 ? headers : undefined,
          idempotent: true,
        });

        if (!tmpFile.exists || tmpFile.size < MIN_VALID_MP3_BYTES) {
          if (tmpFile.exists) tmpFile.delete();
          return null;
        }

        // Protege contra páginas HTML de erro/aviso (ex.: ngrok ou proxy)
        const sample = tmpFile.bytesSync();
        if (sample.length < MIN_VALID_MP3_BYTES || isProbablyHtmlPayload(sample)) {
          tmpFile.delete();
          return null;
        }

        if (targetFile.exists) {
          try {
            targetFile.delete();
          } catch {
            // segue com overwrite
          }
        }
        await tmpFile.move(targetFile, { overwrite: true });
        return targetFile.uri;
      } catch {
        try {
          if (tmpFile.exists) tmpFile.delete();
        } catch {
          // noop
        }
        return null;
      }
    } catch {
      return null;
    } finally {
      localAudioInFlight.delete(fullUrl);
    }
  })();

  localAudioInFlight.set(fullUrl, task);
  return task;
}

/**
 * Alterna a sessão de áudio nativa entre gravação (microfone) e reprodução (alto-falante).
 * Essencial no iOS/Android para que a voz da Layla volte ao alto-falante principal após gravar.
 */
export async function setNativeAudioSessionMode(
  mode: 'playback' | 'recording'
): Promise<void> {
  if (Platform.OS === 'web' || currentNativeAudioMode === mode) return;
  try {
    await setAudioModeAsync({
      allowsRecording: mode === 'recording',
      playsInSilentMode: true,
      shouldRouteThroughEarpiece: false,
    });
    currentNativeAudioMode = mode;
  } catch {
    // Segue sem interromper caso o dispositivo ignore alguma flag de áudio
  }
}

async function ensureNativeAudioMode(): Promise<void> {
  await setNativeAudioSessionMode('playback');
}

function cleanupWebRaf(): void {
  if (activeWebRafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(activeWebRafId);
    activeWebRafId = null;
  }
}

function cleanupFallbackTimer(): void {
  if (activeFallbackTimer !== null) {
    clearInterval(activeFallbackTimer);
    activeFallbackTimer = null;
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
  speakingInProgress = false;

  cleanupWebRaf();
  cleanupFallbackTimer();

  if (activeHighlightReset) {
    const reset = activeHighlightReset;
    activeHighlightReset = null;
    reset();
  }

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

  if (activeWebBlobUrl) {
    try {
      URL.revokeObjectURL(activeWebBlobUrl);
    } catch {
      // noop
    }
    activeWebBlobUrl = null;
  }

  cleanupNativePlayer();
}

async function playRemoteAudioUrl(
  fullUrl: string,
  token: number,
  timeline: CueWindow[],
  options: SpeakOptions
): Promise<boolean> {
  if (token !== speechToken) return false;

  let lastHighlight: string | null = null;
  const emitProgress = (progress: number) => {
    const clamped = Math.max(0, Math.min(1, progress));
    options.onProgress?.(clamped);
    if (timeline.length > 0 && options.onHighlightChange) {
      const nextTarget = resolveActiveCue(timeline, clamped);
      if (nextTarget !== lastHighlight) {
        lastHighlight = nextTarget;
        options.onHighlightChange(nextTarget);
      }
    }
  };

  const clearHighlight = () => {
    if (lastHighlight !== null) {
      lastHighlight = null;
      options.onHighlightChange?.(null);
    }
  };

  activeHighlightReset = clearHighlight;

  const tunnelHeaders = getTunnelHeaders(fullUrl);
  const hasTunnelHeaders = Object.keys(tunnelHeaders).length > 0;

  if (Platform.OS === 'web' && typeof Audio !== 'undefined') {
    // Na Web, baixa o MP3 inteiro para Blob local antes de tocar (zero buffering durante a fala)
    let playbackUrl = fullUrl;
    let blobUrl: string | null = null;
    try {
      const res = await fetch(fullUrl, hasTunnelHeaders ? { headers: tunnelHeaders } : undefined);
      if (!res.ok || token !== speechToken) return false;
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) return false;
      const blob = await res.blob();
      if (blob.size < MIN_VALID_MP3_BYTES || token !== speechToken) return false;
      blobUrl = URL.createObjectURL(blob);
      activeWebBlobUrl = blobUrl;
      playbackUrl = blobUrl;
    } catch {
      if (hasTunnelHeaders) return false;
    }

    return new Promise<boolean>((resolve) => {
      const audio = new Audio(playbackUrl);
      activeWebAudio = audio;
      let settled = false;

      const tick = () => {
        if (settled || token !== speechToken) {
          cleanupWebRaf();
          return;
        }
        if (!audio.paused && Number.isFinite(audio.duration) && audio.duration > 0) {
          emitProgress(audio.currentTime / audio.duration);
        }
        if (typeof requestAnimationFrame === 'function') {
          activeWebRafId = requestAnimationFrame(tick);
        }
      };

      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        cleanupWebRaf();
        clearHighlight();
        if (activeHighlightReset === clearHighlight) {
          activeHighlightReset = null;
        }
        if (activeWebAudio === audio) {
          activeWebAudio = null;
        }
        if (blobUrl) {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {
            // noop
          }
          if (activeWebBlobUrl === blobUrl) {
            activeWebBlobUrl = null;
          }
          blobUrl = null;
        }
        if (ok) {
          options.onProgress?.(1);
          options.onDone?.();
        }
        resolve(ok);
      };

      audio.onplay = () => {
        if (token === speechToken) {
          options.onStart?.();
          tick();
        }
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);

      audio.play().catch(() => finish(false));
    });
  }

  await ensureNativeAudioMode();
  if (token !== speechToken) return false;

  // Baixa o MP3 completo para o cache local (com headers do ngrok/servidor) antes de tocar.
  // Assim o player nativo lê 100% do armazenamento local e nunca pausa no meio de uma palavra.
  const localFileUri = await ensureLocalNativeAudioUri(fullUrl);
  if (token !== speechToken) return false;

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let started = false;
    let playRequested = false;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;
    let loadTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      if (loadTimer) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      clearHighlight();
      if (activeHighlightReset === clearHighlight) {
        activeHighlightReset = null;
      }
      cleanupNativePlayer();
      if (ok) {
        options.onProgress?.(1);
        options.onDone?.();
      }
      resolve(ok);
    };

    try {
      const source = localFileUri
        ? localFileUri
        : hasTunnelHeaders
          ? { uri: fullUrl, headers: tunnelHeaders }
          : fullUrl;
      const player = createAudioPlayer(source, {
        updateInterval: 80,
        downloadFirst: false,
        preferredForwardBufferDuration: 30,
      });
      activeNativePlayer = player;

      const triggerPlayOnce = () => {
        if (playRequested || settled || token !== speechToken) return;
        playRequested = true;
        player.play();
      };

      activeNativeSub = player.addListener('playbackStatusUpdate', (status) => {
        if (token !== speechToken) {
          finish(true);
          return;
        }
        if (status.isLoaded && !playRequested) {
          triggerPlayOnce();
        }
        if (status.playing && !started) {
          started = true;
          if (loadTimer) {
            clearTimeout(loadTimer);
            loadTimer = null;
          }
          options.onStart?.();
        }
        if (status.playing && status.duration > 0) {
          emitProgress(status.currentTime / status.duration);
        }
        if (status.didJustFinish) {
          finish(true);
        }
      });

      // Fallback rápido caso o download/buffer trave antes de iniciar
      loadTimer = setTimeout(() => {
        if (!started && !settled) {
          finish(false);
        }
      }, 12_000);

      safetyTimer = setTimeout(() => {
        finish(started);
      }, 30_000);

      if (player.isLoaded) {
        triggerPlayOnce();
      }
    } catch {
      finish(false);
    }
  });
}

async function speakWithDeviceFallback(
  text: string,
  token: number,
  timeline: CueWindow[],
  options: SpeakOptions
): Promise<void> {
  if (token !== speechToken) return;
  const rate = options.rate ?? DEFAULT_EJA_SPEECH_RATE;
  const spokenText = normalizePtBrPronunciation(text);
  const estimatedMs = Math.max(1200, Math.round((spokenText.length * 64) / rate));

  let lastHighlight: string | null = null;
  const clearHighlight = () => {
    if (lastHighlight !== null) {
      lastHighlight = null;
      options.onHighlightChange?.(null);
    }
  };
  activeHighlightReset = clearHighlight;

  return new Promise<void>((resolve) => {
    let settled = false;
    const startedAt = Date.now();

    const finish = () => {
      if (settled) return;
      settled = true;
      cleanupFallbackTimer();
      clearHighlight();
      if (activeHighlightReset === clearHighlight) {
        activeHighlightReset = null;
      }
      options.onProgress?.(1);
      options.onDone?.();
      resolve();
    };

    try {
      options.onStart?.();

      if (timeline.length > 0 || options.onProgress) {
        activeFallbackTimer = setInterval(() => {
          if (settled || token !== speechToken) {
            cleanupFallbackTimer();
            return;
          }
          const progress = Math.min(0.98, (Date.now() - startedAt) / estimatedMs);
          options.onProgress?.(progress);
          if (timeline.length > 0 && options.onHighlightChange) {
            const nextTarget = resolveActiveCue(timeline, progress);
            if (nextTarget !== lastHighlight) {
              lastHighlight = nextTarget;
              options.onHighlightChange(nextTarget);
            }
          }
        }, 90);
      }

      Speech.speak(spokenText, {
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

export async function preloadSpeech(
  text: string,
  options: { rate?: number; studentId?: string } = {}
): Promise<void> {
  const clean = text.trim();
  if (!clean) return;
  const rate = options.rate ?? DEFAULT_EJA_SPEECH_RATE;
  const fullUrl = await resolveBackendLaylaAudioUrl(clean, rate, options.studentId);
  if (fullUrl && Platform.OS !== 'web') {
    // Já deixa o MP3 baixado no cache local do celular para tocar em 0ms sem pausa
    await ensureLocalNativeAudioUri(fullUrl);
  }
}

/**
 * Fala em português usando a voz neural Layla servida pelo claria-backend,
 * sincronizando em tempo real os destaques visuais (`cues`) na tela.
 */
export async function speakPtBr(text: string, options: SpeakOptions = {}): Promise<void> {
  const clean = text.trim();
  if (!clean) {
    options.onDone?.();
    return;
  }

  await stopSpeaking();
  const token = speechToken;
  speakingInProgress = true;
  const rate = options.rate ?? DEFAULT_EJA_SPEECH_RATE;
  const timeline = buildCueTimeline(clean, options.cues);

  try {
    options.onLoading?.();
    const neuralUrl = await resolveBackendLaylaAudioUrl(clean, rate, options.studentId);
    if (token !== speechToken) return;

    if (neuralUrl) {
      const played = await playRemoteAudioUrl(neuralUrl, token, timeline, options);
      if (played || token !== speechToken) {
        return;
      }
      preparedAudioCache.delete(buildCacheKey(clean, rate));
    }

    await speakWithDeviceFallback(clean, token, timeline, options);
  } finally {
    if (token === speechToken) {
      speakingInProgress = false;
    }
  }
}

export async function playAgentSpeech(
  speech: SpeechPayload | null | undefined,
  options: SpeakOptions = {}
): Promise<void> {
  if (!speech || !speech.should_speak) {
    return;
  }

  await stopSpeaking();
  const token = speechToken;
  speakingInProgress = true;
  const timeline = buildCueTimeline(speech.text, options.cues);

  try {
    if (isRealNeuralAudio(speech) && speech.audio_url) {
      const fullUrl = resolveFullAudioUrl(speech.audio_url);
      const played = await playRemoteAudioUrl(fullUrl, token, timeline, options);
      if (played || token !== speechToken) {
        return;
      }
    }

    await speakWithDeviceFallback(speech.text, token, timeline, {
      ...options,
      rate: speech.rate || options.rate || DEFAULT_EJA_SPEECH_RATE,
    });
  } finally {
    if (token === speechToken) {
      speakingInProgress = false;
    }
  }
}
