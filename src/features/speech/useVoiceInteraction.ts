import {
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  useAudioRecorder,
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
  isSpeakingNow,
  playAgentSpeech,
  setNativeAudioSessionMode,
  stopSpeaking,
} from '@/features/speech/speechService';

export type VoiceInteractionPhase =
  | 'idle'
  | 'listening'
  | 'speech'
  | 'processing'
  | 'speaking'
  | 'error';

export interface VoiceActionOutcome {
  /** Se true, evita tocar response.speech (ex.: quando REPEAT_AUDIO já disparou a fala própria da tela). */
  skipDefaultSpeech?: boolean;
  /** Se true, indica que a tela vai navegar após a resposta (não reabre microfone automaticamente). */
  willNavigate?: boolean;
  /** Callback opcional executado logo após a ClarIA concluir a fala de confirmação. */
  afterSpeechAction?: () => void;
}

export interface UseVoiceInteractionOptions {
  studentId: string | null;
  getUiContext: () => UIContext;
  onResponse: (response: AgentInteractionResponse) => VoiceActionOutcome | void;
  /** Quando ativo ("Falar com a ClarIA"), reabre o microfone após a ClarIA responder e entra em repouso se houver silêncio. */
  autoListenEnabled?: boolean;
  /** Chamado opcionalmente ao gravar no cache de diálogo o que foi respondido. */
  onSpokenReply?: (text: string) => void;
}

export interface UseVoiceInteractionResult {
  phase: VoiceInteractionPhase;
  /** Nível de áudio normalizado [0..1] para animar ondas da voz em tempo real. */
  audioLevel: number;
  /** Duração atual da captura em segundos inteiros. */
  durationSeconds: number;
  /** Indica se o aparelho está com detecção automática de fim de fala ativa. */
  autoDetectActive: boolean;
  /** Última transcrição compreendida pelo Whisper. */
  lastTranscript: string | null;
  /** Mensagem curta e amigável de estado (ou aviso calmo de permissão/repouso). */
  statusText: string | null;
  /** Alterna: em repouso inicia escuta; falando conclui e envia; aguardando sem fala coloca em repouso. */
  toggleListening: () => Promise<void>;
  /** Inicia explicitamente a captura nativa de voz com VAD automático. */
  startListening: () => Promise<void>;
  /** Agenda abertura automática do microfone (ex.: logo após a ClarIA terminar de apresentar a tela). */
  scheduleAutoListen: (delayMs?: number) => void;
  /** Encerra a captura atual e envia para o backend. */
  stopAndSend: () => Promise<void>;
  /** Cancela captura ou processamento sem enviar comando. */
  cancelListening: () => Promise<void>;
}

const VAD_POLL_INTERVAL_MS = 100;
const AMBIENT_CALIBRATION_MS = 320;
const ONSET_CONSECUTIVE_TICKS = 2;
const NO_SPEECH_SLEEP_MS = 5_500;
const SILENCE_AFTER_SPEECH_MS = 1_350;
const MIN_SPEECH_MS = 320;
const MIN_MANUAL_RECORDING_MS = 350;
const MAX_RECORDING_SECONDS = 15;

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
  const scaled = (metering + 54) / 48;
  return Math.max(0, Math.min(1, scaled));
}

