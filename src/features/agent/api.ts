import { Platform } from 'react-native';
import { ApiError, apiRequest } from '@/services/apiClient';
import { getApiBaseUrl, getTunnelHeaders } from '@/services/config';
import type {
  AgentInteractionResponse,
  AgentInteractRequest,
  AlphabetValidateResponse,
  CalibrationRequest,
  CalibrationResponse,
  SpeechPayload,
  StudentProfileResponse,
  VoiceInteractPayload,
} from './types';

export interface PrepareSpeechRequest {
  text: string;
  student_id?: string;
  speech_rate?: number;
}

export interface VoiceUploadInput {
  audioUri: string;
  filename?: string;
  mimeType?: string;
  payload: VoiceInteractPayload;
}

function normalizeNativeFileUri(rawUri: string): string {
  const trimmed = rawUri.trim();
  if (!trimmed) return trimmed;
  if (/^(file|content|ph|assets-library):\/\//i.test(trimmed)) {
    return trimmed;
  }
  return trimmed.startsWith('/') ? `file://${trimmed}` : `file:///${trimmed}`;
}

function uploadMultipartNative<T>(
  url: string,
  formData: FormData,
  timeoutMs: number,
  baseUrl: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader('Accept', 'application/json');
    for (const [key, value] of Object.entries(getTunnelHeaders(url))) {
      xhr.setRequestHeader(key, value);
    }

    xhr.onload = () => {
      const rawText = xhr.responseText ?? '';
      let parsed: unknown = rawText;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        // Resposta não-JSON
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(parsed as T);
        return;
      }

      const detail =
        typeof parsed === 'object' && parsed !== null && 'detail' in parsed
          ? String((parsed as { detail: unknown }).detail)
          : `Não foi possível processar sua fala (HTTP ${xhr.status}).`;
      reject(new ApiError(detail, xhr.status, false));
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          `Não consegui enviar o áudio para ${baseUrl}. Confira se o servidor está ativo na mesma rede.`,
          0,
          true
        )
      );
    };

    xhr.ontimeout = () => {
      reject(
        new ApiError(
          'A transcrição demorou mais que o esperado. Tente falar uma frase um pouco mais curta.',
          408,
          false
        )
      );
    };

    xhr.send(formData);
  });
}

export const agentApi = {
  calibrate(payload: CalibrationRequest): Promise<CalibrationResponse> {
    return apiRequest<CalibrationResponse>('/api/v1/agent/calibrate', {
      method: 'POST',
      body: payload,
    });
  },

  getProfile(studentId: string): Promise<StudentProfileResponse> {
    return apiRequest<StudentProfileResponse>(`/api/v1/agent/profile/${studentId}`);
  },

  prepareSpeech(payload: PrepareSpeechRequest): Promise<SpeechPayload> {
    return apiRequest<SpeechPayload>('/api/v1/agent/speak/prepare', {
      method: 'POST',
      body: payload,
      timeoutMs: 12_000,
    });
  },

  validateAlphabetWord(text: string, studentId?: string): Promise<AlphabetValidateResponse> {
    return apiRequest<AlphabetValidateResponse>('/api/v1/agent/alphabet/validate', {
      method: 'POST',
      body: { text, student_id: studentId },
      timeoutMs: 8_000,
    });
  },

  sendTelemetry(
    studentId: string,
    events: {
      event_type:
        | 'QUESTION_ANSWERED'
        | 'AUDIO_REPLAY'
        | 'SIMPLIFY_REQUESTED'
        | 'HELP_REQUESTED';
      is_correct?: boolean;
      attempts?: number;
      screen?: string;
    }[]
  ): Promise<unknown> {
    return apiRequest<unknown>('/api/v1/agent/telemetry', {
      method: 'POST',
      body: { student_id: studentId, events, include_audio: false },
      timeoutMs: 6_000,
    });
  },

  interactText(payload: AgentInteractRequest): Promise<AgentInteractionResponse> {
    return apiRequest<AgentInteractionResponse>('/api/v1/agent/interact', {
      method: 'POST',
      body: payload,
      timeoutMs: 20_000,
    });
  },

  /**
   * Envia o áudio gravado nativamente (Android/iOS .m4a via XMLHttpRequest ou Web .webm via fetch)
   * para transcrição Whisper no backend e retorno unificado com ações + áudio Layla.
   */
  async interactVoice({
    audioUri,
    filename,
    mimeType,
    payload,
  }: VoiceUploadInput): Promise<AgentInteractionResponse> {
    const baseUrl = getApiBaseUrl();
    const url = `${baseUrl}/api/v1/agent/interact/voice`;

    const formData = new FormData();
    const resolvedName = filename ?? (Platform.OS === 'web' ? 'voz.webm' : 'voz.m4a');
    const resolvedMime = mimeType ?? (Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4');

    if (Platform.OS !== 'web') {
      const normalizedUri = normalizeNativeFileUri(audioUri);
      formData.append('audio', {
        uri: normalizedUri,
        name: resolvedName,
        type: resolvedMime,
      } as unknown as Blob);
      formData.append('payload', JSON.stringify(payload));
      return uploadMultipartNative<AgentInteractionResponse>(url, formData, 40_000, baseUrl);
    }

    const audioRes = await fetch(audioUri);
    const audioBlob = await audioRes.blob();
    formData.append('audio', audioBlob, resolvedName);
    formData.append('payload', JSON.stringify(payload));

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 40_000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          ...getTunnelHeaders(url),
        },
        body: formData,
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') ?? '';
      const isJson = contentType.includes('application/json');
      const data = isJson ? await response.json() : await response.text();

      if (!response.ok) {
        const detail =
          typeof data === 'object' && data !== null && 'detail' in data
            ? String((data as { detail: unknown }).detail)
            : 'Não foi possível processar sua fala agora.';
        throw new ApiError(detail, response.status, false);
      }

      return data as AgentInteractionResponse;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        `Sem conexão com o servidor ClarIA (${baseUrl}) ao enviar áudio.`,
        0,
        true
      );
    } finally {
      clearTimeout(timeoutId);
    }
  },
};
