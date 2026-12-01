import type { SpeechCue } from '@/features/speech/speechService';
import { storage } from '@/services/storage';

export type StudentScreenKey = 'welcome' | 'calibration' | 'session' | 'alphabet' | 'reading';

export interface SpokenRecord {
  intent: string;
  screen: StudentScreenKey;
  text: string;
  at: number;
}

export interface StudentDialogueMemory {
  studentId: string;
  dateKey: string;
  greetedToday: boolean;
  screenVisits: Record<StudentScreenKey, number>;
  spokenFacts: string[];
  lastScreen: StudentScreenKey | null;
  recentUtterances: SpokenRecord[];
}

export interface ScreenGuidancePlan {
  shouldSpeak: boolean;
  intent: string;
  text: string;
  cues: SpeechCue[];
  newFacts: string[];
}

const DIALOGUE_MEMORY_PREFIX = 'claria_dialogue_memory_v2_';
const MAX_RECENT_UTTERANCES = 12;
const HANDOFF_GRACE_MS = 6500;

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createEmptyDialogueMemory(studentId: string): StudentDialogueMemory {
  return {
    studentId,
    dateKey: getTodayKey(),
    greetedToday: false,
    screenVisits: {
      welcome: 0,
      calibration: 0,
      session: 0,
      alphabet: 0,
      reading: 0,
    },
    spokenFacts: [],
    lastScreen: null,
    recentUtterances: [],
  };
}

export async function loadDialogueMemory(studentId: string): Promise<StudentDialogueMemory> {
  const today = getTodayKey();
  try {
    const raw = await storage.getItem(`${DIALOGUE_MEMORY_PREFIX}${studentId}`);
    if (!raw) return createEmptyDialogueMemory(studentId);
    const parsed = JSON.parse(raw) as Partial<StudentDialogueMemory>;
    if (parsed.dateKey !== today) {
      return createEmptyDialogueMemory(studentId);
    }
    return {
      studentId,
      dateKey: today,
      greetedToday: Boolean(parsed.greetedToday),
      screenVisits: {
        welcome: parsed.screenVisits?.welcome ?? 0,
        calibration: parsed.screenVisits?.calibration ?? 0,
        session: parsed.screenVisits?.session ?? 0,
        alphabet: parsed.screenVisits?.alphabet ?? 0,
        reading: parsed.screenVisits?.reading ?? 0,
      },
      spokenFacts: Array.isArray(parsed.spokenFacts) ? parsed.spokenFacts : [],
      lastScreen: parsed.lastScreen ?? null,
      recentUtterances: Array.isArray(parsed.recentUtterances)
        ? parsed.recentUtterances.slice(-MAX_RECENT_UTTERANCES)
        : [],
    };
  } catch {
    return createEmptyDialogueMemory(studentId);
  }
}

export async function saveDialogueMemory(memory: StudentDialogueMemory): Promise<void> {
  await storage.setItem(`${DIALOGUE_MEMORY_PREFIX}${memory.studentId}`, JSON.stringify(memory));
}

export function recordScreenVisit(
  memory: StudentDialogueMemory,
  screen: StudentScreenKey,
  spoken?: { intent: string; text: string; newFacts?: string[] }
): StudentDialogueMemory {
  const nextFacts = new Set(memory.spokenFacts);
  if (spoken?.newFacts) {
    for (const fact of spoken.newFacts) {
      nextFacts.add(fact);
    }
  }

  const nextUtterances = spoken
    ? [
        ...memory.recentUtterances,
        {
          intent: spoken.intent,
          screen,
          text: spoken.text,
          at: Date.now(),
        },
      ].slice(-MAX_RECENT_UTTERANCES)
    : memory.recentUtterances;

  return {
    ...memory,
    greetedToday: memory.greetedToday || nextFacts.has('greeted_today'),
    screenVisits: {
      ...memory.screenVisits,
      [screen]: (memory.screenVisits[screen] ?? 0) + 1,
    },
    spokenFacts: Array.from(nextFacts),
    lastScreen: screen,
    recentUtterances: nextUtterances,
  };
}

export interface PlanGuidanceInput {
  memory: StudentDialogueMemory;
  screen: StudentScreenKey;
  studentName: string;
  isCalibrated: boolean;
  isVoiceCompanionActive: boolean;
}

/**
 * Decide o que a ClarIA deve falar ao entrar numa tela com base:
 * - No conteúdo real da tela atual
 * - No histórico do que já foi falado hoje para este estudante
 * - De qual tela o estudante acabou de vir
 * Nunca repete saudações iniciais ("Olá, Seu José") quando o aluno já foi acolhido hoje.
 */
