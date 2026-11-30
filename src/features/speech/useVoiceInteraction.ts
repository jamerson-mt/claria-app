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
  | 'ending'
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
  /** Quando false ("Ouvir a ClarIA" desativado), executa ações em silêncio sem tocar TTS nem gerar áudio na ElevenLabs. */
  allowVoiceReply?: boolean;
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
  /** Última frase compreendida (já avaliada/corrigida pelo Gemini quando disponível). */
  lastTranscript: string | null;
  /** Indica se o texto exibido recebeu correção ortográfica/semântica pela IA. */
  transcriptWasCorrected: boolean;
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

const VAD_POLL_INTERVAL_MS = 80;
const AMBIENT_CALIBRATION_MS = 280;
const ONSET_CONSECUTIVE_TICKS = 2;
const ENDING_VISUAL_TICKS = 4; // ~320 ms de pausa -> indica "Concluindo..."
const END_OF_SPEECH_TICKS = 13; // ~1,04 s de silêncio sustentado -> envia sozinho
const NO_SPEECH_SLEEP_MS = 5_000;
const MIN_SPEECH_MS = 260;
const MIN_MANUAL_RECORDING_MS = 320;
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

export function isCapturingPhase(phase: VoiceInteractionPhase): boolean {
  return phase === 'listening' || phase === 'speech' || phase === 'ending';
}

