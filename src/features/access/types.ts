/**
 * Contratos TypeScript do módulo Access (espelho 1:1 de app/modules/access/schemas.py).
 */

export type UserRole = 'admin' | 'teacher';
export type ClassroomShift = 'manha' | 'tarde' | 'noite';
export type AgeGroup = '6–10' | '11–14' | '15–29' | '30–59' | '60+';
export type TabletStatus = 'waiting' | 'paired' | 'released';

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  school_name: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  expected_role?: UserRole;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_at: string;
  user: UserSummary;
}

export interface StudentResponse {
  id: string;
  classroom_id: string;
  preferred_name: string;
  full_name: string | null;
  age_group: string;
  difficulties: string[];
  preferences: string[];
  calibrated: boolean;
  paired_code: string | null;
  pairing_id: string | null;
}

export interface PublicClassroomSummary {
  id: string;
  name: string;
  shift: ClassroomShift | string;
  code: string;
  school_name: string;
}

export interface ClassroomSummary extends PublicClassroomSummary {
  total_students: number;
  present_count: number;
  waiting_tablets_count: number;
  teachers: UserSummary[];
}

export interface WaitingTabletResponse {
  pairing_id: string;
  device_id: string;
  classroom_id: string;
  code: string;
  created_at: string;
  last_seen_at: string;
}

export interface TabletStatusResponse {
  pairing_id: string;
  device_id: string;
  classroom_id: string;
  classroom_name: string;
  code: string;
  status: TabletStatus;
  student: StudentResponse | null;
  updated_at: string;
}

export interface LiveClassSessionResponse {
  classroom: ClassroomSummary;
  waiting_tablets: WaitingTabletResponse[];
  students: StudentResponse[];
  present_count: number;
  total_students: number;
}

export interface AdminClassroomDetail extends ClassroomSummary {
  students: StudentResponse[];
}

export interface AdminOverviewResponse {
  school_name: string;
  total_classrooms: number;
  total_teachers: number;
  total_students: number;
  teachers: UserSummary[];
  classrooms: AdminClassroomDetail[];
}

export interface CreateTeacherRequest {
  name: string;
  email: string;
  password: string;
}

export interface CreateClassroomRequest {
  name: string;
  shift: ClassroomShift;
  code: string;
  teacher_ids: string[];
}

export interface EnrollStudentRequest {
  preferred_name: string;
  full_name?: string | null;
  age_group: AgeGroup;
  difficulties: string[];
}
