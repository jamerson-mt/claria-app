import {
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { agentApi } from '@/features/agent/api';
import type {
  AgentInteractionResponse,
  UIContext,
} from '@/features/agent/types';
import {
  playAgentSpeech,
  setNativeAudioSessionMode,
  stopSpeaking,
} from '@/features/speech/speechService';

export type VoiceInteractionPhase =
  | 'idle'
  | 'recording'
  | 'processing'
  | 'speaking'
  | 'error';

export interface VoiceActionOutcome {
  /** Se true, evita tocar response.speech (ex.: quando REPEAT_AUDIO já disparou a fala própria da tela). */
  skipDefaultSpeech?: boolean;
  /** Se true, indica que a tela vai navegar após a resposta (não reabre microfone automaticamente). */
  willNavigate?: boolean;
  /** Callback opcional executado logo após a ClarIA concluir a fala de confirmação (ideal para navegação suave). */
  afterSpeechAction?: () => void;
}

export interface UseVoiceInteractionOptions {
  studentId: string | null;
  getUiContext: () => UIContext;
  onResponse: (response: AgentInteractionResponse) => VoiceActionOutcome | void;
  /** Quando ativo (modo "Falar com a ClarIA"), reabre o microfone se o agente solicitar TOGGLE_MIC após a fala. */
  autoListenEnabled?: boolean;
  /** Chamado opcionalmente ao gravar no cache de diálogo o que foi respondido. */
  onSpokenReply?: (text: string) => void;
}

export interface UseVoiceInteractionResult {
  phase: VoiceInteractionPhase;
  /** Nível de áudio normalizado [0..1] para animar ondas da voz em tempo real. */
  audioLevel: number;
  /** Duração atual da gravação em segundos inteiros. */
  durationSeconds: number;
  /** Última transcrição compreendida pelo Whisper. */
  lastTranscript: string | null;
  /** Mensagem curta e amigável de estado (ou aviso calmo de permissão/conexão). */
  statusText: string | null;
  /** Alterna entre começar a ouvir e enviar a gravação. */
  toggleListening: () => Promise<void>;
  /** Inicia explicitamente a captura nativa de voz. */
  startListening: () => Promise<void>;
  /** Encerra a gravação atual e envia para o backend. */
  stopAndSend: () => Promise<void>;
  /** Cancela gravação ou processamento sem enviar comando. */
  cancelListening: () => Promise<void>;
}

const MAX_RECORDING_SECONDS = 15;
const MIN_RECORDING_MS = 350;

const VOICE_RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
  numberOfChannels: 1,
  bitRate: 64_000,
  android: {
    ...RecordingPresets.HIGH_QUALITY.android,
    audioSource: 'voice_recognition',
  },
};

function inferAudioMetadata(uri: string): { filename: string; mimeType: string } {
  const lower = uri.toLowerCase();
  if (Platform.OS === 'web' || lower.endsWith('.webm')) {
    return { filename: 'voz.webm', mimeType: 'audio/webm' };
  }
  if (lower.endsWith('.3gp')) {
    return { filename: 'voz.3gp', mimeType: 'audio/3gpp' };
  }
  if (lower.endsWith('.wav')) {
    return { filename: 'voz.wav', mimeType: 'audio/wav' };
  }
  if (lower.endsWith('.ogg')) {
    return { filename: 'voz.ogg', mimeType: 'audio/ogg' };
  }
  return { filename: 'voz.m4a', mimeType: 'audio/mp4' };
}

function normalizeMeteringDb(metering?: number): number {
  if (typeof metering !== 'number' || !Number.isFinite(metering)) {
    return 0;
  }
  // dBFS típico vai de -160 (silêncio) até 0 (pico). Fala confortável fica entre -52 e -6 dBFS.
  const scaled = (metering + 54) / 48;
  return Math.max(0, Math.min(1, scaled));
}