export function useVoiceInteraction({
  studentId,
  getUiContext,
  onResponse,
  autoListenEnabled = false,
  allowVoiceReply = true,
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
  const [transcriptWasCorrected, setTranscriptWasCorrected] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  const phaseRef = useRef<VoiceInteractionPhase>('idle');
  const mountedRef = useRef(true);
  const interactionTokenRef = useRef(0);
  const sessionIdRef = useRef<string | null>(null);

  // Estado interno do VAD adaptativo com queda relativa ao pico de voz
  const recordingStartedAtRef = useRef<number>(0);
  const speechStartedAtRef = useRef<number>(0);
  const consecutiveSpeechTicksRef = useRef<number>(0);
  const silenceTicksRef = useRef<number>(0);
  const resumeVoiceTicksRef = useRef<number>(0);
  const ambientSamplesRef = useRef<number[]>([]);
  const noiseFloorDbRef = useRef<number | null>(null);
  const speechPeakDbRef = useRef<number>(-32);
  const smoothedDbRef = useRef<number>(-55);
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
  const allowVoiceReplyRef = useRef(allowVoiceReply);

  useEffect(() => {
    getUiContextRef.current = getUiContext;
    onResponseRef.current = onResponse;
    onSpokenReplyRef.current = onSpokenReply;
    autoListenEnabledRef.current = autoListenEnabled;
    allowVoiceReplyRef.current = allowVoiceReply;
  }, [allowVoiceReply, autoListenEnabled, getUiContext, onResponse, onSpokenReply]);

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
        setTranscriptWasCorrected(false);
      }
    }, delayMs);
  }, []);

  /**
   * Coloca o microfone em repouso automático quando o estudante fica em silêncio,
   * liberando hardware/CPU sem gastar rede nem bateria.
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
    setTranscriptWasCorrected(false);
    setStatusText('Em repouso para economizar bateria.');
    scheduleStatusClear(3800);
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
      setTranscriptWasCorrected(false);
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
      setTranscriptWasCorrected(false);
      setStatusText('Avaliando sua fala...');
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
      setStatusText('Fale perto do microfone — concluo sozinha ao pausar.');
      scheduleStatusClear(4200);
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
          include_audio: allowVoiceReplyRef.current,
          inline_audio_base64: false,
        },
      });

      if (!mountedRef.current || token !== interactionTokenRef.current) {
        return;
      }

      sessionIdRef.current = response.session_id;
      const corrected = response.corrected_transcript?.trim() ?? '';
      const raw = response.raw_transcript?.trim() ?? '';
      const heard = corrected || response.transcript?.trim() || '';
      const adjusted =
        Boolean(corrected) &&
        Boolean(raw) &&
        corrected.toLowerCase() !== raw.toLowerCase();

      if (heard) {
        consecutiveEmptyCountRef.current = 0;
        setLastTranscript(heard);
        setTranscriptWasCorrected(adjusted);
        setStatusText(`“${heard}”`);
      } else {
        consecutiveEmptyCountRef.current += 1;
        setTranscriptWasCorrected(false);
        setStatusText('Não ouvi com clareza. Pode repetir?');
      }

      const outcome = onResponseRef.current(response) ?? {};
      const backendRequestedListen = response.frontend_actions.some(
        (act) =>
          act.type === 'TOGGLE_MIC' &&
          act.params?.listening === true &&
          act.params?.after_speech === true
      );

      // Se a própria ação acabou de desativar "ouvir", respeita o silêncio imediatamente
      const disablesHearingNow = response.frontend_actions.some(
        (act) =>
          act.type === 'SET_PREFERENCE' &&
          act.target_id === 'ouvir' &&
          act.params?.enabled === false
      );
      const shouldSpeakReply =
        allowVoiceReplyRef.current &&
        !disablesHearingNow &&
        !outcome.skipDefaultSpeech &&
        Boolean(response.speech?.should_speak);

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
          }, 480);
        } else {
          scheduleStatusClear(5500);
        }
      };

      if (shouldSpeakReply && response.speech) {
        setPhaseSafe('speaking');
        onSpokenReplyRef.current?.(response.speech.text);
        await playAgentSpeech(response.speech, {
          onDone: finishAfterReply,
        });
        finishAfterReply();
      } else {
        // Modo silencioso: exibe confirmação textual breve e executa a ação sem áudio
        if (!allowVoiceReplyRef.current && response.assistant_message?.trim()) {
          setTranscriptWasCorrected(false);
          setStatusText(response.assistant_message.trim());
        }
        if (outcome.afterSpeechAction) {
          setTimeout(finishAfterReply, 320);
        } else {
          finishAfterReply();
        }
      }
    } catch (err) {
      if (!mountedRef.current || token !== interactionTokenRef.current) {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Não consegui entender agora. Tente novamente.';
      setPhaseSafe('error');
      setTranscriptWasCorrected(false);
      setStatusText(message);
      scheduleStatusClear(5500);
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
        setStatusText('Permita o microfone para falar com a ClarIA.');
        scheduleStatusClear(6000);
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
      consecutiveSpeechTicksRef.current = 0;
      silenceTicksRef.current = 0;
      resumeVoiceTicksRef.current = 0;
      ambientSamplesRef.current = [];
      noiseFloorDbRef.current = null;
      speechPeakDbRef.current = -32;
      smoothedDbRef.current = -55;
      receivedMeteringRef.current = false;

      recorder.record({ forDuration: MAX_RECORDING_SECONDS });
      setPhaseSafe('listening');
      setTranscriptWasCorrected(false);
      setAutoDetectActive(Platform.OS !== 'web');
      setStatusText(
        Platform.OS === 'web'
          ? 'Pode falar — toque para enviar.'
          : 'Pode falar...'
      );

      // VAD adaptativo (80 ms): piso de ruído dinâmico + queda relativa ao pico da voz do usuário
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

        if (!receivedMeteringRef.current) {
          if (elapsed > 1500) {
            setAutoDetectActive(false);
          }
          return;
        }

        const currentDb = db as number;
        smoothedDbRef.current = 0.62 * currentDb + 0.38 * smoothedDbRef.current;
        const smoothedDb = smoothedDbRef.current;

        // 1. Calibração rápida do piso de ruído ambiente (primeiros 280 ms)
        if (elapsed < AMBIENT_CALIBRATION_MS) {
          if (currentDb > -155) {
            ambientSamplesRef.current.push(currentDb);
          }
          return;
        }

        if (noiseFloorDbRef.current === null) {
          const samples = ambientSamplesRef.current;
          if (samples.length > 0) {
            const sorted = [...samples].sort((a, b) => a - b);
            const p30 = sorted[Math.floor(sorted.length * 0.3)];
            noiseFloorDbRef.current = Math.max(-62, Math.min(-26, p30));
          } else {
            noiseFloorDbRef.current = -48;
          }
        }

        const noiseFloor = noiseFloorDbRef.current;
        const onsetThreshold = Math.max(-38, Math.min(-16, noiseFloor + 9.5));

        // 2. Aguardando início da voz -> adapta ruído ambiente e entra em repouso após 5s de silêncio
        if (phaseRef.current === 'listening') {
          if (currentDb < noiseFloor + 5 && currentDb > -155) {
            noiseFloorDbRef.current = Math.max(
              -62,
              Math.min(-26, noiseFloor * 0.9 + currentDb * 0.1)
            );
          }

          if (currentDb >= onsetThreshold) {
            consecutiveSpeechTicksRef.current += 1;
            if (consecutiveSpeechTicksRef.current >= ONSET_CONSECUTIVE_TICKS) {
              speechStartedAtRef.current = now;
              speechPeakDbRef.current = Math.max(currentDb, onsetThreshold + 4);
              silenceTicksRef.current = 0;
              resumeVoiceTicksRef.current = 0;
              setPhaseSafe('speech');
              setStatusText(null);
            }
          } else {
            consecutiveSpeechTicksRef.current = 0;
            if (elapsed >= NO_SPEECH_SLEEP_MS) {
              void sleepForBatteryRef.current();
            }
          }
          return;
        }

        // 3. Fala detectada -> usa critério duplo (piso + queda de 13 dB em relação ao pico da voz)
        speechPeakDbRef.current = Math.max(
          onsetThreshold + 3,
          Math.max(speechPeakDbRef.current - 0.18, currentDb)
        );
        const floorMargin = noiseFloor + 6.5;
        const peakDropThreshold = speechPeakDbRef.current - 13.0;
        const silenceThreshold = Math.max(
          -39,
          Math.min(-18, Math.max(floorMargin, peakDropThreshold))
        );

        const isQuietNow =
          smoothedDb < silenceThreshold && currentDb < silenceThreshold + 2.5;

        if (!isQuietNow) {
          // Exige voz real (ou 2 ticks acima do limiar) para cancelar contagem de fim de fala
          if (currentDb >= onsetThreshold || resumeVoiceTicksRef.current >= 1) {
            silenceTicksRef.current = 0;
            resumeVoiceTicksRef.current = 0;
            if (phaseRef.current === 'ending') {
              setPhaseSafe('speech');
            }
          } else {
            resumeVoiceTicksRef.current += 1;
          }
          return;
        }

        resumeVoiceTicksRef.current = 0;
        silenceTicksRef.current += 1;
        const spokenMs = now - speechStartedAtRef.current;

        if (
          silenceTicksRef.current >= END_OF_SPEECH_TICKS &&
          spokenMs >= MIN_SPEECH_MS
        ) {
          void stopAndSendRef.current();
        } else if (
          silenceTicksRef.current >= ENDING_VISUAL_TICKS &&
          spokenMs >= MIN_SPEECH_MS &&
          phaseRef.current === 'speech'
        ) {
          setPhaseSafe('ending');
        }
      }, VAD_POLL_INTERVAL_MS);

      maxDurationTimerRef.current = setTimeout(() => {
        if (!mountedRef.current || token !== interactionTokenRef.current) return;
        if (
          phaseRef.current === 'speech' ||
          phaseRef.current === 'ending' ||
          !receivedMeteringRef.current
        ) {
          void stopAndSendRef.current();
        } else if (phaseRef.current === 'listening') {
          void sleepForBatteryRef.current();
        }
      }, MAX_RECORDING_SECONDS * 1000);
    } catch {
      await setNativeAudioSessionMode('playback');
      if (!mountedRef.current) return;
      setPhaseSafe('error');
      setStatusText('Não consegui abrir o microfone agora.');
      scheduleStatusClear(4500);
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
    if (phaseRef.current === 'speech' || phaseRef.current === 'ending') {
      await stopAndSend();
    } else if (phaseRef.current === 'listening') {
      if (!receivedMeteringRef.current) {
        await stopAndSend();
      } else {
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
    transcriptWasCorrected,
    statusText,
    toggleListening,
    startListening,
    scheduleAutoListen,
    stopAndSend,
    cancelListening,
  };
}
