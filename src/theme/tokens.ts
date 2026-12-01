/**
 * ClarIA Design System — Tokens Visuais Oficiais (Escuro + Claro)
 * Estética Minimalista Editorial • Acessibilidade Nativa WCAG 2.2 AAA (>= 7:1)
 * Zero vermelho punitivo: validação e atenção sempre em âmbar acolhedor.
 */

export type ColorSchemeMode = 'dark' | 'light';

export interface ColorPalette {
  bgStage: string;
  bgCanvas: string;
  bgBar: string;
  bgSurface: string;
  bgSurfaceElevated: string;
  bgSurfaceSubtle: string;
  borderSubtle: string;
  borderMedium: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textSecondaryCard: string;
  accentCyan: string;
  accentCyanHover: string;
  accentCyanSoft: string;
  accentCyanBorder: string;
  accentInk: string;
  statusAmber: string;
  statusAmberText: string;
  statusAmberSoft: string;
  statusAmberBorder: string;
  statusEmerald: string;
  statusEmeraldText: string;
  statusEmeraldSoft: string;
  statusEmeraldBorder: string;
  backdrop: string;
  neutralTint: string;
}

export const darkColors: ColorPalette = {
  bgStage: '#03070F',
  bgCanvas: '#050B14',
  bgBar: '#07101E',
  bgSurface: '#0F172A',
  bgSurfaceElevated: '#142038',
  bgSurfaceSubtle: '#0A1222',

  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderMedium: 'rgba(255, 255, 255, 0.14)',
  borderStrong: 'rgba(255, 255, 255, 0.24)',

  textPrimary: '#FFFFFF',
  textSecondary: '#94A3B8',
  textSecondaryCard: '#A6B6CB',

  accentCyan: '#22D3EE',
  accentCyanHover: '#38DDF5',
  accentCyanSoft: 'rgba(34, 211, 238, 0.12)',
  accentCyanBorder: 'rgba(34, 211, 238, 0.48)',
  accentInk: '#050B14',

  statusAmber: '#F59E0B',
  statusAmberText: '#FBBF24',
  statusAmberSoft: 'rgba(245, 158, 11, 0.12)',
  statusAmberBorder: 'rgba(245, 158, 11, 0.36)',

  statusEmerald: '#10B981',
  statusEmeraldText: '#34D399',
  statusEmeraldSoft: 'rgba(16, 185, 129, 0.12)',
  statusEmeraldBorder: 'rgba(16, 185, 129, 0.36)',

  backdrop: 'rgba(3, 7, 15, 0.78)',
  neutralTint: 'rgba(255, 255, 255, 0.05)',
};

export const lightColors: ColorPalette = {
  bgStage: '#EFF4F9',
  bgCanvas: '#F8FAFC',
  bgBar: '#FFFFFF',
  bgSurface: '#FFFFFF',
  bgSurfaceElevated: '#EDF2F7',
  bgSurfaceSubtle: '#F1F5F9',

  borderSubtle: 'rgba(15, 23, 42, 0.10)',
  borderMedium: 'rgba(15, 23, 42, 0.18)',
  borderStrong: 'rgba(15, 23, 42, 0.32)',

  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textSecondaryCard: '#334155',

  accentCyan: '#0A5C70',
  accentCyanHover: '#084C5D',
  accentCyanSoft: 'rgba(10, 92, 112, 0.10)',
  accentCyanBorder: 'rgba(10, 92, 112, 0.44)',
  accentInk: '#FFFFFF',

  statusAmber: '#B45309',
  statusAmberText: '#78350F',
  statusAmberSoft: 'rgba(217, 119, 6, 0.12)',
  statusAmberBorder: 'rgba(180, 83, 9, 0.38)',

  statusEmerald: '#047857',
  statusEmeraldText: '#065F46',
  statusEmeraldSoft: 'rgba(5, 150, 105, 0.11)',
  statusEmeraldBorder: 'rgba(4, 120, 87, 0.36)',

  backdrop: 'rgba(15, 23, 42, 0.56)',
  neutralTint: 'rgba(15, 23, 42, 0.05)',
};

/** Alias padrão (tema escuro) para referência estática quando necessário. */
export const colors = darkColors;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 44,
} as const;

export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const touchTargets = {
  teacher: 48,
  student: 56,
  studentPrimary: 64,
} as const;

export const fonts = {
  sansRegular: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  displaySemiBold: 'PlusJakartaSans_600SemiBold',
  displayBold: 'PlusJakartaSans_700Bold',
  displayExtraBold: 'PlusJakartaSans_800ExtraBold',
  hyperRegular: 'AtkinsonHyperlegible_400Regular',
  hyperBold: 'AtkinsonHyperlegible_700Bold',
} as const;

export const DIFFICULTY_SIGNALS = [
  'Baixa visão',
  'Dificuldade motora',
  'Dificuldade auditiva',
  'TDAH',
  'TEA (Autismo)',
  'Dislexia',
  'Não alfabetizado',
  'Prefere áudio',
  'Ritmo pausado',
] as const;

export const AGE_GROUPS = ['6–10', '11–14', '15–29', '30–59', '60+'] as const;

export const CLASSROOM_SHIFTS = [
  { value: 'manha', label: 'Manhã' },
  { value: 'tarde', label: 'Tarde' },
  { value: 'noite', label: 'Noite' },
] as const;
