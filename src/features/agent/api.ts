import { Platform } from 'react-native';
import { ApiError, apiRequest } from '@/services/apiClient';
import { getApiBaseUrl } from '@/services/config';
import type {
  AgentInteractionResponse,
  AgentInteractRequest,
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

  interactText(payload: AgentInteractRequest): Promise<AgentInteractionResponse> {
    return apiRequest<AgentInteractionResponse>('/api/v1/agent/interact', {
      method: 'POST',
      body: payload,
      timeoutMs: 20_000,
    });
  },

  /**
   * Envia o áudio gravado nativamente (Android/iOS .m4a ou Web .webm) via multipart/form-data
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

    if (Platform.OS === 'web') {
      const audioRes = await fetch(audioUri);
      const audioBlob = await audioRes.blob();
      formData.append('audio', audioBlob, resolvedName);
    } else {
      formData.append('audio', {
        uri: audioUri,
        name: resolvedName,
        type: resolvedMime,
      } as unknown as Blob);
    }

    formData.append('payload', JSON.stringify(payload));

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 35_000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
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
