/**
 * Contratos TypeScript do módulo Agent / MAPE-K (espelho de app/modules/agent/schemas.py).
 */

export type LiteracyLevel = 'iniciante' | 'intermediario' | 'avancado';
export type InteractionMode = 'tradicional' | 'hibrido' | 'voz_primeiro';
export type TextComplexity = 'padrao' | 'simples' | 'muito_simples';

export interface UIAdaptations {
  interaction_mode: InteractionMode;
  scaffolding_level: number;
  font_scale: number;
  high_contrast: boolean;
  simplified_layout: boolean;
  auto_read_aloud: boolean;
  auto_listen_after_speech: boolean;
  speech_rate: number;
  text_complexity: TextComplexity;
  show_voice_button: boolean;
  highlight_element_id: string | null;
}

export interface SpeechPayload {
  should_speak: boolean;
  text: string;
  rate: number;
  voice_id: string | null;
  audio_mime_type: string | null;
  audio_url: string | null;
  audio_base64: string | null;
  speak_endpoint: string;
}

export interface CalibrationRequest {
  student_id: string;
  literacy_level?: LiteracyLevel;
  preferred_modality?: InteractionMode;
  font_scale?: number;
  high_contrast?: boolean;
  speech_rate?: number;
  auto_read_aloud?: boolean;
  learning_goal?: string;
  include_audio?: boolean;
  inline_audio_base64?: boolean;
  metadata?: Record<string, unknown>;
}

export interface CalibrationResponse {
  student_id: string;
  calibration_completed: boolean;
  welcome_message: string;
  ui_adaptations: UIAdaptations;
  speech: SpeechPayload;
}

export interface StudentProfileResponse {
  student_id: string;
  literacy_level: LiteracyLevel;
  preferred_modality: InteractionMode;
  calibration_completed: boolean;
  learning_goal: string | null;
  ui_adaptations: UIAdaptations;
  updated_at: string;
}
