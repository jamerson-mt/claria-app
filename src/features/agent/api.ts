import { apiRequest } from '@/services/apiClient';
import type { CalibrationRequest, CalibrationResponse, StudentProfileResponse } from './types';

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
};