export function planScreenGuidance(input: PlanGuidanceInput): ScreenGuidancePlan {
  const { memory, screen, studentName, isCalibrated, isVoiceCompanionActive } = input;
  const facts = new Set(memory.spokenFacts);
  const now = Date.now();
  const lastUtterance = memory.recentUtterances[memory.recentUtterances.length - 1] ?? null;

  const silent: ScreenGuidancePlan = {
    shouldSpeak: false,
    intent: 'silent',
    text: '',
    cues: [],
    newFacts: [],
  };

  // Quando a opção "Ouvir a ClarIA" estiver desativada, não fala automaticamente em nenhuma tela
  if (!isVoiceCompanionActive) {
    return silent;
  }

  // Se acabamos de fazer handoff falado para esta mesma tela (< 6.5s), não interrompe a fala em andamento
  if (
    lastUtterance &&
    lastUtterance.screen === screen &&
    now - lastUtterance.at < HANDOFF_GRACE_MS
  ) {
    return silent;
  }

  if (screen === 'welcome') {
    // 1º acolhimento do dia: boas-vindas nominal completa com destaque em tempo real
    if (!memory.greetedToday) {
      const ctaPhrase = isCalibrated ? 'continuar estudos' : 'começar';
      const text = `Olá, ${studentName}! Tudo pronto para começarmos. Toque em ${ctaPhrase} quando quiser.`;

      return {
        shouldSpeak: true,
        intent: 'initial_welcome',
        text,
        cues: [
          { match: `Olá, ${studentName}`, targetId: 'heading' },
          { match: 'Tudo pronto para começarmos', targetId: 'subtitle' },
          { match: ctaPhrase, targetId: 'cta' },
        ],
        newFacts: ['greeted_today', 'intro_welcome'],
      };
    }

    // Retorno ao início (sem nunca repetir "Olá, Seu José"): alterna frases curtas e contextuais
    const returnVariant = (memory.screenVisits.welcome ?? 0) % 3;
    if (returnVariant === 1) {
      const text = isCalibrated
        ? `Você retornou ao início, ${studentName}. Vamos voltar aos estudos?`
        : `Você retornou ao início, ${studentName}. Toque em começar quando quiser continuar.`;
      return {
        shouldSpeak: true,
        intent: 'return_welcome_1',
        text,
        cues: [
          { match: 'Você retornou ao início', targetId: 'heading' },
          { match: isCalibrated ? 'voltar aos estudos' : 'começar', targetId: 'cta' },
        ],
        newFacts: ['return_welcome'],
      };
    }

    if (returnVariant === 2) {
      const ctaPhrase = isCalibrated ? 'continuar estudos' : 'começar';
      const text = `Estamos na tela inicial. Toque em ${ctaPhrase} ou fale comigo pelo microfone.`;
      return {
        shouldSpeak: true,
        intent: 'return_welcome_2',
        text,
        cues: [{ match: ctaPhrase, targetId: 'cta' }],
        newFacts: ['return_welcome'],
      };
    }

    const text = isCalibrated
      ? `Tudo pronto para voltar aos estudos, ${studentName}. Toque em continuar estudos.`
      : `Tudo pronto, ${studentName}. Toque em começar quando quiser.`;
    return {
      shouldSpeak: true,
      intent: 'return_welcome_3',
      text,
      cues: [
        { match: isCalibrated ? 'continuar estudos' : 'começar', targetId: 'cta' },
      ],
      newFacts: ['return_welcome'],
    };
  }

  if (screen === 'calibration') {
    if (!isVoiceCompanionActive) {
      return silent;
    }

    if (!facts.has('explained_calibration')) {
      return {
        shouldSpeak: true,
        intent: 'explain_calibration',
        text: 'Nesta tela, você escolhe como prefere estudar: ouvir, ler maior ou falar, e também o tema escuro ou claro. Depois, toque em aplicar e continuar.',
        cues: [
          { match: 'ouvir', targetId: 'ouvir' },
          { match: 'ler maior', targetId: 'ler-maior' },
          { match: 'falar', targetId: 'falar' },
          { match: 'tema escuro ou claro', targetId: 'theme' },
          { match: 'aplicar e continuar', targetId: 'finish' },
        ],
        newFacts: ['explained_calibration'],
      };
    }

    const calVariant = (memory.screenVisits.calibration ?? 0) % 2;
    if (calVariant === 1) {
      return {
        shouldSpeak: true,
        intent: 'return_calibration_1',
        text: 'Aqui nos ajustes você pode mudar voz, texto maior ou tema. Depois, toque em aplicar e continuar.',
        cues: [
          { match: 'voz', targetId: 'ouvir' },
          { match: 'texto maior', targetId: 'ler-maior' },
          { match: 'tema', targetId: 'theme' },
          { match: 'aplicar e continuar', targetId: 'finish' },
        ],
        newFacts: ['return_calibration'],
      };
    }

    return {
      shouldSpeak: true,
      intent: 'return_calibration_2',
      text: 'Ajustes abertos. Escolha o que quiser mudar ou diga pelo microfone, e toque em aplicar e continuar.',
      cues: [{ match: 'aplicar e continuar', targetId: 'finish' }],
      newFacts: ['return_calibration'],
    };
  }

  if (screen === 'session') {
    if (!isVoiceCompanionActive) {
      return silent;
    }

    if (!facts.has('explained_session_modules')) {
      return {
        shouldSpeak: true,
        intent: 'explain_session',
        text: `Sessão pronta, ${studentName}. Escolha Alfabeto e Palavras ou Leitura e Compreensão para começar.`,
        cues: [
          { match: `Sessão pronta, ${studentName}`, targetId: 'heading' },
          { match: 'Alfabeto e Palavras', targetId: 'experiencia' },
          { match: 'Leitura e Compreensão', targetId: 'leitura' },
        ],
        newFacts: ['explained_session_modules'],
      };
    }

    const sessionVariant = (memory.screenVisits.session ?? 0) % 2;
    if (sessionVariant === 1) {
      return {
        shouldSpeak: true,
        intent: 'return_session_1',
        text: `De volta aos estudos, ${studentName}. Escolha Alfabeto e Palavras ou Leitura e Compreensão, ou toque em ajustes.`,
        cues: [
          { match: 'Alfabeto e Palavras', targetId: 'experiencia' },
          { match: 'Leitura e Compreensão', targetId: 'leitura' },
          { match: 'ajustes', targetId: 'adjust' },
        ],
        newFacts: ['return_session'],
      };
    }

    return {
      shouldSpeak: true,
      intent: 'return_session_2',
      text: `Seus estudos estão prontos, ${studentName}. Qual atividade vamos abrir agora?`,
      cues: [
        { match: `Seus estudos estão prontos, ${studentName}`, targetId: 'heading' },
        { match: 'Qual atividade', targetId: 'experiencia' },
      ],
      newFacts: ['return_session'],
    };
  }

  if (screen === 'alphabet') {
    if (!isVoiceCompanionActive) {
      return silent;
    }

    if (!facts.has('explained_alphabet')) {
      return {
        shouldSpeak: true,
        intent: 'explain_alphabet',
        text: `Aqui no alfabeto, ${studentName}, escolha uma letra para ouvir e ver imagens, ou digite uma palavra para eu soletrar com você.`,
        cues: [
          { match: 'escolha uma letra', targetId: 'vowels' },
          { match: 'digite uma palavra', targetId: 'custom-input' },
        ],
        newFacts: ['explained_alphabet'],
      };
    }

    return silent;
  }

  if (screen === 'reading') {
    if (!isVoiceCompanionActive) {
      return silent;
    }

    if (!facts.has('explained_reading')) {
      return {
        shouldSpeak: true,
        intent: 'explain_reading',
        text: `Aqui em Leitura e Compreensão, ${studentName}, você pode tocar em ouvir texto, simplificar ou dividir em blocos, e responder no seu ritmo.`,
        cues: [
          { match: 'ouvir texto', targetId: 'read-text' },
          { match: 'simplificar', targetId: 'toggle-simplified' },
          { match: 'dividir em blocos', targetId: 'toggle-chunks' },
        ],
        newFacts: ['explained_reading'],
      };
    }

    return silent;
  }

  return silent;
}

/**
 * Serializa a memória de diálogo para ser enviada ao backend (`/calibrate`, `/interact`),
 * permitindo que o Agente ClarIA também evite repetir falas já ditas ao aluno.
 */
export function serializeDialogueMemoryForAgent(
  memory: StudentDialogueMemory | null
): Record<string, unknown> {
  if (!memory) return {};
  return {
    date_key: memory.dateKey,
    greeted_today: memory.greetedToday,
    last_screen: memory.lastScreen,
    spoken_facts: memory.spokenFacts,
    recent_intents: memory.recentUtterances.slice(-5).map((u) => u.intent),
  };
}
