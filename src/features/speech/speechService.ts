import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { getApiBaseUrl } from '@/services/config';
import type { SpeechPayload } from '@/features/agent/types';

export interface SpeakOptions {
  rate?: number;
  onStart?: () => void;
  onDone?: () => void;
}

let activeWebAudio: HTMLAudioElement | null = null;
let activeNativePlayer: AudioPlayer | null = null;

export async function stopSpeaking(): Promise<void> {
  try {
    await Speech.stop();
  } catch {
    // Ignora erro caso nada esteja sendo falado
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

export async function speakPtBr(text: string, options: SpeakOptions = {}): Promise<void> {
  const clean = text.trim();
  if (!clean) {
    options.onDone?.();
    return;
  }

  await stopSpeaking();

  const rate = options.rate ?? 0.94;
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
      Speech.speak(clean, {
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

/**
 * Reproduz a fala vinda do Agente ClarIA:
 * - Se o backend retornou áudio neural real (MP3 da ElevenLabs), reproduz diretamente.
 * - Se estiver em modo Mock (WAV silencioso) ou sem áudio, utiliza voz PT-BR nativa.
 */
export async function playAgentSpeech(
  speech: SpeechPayload | null | undefined,
  options: SpeakOptions = {}
): Promise<void> {
  if (!speech || !speech.should_speak) {
    return;
  }

  const hasRealNeuralAudio =
    Boolean(speech.audio_url) &&
    Boolean(speech.audio_mime_type) &&
    speech.audio_mime_type?.toLowerCase() !== 'audio/wav';

  if (hasRealNeuralAudio && speech.audio_url) {
    await stopSpeaking();
    const fullUrl = speech.audio_url.startsWith('http')
      ? speech.audio_url
      : `${getApiBaseUrl()}${speech.audio_url}`;

    try {
      if (Platform.OS === 'web' && typeof Audio !== 'undefined') {
        await new Promise<void>((resolve, reject) => {
          const audio = new Audio(fullUrl);
          activeWebAudio = audio;
          audio.onplay = () => options.onStart?.();
          audio.onended = () => {
            activeWebAudio = null;
            options.onDone?.();
            resolve();
          };
          audio.onerror = () => {
            activeWebAudio = null;
            reject(new Error('Falha ao reproduzir áudio neural na web.'));
          };
          audio.play().catch(reject);
        });
        return;
      }

      const player = createAudioPlayer(fullUrl);
      activeNativePlayer = player;
      options.onStart?.();
      player.play();
      return;
    } catch {
      // Fallback transparente para síntese PT-BR nativa
    }
  }

  await speakPtBr(speech.text, {
    rate: speech.rate || options.rate || 0.94,
    onStart: options.onStart,
    onDone: options.onDone,
  });
}
