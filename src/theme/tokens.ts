/**
 * ClarIA Design System — Tokens Visuais Oficiais
 * Estética Minimalista Editorial • Acessibilidade Nativa WCAG 2.2 AAA (>= 7:1)
 * Zero vermelho punitivo: validação e atenção sempre em âmbar acolhedor.
 */

export const colors = {
  // Superfícies
  bgStage: '#03070F',
  bgCanvas: '#050B14',
  bgBar: '#07101E',
  bgSurface: '#0F172A',
  bgSurfaceElevated: '#142038',
  bgSurfaceSubtle: '#0A1222',

  // Bordas sutis
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderMedium: 'rgba(255, 255, 255, 0.14)',
  borderStrong: 'rgba(255, 255, 255, 0.24)',

  // Tipografia (>= 7:1 WCAG AAA)
  textPrimary: '#FFFFFF',
  textSecondary: '#94A3B8',
  textSecondaryCard: '#A6B6CB',

  // Acento Primário (Ciano)
  accentCyan: '#22D3EE',
  accentCyanHover: '#38DDF5',
  accentCyanSoft: 'rgba(34, 211, 238, 0.12)',
  accentCyanBorder: 'rgba(34, 211, 238, 0.48)',
  accentInk: '#050B14',

  // Semântico: Aguardando / Atenção Gentil / 1º Acesso (Âmbar)
  statusAmber: '#F59E0B',
  statusAmberText: '#FBBF24',
  statusAmberSoft: 'rgba(245, 158, 11, 0.12)',
  statusAmberBorder: 'rgba(245, 158, 11, 0.36)',

  // Semântico: Conectado / Presente / Calibrado (Esmeralda)
  statusEmerald: '#10B981',
  statusEmeraldText: '#34D399',
  statusEmeraldSoft: 'rgba(16, 185, 129, 0.12)',
  statusEmeraldBorder: 'rgba(16, 185, 129, 0.36)',

  // Backdrop de modais e bottom sheets
  backdrop: 'rgba(3, 7, 15, 0.78)',
} as const;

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
  'Não alfabetizado',
  'Prefere áudio',
  'Ritmo pausado',
] as const;

export const AGE_GROUPS = ['15–29', '30–59', '60+'] as const;

export const CLASSROOM_SHIFTS = [
  { value: 'manha', label: 'Manhã' },
  { value: 'tarde', label: 'Tarde' },
  { value: 'noite', label: 'Noite' },
] as const;
