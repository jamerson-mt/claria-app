/**
 * Contratos TypeScript do módulo Agent / MAPE-K (espelho de app/modules/agent/schemas.py).
 */

export type LiteracyLevel = 'iniciante' | 'intermediario' | 'avancado';
export type InteractionMode = 'tradicional' | 'hibrido' | 'voz_primeiro';
export type TextComplexity = 'padrao' | 'simples' | 'muito_simples';
export type InputModality = 'text' | 'voice' | 'system';

export type FrontendActionType =
  | 'SELECT_OPTION'
  | 'SUBMIT_ANSWER'
  | 'NEXT_QUESTION'
  | 'PREVIOUS_QUESTION'
  | 'REPEAT_AUDIO'
  | 'REQUEST_HINT'
  | 'NAVIGATE'
  | 'SCROLL'
  | 'HIGHLIGHT_ELEMENT'
  | 'TOGGLE_MIC'
  | 'SET_PREFERENCE'
  | 'ACTIVITY_ACTION'
  | 'EXIT_ACTIVITY';

export interface UIOption {
  id: string;
  label: string;
  text?: string;
}

export interface UIContext {
  current_screen: string;
  question_id?: string | null;
  question_prompt?: string | null;
  available_options?: UIOption[];
  available_actions?: FrontendActionType[];
  extra?: Record<string, unknown>;
}

export interface FrontendAction {
  type: FrontendActionType;
  target_id: string | null;
  params: Record<string, unknown>;
  requires_confirmation: boolean;
  confidence: number;
}

export interface PedagogicMetadata {
  prompt_version: string;
  scaffolding_level: number;
  pedagogic_strategy: string;
  detected_symptoms: string[];
  adaptation_reasons: string[];
  llm_provider: string | null;
  stt_provider: string | null;
  tts_provider: string | null;
}

export interface VoiceInteractPayload {
  student_id: string;
  session_id?: string | null;
  ui_context?: UIContext | null;
  subject_context?: string | null;
  language?: string;
  include_audio?: boolean;
  inline_audio_base64?: boolean;
}

export interface AgentInteractRequest {
  student_id: string;
  session_id?: string | null;
  message: string;
  ui_context?: UIContext | null;
  subject_context?: string | null;
  include_audio?: boolean;
  inline_audio_base64?: boolean;
}

export interface AgentInteractionResponse {
  session_id: string;
  interaction_id: string | null;
  input_modality: InputModality;
  transcript: string | null;
  raw_transcript?: string | null;
  corrected_transcript?: string | null;
  transcript_confidence: number | null;
  assistant_message: string;
  ui_adaptations: UIAdaptations;
  frontend_actions: FrontendAction[];
  speech: SpeechPayload;
  pedagogic_metadata: PedagogicMetadata;
}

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

export interface AlphabetSpellingLetter {
  char: string;
  display: string;
  phonetic: string;
  is_letter: boolean;
}

export interface AlphabetValidateResponse {
  allowed: boolean;
  kind: 'letter' | 'word' | 'invalid';
  normalized_text: string;
  display_text: string;
  phonetic_letter: string | null;
  spelling: AlphabetSpellingLetter[];
  reason_code: string | null;
  message: string | null;
}
