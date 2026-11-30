import { apiRequest } from '@/services/apiClient';
import type {
  CalibrationRequest,
  CalibrationResponse,
  SpeechPayload,
  StudentProfileResponse,
} from './types';

export interface PrepareSpeechRequest {
  text: string;
  student_id?: string;
  speech_rate?: number;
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
};
