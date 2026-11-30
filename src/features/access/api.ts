import { apiRequest } from '@/services/apiClient';
import type {
  AdminClassroomDetail,
  AdminOverviewResponse,
  ClassroomSummary,
  CreateClassroomRequest,
  CreateTeacherRequest,
  EnrollStudentRequest,
  LiveClassSessionResponse,
  LoginRequest,
  LoginResponse,
  PublicClassroomSummary,
  StudentResponse,
  TabletStatusResponse,
  UserSummary,
} from './types';

export const accessApi = {
  // Autenticação
  login(payload: LoginRequest): Promise<LoginResponse> {
    return apiRequest<LoginResponse>('/api/v1/access/auth/login', {
      method: 'POST',
      body: payload,
    });
  },

  getMe(token: string): Promise<UserSummary> {
    return apiRequest<UserSummary>('/api/v1/access/auth/me', { token, timeoutMs: 5_000 });
  },

  logout(token: string): Promise<void> {
    return apiRequest<void>('/api/v1/access/auth/logout', {
      method: 'POST',
      token,
    });
  },

  // Tablet do Aluno (público / zero-atrito)
  listPublicClassrooms(): Promise<PublicClassroomSummary[]> {
    return apiRequest<PublicClassroomSummary[]>('/api/v1/access/public/classrooms');
  },

  registerTablet(deviceId: string, classroomId: string): Promise<TabletStatusResponse> {
    return apiRequest<TabletStatusResponse>('/api/v1/access/tablets/register', {
      method: 'POST',
      body: { device_id: deviceId, classroom_id: classroomId },
    });
  },

  getTabletStatus(pairingId: string): Promise<TabletStatusResponse> {
    return apiRequest<TabletStatusResponse>(`/api/v1/access/tablets/${pairingId}/status`);
  },

  getTabletStatusByDevice(deviceId: string, classroomId?: string): Promise<TabletStatusResponse> {
    const query = classroomId ? `?classroom_id=${encodeURIComponent(classroomId)}` : '';
    return apiRequest<TabletStatusResponse>(
      `/api/v1/access/tablets/device/${encodeURIComponent(deviceId)}/status${query}`,
      { timeoutMs: 4_500 }
    );
  },

  releaseTablet(pairingId: string): Promise<void> {
    return apiRequest<void>(`/api/v1/access/tablets/${pairingId}/release`, {
      method: 'POST',
    });
  },

  syncStudentCalibration(
    studentId: string,
    preferences: string[],
    calibrated = true
  ): Promise<StudentResponse> {
    return apiRequest<StudentResponse>(`/api/v1/access/students/${studentId}/calibration`, {
      method: 'POST',
      body: { preferences, calibrated },
    });
  },

  // Professor (Minhas Turmas, Chamada ao Vivo e Dificuldades)
  listTeacherClassrooms(token: string): Promise<ClassroomSummary[]> {
    return apiRequest<ClassroomSummary[]>('/api/v1/access/teacher/classrooms', { token });
  },

  getLiveClassroom(classroomId: string, token: string): Promise<LiveClassSessionResponse> {
    return apiRequest<LiveClassSessionResponse>(`/api/v1/access/classrooms/${classroomId}/live`, {
      token,
    });
  },

  pairTablet(
    classroomId: string,
    pairingId: string,
    studentId: string,
    token: string
  ): Promise<LiveClassSessionResponse> {
    return apiRequest<LiveClassSessionResponse>(`/api/v1/access/classrooms/${classroomId}/pair`, {
      method: 'POST',
      body: { pairing_id: pairingId, student_id: studentId },
      token,
    });
  },

  unpairStudent(
    classroomId: string,
    studentId: string,
    token: string
  ): Promise<LiveClassSessionResponse> {
    return apiRequest<LiveClassSessionResponse>(
      `/api/v1/access/classrooms/${classroomId}/unpair`,
      {
        method: 'POST',
        body: { student_id: studentId },
        token,
      }
    );
  },

  updateStudentDifficulties(
    classroomId: string,
    studentId: string,
    difficulties: string[],
    token: string
  ): Promise<StudentResponse> {
    return apiRequest<StudentResponse>(
      `/api/v1/access/classrooms/${classroomId}/students/${studentId}/difficulties`,
      {
        method: 'PATCH',
        body: { difficulties },
        token,
      }
    );
  },

  // Gestor Escolar (Admin MVP)
  getAdminOverview(token: string): Promise<AdminOverviewResponse> {
    return apiRequest<AdminOverviewResponse>('/api/v1/access/admin/overview', { token });
  },

  createTeacher(payload: CreateTeacherRequest, token: string): Promise<UserSummary> {
    return apiRequest<UserSummary>('/api/v1/access/admin/teachers', {
      method: 'POST',
      body: payload,
      token,
    });
  },

  createClassroom(
    payload: CreateClassroomRequest,
    token: string
  ): Promise<AdminClassroomDetail> {
    return apiRequest<AdminClassroomDetail>('/api/v1/access/admin/classrooms', {
      method: 'POST',
      body: payload,
      token,
    });
  },

  updateClassroomTeachers(
    classroomId: string,
    teacherIds: string[],
    token: string
  ): Promise<ClassroomSummary> {
    return apiRequest<ClassroomSummary>(`/api/v1/access/admin/classrooms/${classroomId}/teachers`, {
      method: 'PATCH',
      body: { teacher_ids: teacherIds },
      token,
    });
  },

  enrollStudent(
    classroomId: string,
    payload: EnrollStudentRequest,
    token: string
  ): Promise<StudentResponse> {
    return apiRequest<StudentResponse>(`/api/v1/access/admin/classrooms/${classroomId}/students`, {
      method: 'POST',
      body: payload,
      token,
    });
  },

  removeStudent(studentId: string, token: string): Promise<void> {
    return apiRequest<void>(`/api/v1/access/admin/students/${studentId}`, {
      method: 'DELETE',
      token,
    });
  },
};
