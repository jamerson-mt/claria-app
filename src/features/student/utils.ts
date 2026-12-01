/**
 * Utilitários de linguagem simples e acessibilidade do fluxo do estudante (Tablet).
 */

export type CalibrationOptionKey = 'ouvir' | 'ler-maior' | 'falar';

export interface CalibrationOptionMeta {
  key: CalibrationOptionKey;
  title: string;
  description: string;
  voiceFeedback: string;
  pillLabel: string;
}

export const CALIBRATION_OPTIONS: readonly CalibrationOptionMeta[] = [
  {
    key: 'ouvir',
    title: 'Ouvir',
    description: 'Leitura em voz calma',
    voiceFeedback: 'Opção ouvir selecionada. A ClarIA lerá as etapas em voz calma.',
    pillLabel: 'Leitura em voz calma',
  },
  {
    key: 'ler-maior',
    title: 'Ler Maior',
    description: 'Texto ampliado',
    voiceFeedback: 'Opção ler maior selecionada. O tamanho das letras foi ampliado.',
    pillLabel: 'Texto ampliado',
  },
  {
    key: 'falar',
    title: 'Falar',
    description: 'Responder por voz',
    voiceFeedback: 'Opção falar selecionada. Você poderá responder usando a sua voz.',
    pillLabel: 'Respostas por voz',
  },
] as const;

export const CALIBRATION_LABELS: Record<string, string> = {
  ouvir: 'Leitura em voz calma',
  'ler-maior': 'Texto ampliado',
  falar: 'Respostas por voz',
};

export function numberToPortugueseWords(codeStr: string): string {
  const n = Number.parseInt(codeStr, 10);
  if (Number.isNaN(n) || n < 0 || n > 99) {
    return String(codeStr);
  }

  const units = [
    'zero',
    'um',
    'dois',
    'três',
    'quatro',
    'cinco',
    'seis',
    'sete',
    'oito',
    'nove',
    'dez',
    'onze',
    'doze',
    'treze',
    'catorze',
    'quinze',
    'dezesseis',
    'dezessete',
    'dezoito',
    'dezenove',
  ];

  const tens = [
    '',
    '',
    'vinte',
    'trinta',
    'quarenta',
    'cinquenta',
    'sessenta',
    'setenta',
    'oitenta',
    'noventa',
  ];

  if (n < 20) {
    return units[n];
  }
  const d = Math.floor(n / 10);
  const u = n % 10;
  return u === 0 ? tens[d] : `${tens[d]} e ${units[u]}`;
}

export function getPairingPhrase(codeStr: string): string {
  const numberWords = numberToPortugueseWords(codeStr);
  return `Olá! Quando o professor chamar, diga que o seu número é ${numberWords}.`;
}

export type StudentAudienceProfile = 'fundamental' | 'eja';

/**
 * Resolve o perfil pedagógico (Ensino Fundamental vs. EJA) a partir da faixa etária cadastrada.
 * Permite que o mesmo aplicativo adapte linguagem, textos e tom da IA automaticamente.
 */
export function resolveStudentAudience(ageGroup?: string | null): StudentAudienceProfile {
  const normalized = (ageGroup ?? '').trim();
  if (
    normalized === '6–10' ||
    normalized === '6-10' ||
    normalized === '11–14' ||
    normalized === '11-14'
  ) {
    return 'fundamental';
  }
  return 'eja';
}

export function formatShiftLabel(shift: string): string {
  switch (shift) {
    case 'manha':
      return 'Manhã';
    case 'tarde':
      return 'Tarde';
    case 'noite':
      return 'Noite';
    default:
      return shift;
  }
}