export function useVoiceInteraction({
  studentId,
  getUiContext,
  onResponse,
  autoListenEnabled = false,
  onSpokenReply,
}: UseVoiceInteractionOptions): UseVoiceInteractionResult {
  const latestRecordedUrlRef = useRef<string | null>(null);
  const recorder = useAudioRecorder(VOICE_RECORDING_OPTIONS, (status) => {
    if (status.isFinished && status.url) {
      latestRecordedUrlRef.current = status.url;
    }
  });
  const recorderState = useAudioRecorderState(recorder, 120);

  const [phase, setPhase] = useState<VoiceInteractionPhase>('idle');
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);

  const phaseRef = useRef<VoiceInteractionPhase>('idle');
  const mountedRef = useRef(true);
  const interactionTokenRef = useRef(0);
  const sessionIdRef = useRef<string | null>(null);
  const recordingStartedAtRef = useRef<number>(0);
  const consecutiveEmptyCountRef = useRef(0);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoListenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopAndSendRef = useRef<() => Promise<void>>(async () => {});
  const startListeningRef = useRef<() => Promise<void>>(async () => {});

  const getUiContextRef = useRef(getUiContext);
  const onResponseRef = useRef(onResponse);
  const onSpokenReplyRef = useRef(onSpokenReply);
  const autoListenEnabledRef = useRef(autoListenEnabled);

  useEffect(() => {
    getUiContextRef.current = getUiContext;
    onResponseRef.current = onResponse;
    onSpokenReplyRef.current = onSpokenReply;
    autoListenEnabledRef.current = autoListenEnabled;
  }, [autoListenEnabled, getUiContext, onResponse, onSpokenReply]);

  const setPhaseSafe = useCallback((next: VoiceInteractionPhase) => {
    phaseRef.current = next;
    if (mountedRef.current) {
      setPhase(next);
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (maxDurationTimerRef.current) {
      clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
    if (autoListenTimerRef.current) {
      clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
  }, []);

  const scheduleStatusClear = useCallback((delayMs = 5000) => {
    if (statusClearTimerRef.current) {
      clearTimeout(statusClearTimerRef.current);
    }
    statusClearTimerRef.current = setTimeout(() => {
      if (mountedRef.current && phaseRef.current === 'idle') {
        setStatusText(null);
      }
    }, delayMs);
  }, []);

  const cancelListening = useCallback(async () => {
    interactionTokenRef.current += 1;
    clearTimers();
    if (recorder.isRecording) {
      try {
        await recorder.stop();
      } catch {
        // noop
      }
    }
    await setNativeAudioSessionMode('playback');
    if (mountedRef.current) {
      setStatusText(null);
    }
    setPhaseSafe('idle');
  }, [clearTimers, recorder, setPhaseSafe]);

  const stopAndSend = useCallback(async () => {
    if (phaseRef.current !== 'recording' || !studentId) return;
    clearTimers();

    const token = interactionTokenRef.current;
    const elapsedMs = Date.now() - recordingStartedAtRef.current;

    setPhaseSafe('processing');
    if (mountedRef.current) {
      setStatusText('Entendendo o que você disse...');
    }

    const pickValidUri = (): string | null => {
      const candidates = [
        recorder.uri,
        latestRecordedUrlRef.current,
        recorder.getStatus()?.url,
      ];
      for (const candidate of candidates) {
        if (typeof candidate === 'string' && candidate.trim().length > 0) {
          return candidate.trim();
        }
      }
      return null;
    };

    let audioUri: string | null = null;
    try {
      await recorder.stop();
      // Garante que o MediaRecorder finalize o cabeçalho MP4/M4A em disco antes do upload
      await new Promise((resolve) => setTimeout(resolve, 140));
      audioUri = pickValidUri();
    } catch {
      audioUri = pickValidUri();
    } finally {
      await setNativeAudioSessionMode('playback');
    }

    if (!mountedRef.current || token !== interactionTokenRef.current) {
      return;
    }

    if (elapsedMs < MIN_RECORDING_MS || !audioUri) {
      setPhaseSafe('idle');
      setStatusText('Toque, fale com calma e toque novamente para enviar.');
      scheduleStatusClear(4500);
      return;
    }

    try {
      const { filename, mimeType } = inferAudioMetadata(audioUri);
      const response = await agentApi.interactVoice({
        audioUri,
        filename,
        mimeType,
        payload: {
          student_id: studentId,
          session_id: sessionIdRef.current,
          ui_context: getUiContextRef.current(),
          language: 'pt',
          include_audio: true,
          inline_audio_base64: false,
        },
      });

      if (!mountedRef.current || token !== interactionTokenRef.current) {
        return;
      }

      sessionIdRef.current = response.session_id;
      const heard = response.transcript?.trim() ?? '';
      if (heard) {
        consecutiveEmptyCountRef.current = 0;
        setLastTranscript(heard);
        setStatusText(`Você disse: “${heard}”`);
      } else {
        consecutiveEmptyCountRef.current += 1;
        setStatusText('Não ouvi sua voz. Pode falar mais perto do microfone?');
      }

      const outcome = onResponseRef.current(response) ?? {};
      const wantsAutoListen =
        autoListenEnabledRef.current &&
        !outcome.willNavigate &&
        consecutiveEmptyCountRef.current < 2 &&
        response.frontend_actions.some(
          (act) =>
            act.type === 'TOGGLE_MIC' &&
            act.params?.listening === true &&
            act.params?.after_speech === true
        );

      let replyFinished = false;
      const finishAfterReply = () => {
        if (replyFinished || !mountedRef.current || token !== interactionTokenRef.current) {
          return;
        }
        replyFinished = true;
        setPhaseSafe('idle');
        if (outcome.afterSpeechAction) {
          outcome.afterSpeechAction();
          return;
        }
        scheduleStatusClear(5500);
        if (wantsAutoListen) {
          autoListenTimerRef.current = setTimeout(() => {
            if (mountedRef.current && phaseRef.current === 'idle') {
              void startListeningRef.current();
            }
          }, 480);
        }
      };

      if (!outcome.skipDefaultSpeech && response.speech?.should_speak) {
        setPhaseSafe('speaking');
        onSpokenReplyRef.current?.(response.speech.text);
        await playAgentSpeech(response.speech, {
          onDone: finishAfterReply,
        });
        // Garante retorno seguro caso o player finalize sem acionar onDone
        finishAfterReply();
      } else {
        finishAfterReply();
      }
    } catch (err) {
      if (!mountedRef.current || token !== interactionTokenRef.current) {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Não consegui entender agora. Tente tocar no microfone novamente.';
      setPhaseSafe('error');
      setStatusText(message);
      scheduleStatusClear(6000);
    }
  }, [clearTimers, recorder, scheduleStatusClear, setPhaseSafe, studentId]);

  const startListening = useCallback(async () => {
    if (!studentId) return;
    if (phaseRef.current === 'recording' || phaseRef.current === 'processing') return;

    interactionTokenRef.current += 1;
    const token = interactionTokenRef.current;
    clearTimers();
    if (statusClearTimerRef.current) {
      clearTimeout(statusClearTimerRef.current);
      statusClearTimerRef.current = null;
    }

    // Interrompe qualquer fala atual da ClarIA para não captar eco no microfone
    await stopSpeaking();
    if (!mountedRef.current || token !== interactionTokenRef.current) return;

    try {
      let permission = await getRecordingPermissionsAsync();
      if (!permission.granted) {
        permission = await requestRecordingPermissionsAsync();
      }
      if (!mountedRef.current || token !== interactionTokenRef.current) return;

      if (!permission.granted) {
        setPhaseSafe('error');
        setStatusText('Permita o uso do microfone nas configurações para falar com a ClarIA.');
        scheduleStatusClear(6500);
        return;
      }

      latestRecordedUrlRef.current = null;
      await setNativeAudioSessionMode('recording');
      try {
        await recorder.prepareToRecordAsync(VOICE_RECORDING_OPTIONS);
      } catch {
        // Fallback para dispositivos Android que restringem audioSource=voice_recognition ou mono
        await recorder.prepareToRecordAsync({
          ...RecordingPresets.HIGH_QUALITY,
          isMeteringEnabled: true,
        });
      }
      if (!mountedRef.current || token !== interactionTokenRef.current) {
        await setNativeAudioSessionMode('playback');
        return;
      }

      recordingStartedAtRef.current = Date.now();
      recorder.record({ forDuration: MAX_RECORDING_SECONDS });
      setPhaseSafe('recording');
      setStatusText('Pode falar... toque de novo quando terminar.');

      maxDurationTimerRef.current = setTimeout(() => {
        if (mountedRef.current && phaseRef.current === 'recording') {
          void stopAndSendRef.current();
        }
      }, MAX_RECORDING_SECONDS * 1000);
    } catch {
      await setNativeAudioSessionMode('playback');
      if (!mountedRef.current) return;
      setPhaseSafe('error');
      setStatusText('Não consegui abrir o microfone agora. Tente novamente.');
      scheduleStatusClear(5000);
    }
  }, [clearTimers, recorder, scheduleStatusClear, setPhaseSafe, studentId]);

  useEffect(() => {
    stopAndSendRef.current = stopAndSend;
    startListeningRef.current = startListening;
  }, [startListening, stopAndSend]);

  const toggleListening = useCallback(async () => {
    if (phaseRef.current === 'recording') {
      await stopAndSend();
    } else if (phaseRef.current === 'speaking') {
      await stopSpeaking();
      await startListening();
    } else if (phaseRef.current !== 'processing') {
      await startListening();
    }
  }, [startListening, stopAndSend]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      interactionTokenRef.current += 1;
      clearTimers();
      if (statusClearTimerRef.current) {
        clearTimeout(statusClearTimerRef.current);
      }
      if (recorder.isRecording) {
        void recorder.stop().catch(() => {});
      }
      void setNativeAudioSessionMode('playback');
    };
  }, [clearTimers, recorder]);

  const audioLevel = phase === 'recording' ? normalizeMeteringDb(recorderState.metering) : 0;
  const durationSeconds =
    phase === 'recording' ? Math.max(0, Math.floor(recorderState.durationMillis / 1000)) : 0;

  return {
    phase,
    audioLevel,
    durationSeconds,
    lastTranscript,
    statusText,
    toggleListening,
    startListening,
    stopAndSend,
    cancelListening,
  };
}