function isCapturingPhase(phase: VoiceInteractionPhase): boolean {
  return phase === 'listening' || phase === 'speech';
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

  const [phase, setPhase] = useState<VoiceInteractionPhase>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [autoDetectActive, setAutoDetectActive] = useState(Platform.OS !== 'web');
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);

  const phaseRef = useRef<VoiceInteractionPhase>('idle');
  const mountedRef = useRef(true);
  const interactionTokenRef = useRef(0);
  const sessionIdRef = useRef<string | null>(null);
  const recordingStartedAtRef = useRef<number>(0);
  const speechStartedAtRef = useRef<number>(0);
  const lastVoiceAtRef = useRef<number>(0);
  const consecutiveSpeechTicksRef = useRef<number>(0);
  const ambientSamplesRef = useRef<number[]>([]);
  const ambientFloorDbRef = useRef<number | null>(null);
  const receivedMeteringRef = useRef<boolean>(false);
  const consecutiveEmptyCountRef = useRef<number>(0);

  const vadIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoListenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopAndSendRef = useRef<() => Promise<void>>(async () => {});
  const startListeningRef = useRef<() => Promise<void>>(async () => {});
  const sleepForBatteryRef = useRef<() => Promise<void>>(async () => {});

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
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (maxDurationTimerRef.current) {
      clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
    if (autoListenTimerRef.current) {
      clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
  }, []);

  const resetMeters = useCallback(() => {
    if (mountedRef.current) {
      setAudioLevel(0);
      setDurationSeconds(0);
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

  /**
   * Coloca o microfone em repouso automático quando o estudante fica em silêncio,
   * liberando hardware/CPU e sem desperdiçar rede ou bateria.
   */
  const sleepForBattery = useCallback(async () => {
    if (!isCapturingPhase(phaseRef.current)) return;
    interactionTokenRef.current += 1;
    clearTimers();
    resetMeters();

    try {
      if (recorder.isRecording) {
        await recorder.stop();
      }
    } catch {
      // noop
    } finally {
      await setNativeAudioSessionMode('playback');
    }

    if (!mountedRef.current) return;
    setPhaseSafe('idle');
    setStatusText('Microfone em repouso para economizar bateria.');
    scheduleStatusClear(4500);
  }, [clearTimers, recorder, resetMeters, scheduleStatusClear, setPhaseSafe]);

  const cancelListening = useCallback(async () => {
    interactionTokenRef.current += 1;
    clearTimers();
    resetMeters();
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
  }, [clearTimers, recorder, resetMeters, setPhaseSafe]);

  const stopAndSend = useCallback(async () => {
    if (!isCapturingPhase(phaseRef.current) || !studentId) return;
    clearTimers();
    resetMeters();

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

    if (elapsedMs < MIN_MANUAL_RECORDING_MS || !audioUri) {
      setPhaseSafe('idle');
      setStatusText('Fale com calma perto do microfone — paro sozinha ao concluir.');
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
        setStatusText('Não ouvi com clareza. Pode falar novamente?');
      }

      const outcome = onResponseRef.current(response) ?? {};
      const backendRequestedListen = response.frontend_actions.some(
        (act) =>
          act.type === 'TOGGLE_MIC' &&
          act.params?.listening === true &&
          act.params?.after_speech === true
      );

      // No modo "Falar com a ClarIA", volta a escutar após responder (e dorme em 5,5s se ficar calado)
      const wantsAutoListen =
        !outcome.willNavigate &&
        consecutiveEmptyCountRef.current < 2 &&
        (autoListenEnabledRef.current || backendRequestedListen);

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
        if (wantsAutoListen) {
          autoListenTimerRef.current = setTimeout(() => {
            if (mountedRef.current && phaseRef.current === 'idle') {
              void startListeningRef.current();
            }
          }, 520);
        } else {
          scheduleStatusClear(5500);
        }
      };

      if (!outcome.skipDefaultSpeech && response.speech?.should_speak) {
        setPhaseSafe('speaking');
        onSpokenReplyRef.current?.(response.speech.text);
        await playAgentSpeech(response.speech, {
          onDone: finishAfterReply,
        });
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
  }, [clearTimers, recorder, resetMeters, scheduleStatusClear, setPhaseSafe, studentId]);

  const startListening = useCallback(async () => {
    if (!studentId) return;
    if (isCapturingPhase(phaseRef.current) || phaseRef.current === 'processing') return;

    interactionTokenRef.current += 1;
    const token = interactionTokenRef.current;
    clearTimers();
    resetMeters();
    if (statusClearTimerRef.current) {
      clearTimeout(statusClearTimerRef.current);
      statusClearTimerRef.current = null;
    }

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
        setStatusText('Permita o uso do microfone para falar com a ClarIA.');
        scheduleStatusClear(6500);
        return;
      }

      latestRecordedUrlRef.current = null;
      await setNativeAudioSessionMode('recording');
      try {
        await recorder.prepareToRecordAsync(VOICE_RECORDING_OPTIONS);
      } catch {
        await recorder.prepareToRecordAsync({
          ...RecordingPresets.HIGH_QUALITY,
          isMeteringEnabled: true,
        });
      }
      if (!mountedRef.current || token !== interactionTokenRef.current) {
        await setNativeAudioSessionMode('playback');
        return;
      }

      const startedAt = Date.now();
      recordingStartedAtRef.current = startedAt;
      speechStartedAtRef.current = 0;
      lastVoiceAtRef.current = 0;
      consecutiveSpeechTicksRef.current = 0;
      ambientSamplesRef.current = [];
      ambientFloorDbRef.current = null;
      receivedMeteringRef.current = false;

      recorder.record({ forDuration: MAX_RECORDING_SECONDS });
      setPhaseSafe('listening');
      setAutoDetectActive(Platform.OS !== 'web');
      setStatusText(
        Platform.OS === 'web'
          ? 'Pode falar... toque de novo quando terminar.'
          : 'Pode falar... paro sozinha quando você concluir.'
      );

      // Loop leve (100 ms) de VAD adaptativo: conclui fala ao pausar e dorme se não houver voz
      vadIntervalRef.current = setInterval(() => {
        if (!mountedRef.current || token !== interactionTokenRef.current) {
          clearTimers();
          return;
        }
        if (!isCapturingPhase(phaseRef.current)) return;

        let status;
        try {
          status = recorder.getStatus();
        } catch {
          return;
        }

        const now = Date.now();
        const elapsed = now - recordingStartedAtRef.current;
        setDurationSeconds(Math.max(0, Math.floor(status.durationMillis / 1000)));

        const db = status.metering;
        const hasMeter = typeof db === 'number' && Number.isFinite(db);
        if (hasMeter) {
          receivedMeteringRef.current = true;
          setAudioLevel(normalizeMeteringDb(db));
        }

        // Em plataformas sem metering (ex.: Web), mantém envio manual + limite de segurança
        if (!receivedMeteringRef.current) {
          if (elapsed > 1500) {
            setAutoDetectActive(false);
          }
          return;
        }

        const currentDb = db as number;

        // 1. Calibração rápida do ruído ambiente (320 ms iniciais)
        if (elapsed < AMBIENT_CALIBRATION_MS) {
          if (currentDb > -155) {
            ambientSamplesRef.current.push(currentDb);
          }
          return;
        }

        if (ambientFloorDbRef.current === null) {
          const samples = ambientSamplesRef.current;
          if (samples.length > 0) {
            const sorted = [...samples].sort((a, b) => a - b);
            const median = sorted[Math.floor(sorted.length / 2)];
            ambientFloorDbRef.current = Math.max(-60, Math.min(-24, median));
          } else {
            ambientFloorDbRef.current = -48;
          }
        }

        const ambient = ambientFloorDbRef.current;
        const onsetThresholdDb = Math.max(-42, Math.min(-18, ambient + 8.5));
        const continueThresholdDb = onsetThresholdDb - 4.5;

        // 2. Aguardando início da fala -> dorme em 5,5s se não falar (economia de bateria)
        if (phaseRef.current === 'listening') {
          if (currentDb >= onsetThresholdDb) {
            consecutiveSpeechTicksRef.current += 1;
            if (consecutiveSpeechTicksRef.current >= ONSET_CONSECUTIVE_TICKS) {
              speechStartedAtRef.current = now;
              lastVoiceAtRef.current = now;
              setPhaseSafe('speech');
              setStatusText('Ouvindo você... concluo assim que pausar.');
            }
          } else {
            consecutiveSpeechTicksRef.current = 0;
            if (elapsed >= NO_SPEECH_SLEEP_MS) {
              void sleepForBatteryRef.current();
            }
          }
          return;
        }

        // 3. Fala em andamento -> conclui e envia automaticamente após 1,35s de silêncio
        if (phaseRef.current === 'speech') {
          if (currentDb >= continueThresholdDb) {
            lastVoiceAtRef.current = now;
          } else {
            const silenceMs = now - lastVoiceAtRef.current;
            const spokenMs = now - speechStartedAtRef.current;
            if (silenceMs >= SILENCE_AFTER_SPEECH_MS && spokenMs >= MIN_SPEECH_MS) {
              void stopAndSendRef.current();
            }
          }
        }
      }, VAD_POLL_INTERVAL_MS);

      maxDurationTimerRef.current = setTimeout(() => {
        if (!mountedRef.current || token !== interactionTokenRef.current) return;
        if (phaseRef.current === 'speech' || !receivedMeteringRef.current) {
          void stopAndSendRef.current();
        } else if (phaseRef.current === 'listening') {
          void sleepForBatteryRef.current();
        }
      }, MAX_RECORDING_SECONDS * 1000);
    } catch {
      await setNativeAudioSessionMode('playback');
      if (!mountedRef.current) return;
      setPhaseSafe('error');
      setStatusText('Não consegui abrir o microfone agora. Tente novamente.');
      scheduleStatusClear(5000);
    }
  }, [clearTimers, recorder, resetMeters, scheduleStatusClear, setPhaseSafe, studentId]);

  const scheduleAutoListen = useCallback(
    (delayMs = 480) => {
      if (!autoListenEnabledRef.current || !studentId) return;
      if (autoListenTimerRef.current) {
        clearTimeout(autoListenTimerRef.current);
      }
      const attempt = () => {
        if (!mountedRef.current || phaseRef.current !== 'idle') return;
        // Nunca interrompe uma fala da ClarIA que ainda esteja em andamento (ex.: handoff entre telas)
        if (isSpeakingNow()) {
          autoListenTimerRef.current = setTimeout(attempt, 450);
          return;
        }
        void startListeningRef.current();
      };
      autoListenTimerRef.current = setTimeout(attempt, delayMs);
    },
    [studentId]
  );

  useEffect(() => {
    stopAndSendRef.current = stopAndSend;
    startListeningRef.current = startListening;
    sleepForBatteryRef.current = sleepForBattery;
  }, [sleepForBattery, startListening, stopAndSend]);

  const toggleListening = useCallback(async () => {
    if (phaseRef.current === 'speech') {
      await stopAndSend();
    } else if (phaseRef.current === 'listening') {
      if (!receivedMeteringRef.current) {
        // Na Web (sem metering), o 2º toque conclui e envia normalmente
        await stopAndSend();
      } else {
        // No celular, tocar enquanto ainda não falou coloca em repouso imediato
        await sleepForBattery();
      }
    } else if (phaseRef.current === 'speaking') {
      await stopSpeaking();
      await startListening();
    } else if (phaseRef.current !== 'processing') {
      await startListening();
    }
  }, [sleepForBattery, startListening, stopAndSend]);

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

  return {
    phase,
    audioLevel,
    durationSeconds,
    autoDetectActive,
    lastTranscript,
    statusText,
    toggleListening,
    startListening,
    scheduleAutoListen,
    stopAndSend,
    cancelListening,
  };
}
