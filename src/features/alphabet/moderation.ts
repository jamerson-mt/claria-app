import type { AlphabetValidateResponse } from '@/features/agent/types';
import {
  ALPHABET_WORDS,
  buildSpellingItems,
  formatDisplayWord,
  getPhoneticLetter,
  normalizeBaseLetter,
  normalizeWordKey,
} from './data';

const SAFE_WORDS = new Set<string>([
  ...Object.values(ALPHABET_WORDS)
    .flat()
    .map((w) => normalizeWordKey(w)),
  'computador', 'deputado', 'deputada', 'disputa', 'reputacao',
  'cultura', 'curso', 'cuidado', 'curioso', 'educacao', 'escola',
  'sexta', 'escuta', 'cuia', 'custo', 'culpa', 'acucar', 'fruta',
  'circuito', 'coco', 'vaca', 'galinha', 'amizade', 'familia',
  'trabalho', 'saude', 'musica', 'coracao', 'alegria', 'brasil',
]);

const BLOCKED_EXACT = new Set<string>([
  'porra', 'pora', 'caralho', 'krl', 'krlh', 'crl', 'crlh',
  'merda', 'bosta', 'puta', 'putas', 'puto', 'putos', 'putaria',
  'putinha', 'putinho', 'fdp', 'pqp', 'vsf', 'vtnc', 'tnc',
  'cu', 'cuzao', 'cuzinho', 'cuzona', 'foda', 'fodas', 'fodase',
  'foder', 'fuder', 'fodido', 'fudido', 'fodida', 'fudida',
  'fodendo', 'fudendo', 'cacete', 'cacetada', 'buceta', 'boceta',
  'xoxota', 'xereca', 'xota', 'ppk', 'piroca', 'pica', 'rola',
  'pinto', 'penis', 'vagina', 'clitoris', 'testiculo', 'saco',
  'punheta', 'siririca', 'boquete', 'mamada', 'orgasmo', 'gozar',
  'gozo', 'trepar', 'transar', 'suruba', 'orgia', 'porno',
  'pornografia', 'hentai', 'nudes', 'nude', 'putedo', 'prostituta',
  'prostituto', 'prostituicao', 'cafetao', 'corno', 'corna',
  'arrombado', 'arrombada', 'desgraca', 'desgracado', 'desgracada',
  'otario', 'otaria', 'babaca', 'imbecil', 'idiota', 'retardado',
  'retardada', 'vagabundo', 'vagabunda', 'piranha', 'vadia',
  'biscate', 'paspalho', 'escroto', 'escrota', 'nojento',
  'viado', 'viadinho', 'bicha', 'sapatona', 'traveco', 'boiola',
  'baitola', 'crioulo', 'fuck', 'fucking', 'shit', 'bitch', 'asshole',
  'dick', 'pussy', 'whore', 'slut', 'cunt', 'bastard', 'nigger', 'nigga', 'faggot',
  'cocaina', 'crack', 'maconha', 'heroina', 'ecstasy', 'mdma',
  'lsd', 'metanfetamina', 'anfetamina', 'haxixe', 'skunk', 'k9', 'k2',
  'lolo', 'lancaperfume', 'cheirinho', 'beck', 'baseado', 'droga',
  'drogas', 'trafico', 'traficante', 'biqueira', 'cracolandia',
  'overdose', 'entorpecente', 'cannabis', 'marijuana', 'meth', 'weed',
  'cocaine', 'heroin',
  'estupro', 'estuprador', 'estuprar', 'pedofilia', 'pedofilo',
  'abuso', 'suicidio', 'suicidar', 'matar', 'matanca', 'assassino',
  'assassinato', 'homicidio', 'latrocinio', 'chacina', 'massacre',
  'terrorismo', 'terrorista', 'bomba', 'explosivo', 'metralhadora',
  'fuzil', 'pistola', 'revolver', 'espingarda', 'sequestro',
  'sequestrar', 'tortura', 'torturar', 'esquartejamento',
  'nazismo', 'nazista', 'hitler', 'facismo', 'fascista', 'racismo',
  'racista', 'xenofobia', 'homofobia', 'escravizar', 'genocidio',
  'faccao', 'milicia', 'assalto', 'assaltar', 'roubo', 'ladrao',
  'arma', 'armas', 'tiro', 'tiroteio', 'bala', 'sangue',
  'automutilacao', 'enforcar',
]);

const BLOCKED_PREFIXES = [
  'caralh', 'bucet', 'bocet', 'xoxot', 'xerec', 'piroc', 'punhet',
  'boquet', 'arrombad', 'desgrac', 'prostitu', 'pornogr', 'estupr',
  'pedofil', 'suicid', 'assassin', 'homicid', 'terroris', 'nazist',
  'nazism', 'cocain', 'maconh', 'heroin', 'metanfet', 'trafican',
  'chacin', 'massacr', 'sequestr', 'automutil',
];

const BLOCKED_PHRASES = [
  'filhodaputa', 'filhadaputa', 'tomarnocu', 'vainocu', 'vaisefoder',
  'vaisefuder', 'fodase', 'paundocu', 'paunocu', 'chupapau',
  'chuparola', 'putaquepariu', 'lancaperfume', 'sematar', 'mematar',
];

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '@': 'a',
  '$': 's',
  '!': 'i',
};

const ALLOWED_FORMAT_RE = /^[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[ -][A-Za-zÀ-ÖØ-öø-ÿ]+)?$/;
const URL_OR_HANDLE_RE = /(https?:\/\/|www\.|\.com|\.br|@)/i;

export const BLOCKED_FRIENDLY_MESSAGE =
  'Essa palavra não pode ser usada nesta atividade. Tente outra palavra do dia a dia, como casa, livro ou café.';

export const INVALID_FORMAT_MESSAGE =
  'Digite apenas uma letra ou palavra simples (sem números ou símbolos) para ouvir e soletrar.';

function stripAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function collapseRepeats(token: string, maxRun: number): string {
  let out = '';
  let prev = '';
  let count = 0;
  for (const ch of token) {
    if (ch === prev) {
      count += 1;
    } else {
      prev = ch;
      count = 1;
    }
    if (count <= maxRun) {
      out += ch;
    }
  }
  return out;
}

function isBlockedLocally(raw: string): boolean {
  const base = stripAccents(raw);
  const translated = Array.from(base)
    .map((ch) => LEET_MAP[ch] ?? ch)
    .join('');

  const tokens = translated.split(/[^a-z]+/).filter(Boolean);
  const compact = tokens.join('');
  if (SAFE_WORDS.has(compact)) {
    return false;
  }

  const variants = new Set<string>();
  for (const token of tokens) {
    variants.add(token);
    variants.add(collapseRepeats(token, 2));
    variants.add(collapseRepeats(token, 1));
  }
  if (compact) {
    variants.add(compact);
    variants.add(collapseRepeats(compact, 2));
    variants.add(collapseRepeats(compact, 1));
  }

  for (const variant of variants) {
    if (BLOCKED_EXACT.has(variant)) return true;
    if (BLOCKED_PREFIXES.some((prefix) => variant.startsWith(prefix))) return true;
  }

  const compactSingle = collapseRepeats(compact, 1);
  const compactDouble = collapseRepeats(compact, 2);
  return BLOCKED_PHRASES.some(
    (phrase) =>
      compact.includes(phrase) ||
      compactDouble.includes(phrase) ||
      compactSingle.includes(phrase)
  );
}

/**
 * Pré-validação instantânea no dispositivo (espelha as regras do backend)
 * para garantir proteção mesmo em oscilações de rede.
 */
export function validateAlphabetLocally(rawInput: string): AlphabetValidateResponse {
  const cleaned = rawInput.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return {
      allowed: false,
      kind: 'invalid',
      normalized_text: '',
      display_text: '',
      phonetic_letter: null,
      spelling: [],
      reason_code: 'empty_input',
      message: INVALID_FORMAT_MESSAGE,
    };
  }

  if (cleaned.length > 24) {
    return {
      allowed: false,
      kind: 'invalid',
      normalized_text: '',
      display_text: '',
      phonetic_letter: null,
      spelling: [],
      reason_code: 'too_long',
      message: 'Digite uma letra ou uma palavra curta (até 24 letras).',
    };
  }

  if (isBlockedLocally(cleaned)) {
    return {
      allowed: false,
      kind: 'invalid',
      normalized_text: '',
      display_text: '',
      phonetic_letter: null,
      spelling: [],
      reason_code: 'blocked_content',
      message: BLOCKED_FRIENDLY_MESSAGE,
    };
  }

  if (URL_OR_HANDLE_RE.test(cleaned) || !ALLOWED_FORMAT_RE.test(cleaned)) {
    return {
      allowed: false,
      kind: 'invalid',
      normalized_text: '',
      display_text: '',
      phonetic_letter: null,
      spelling: [],
      reason_code: 'invalid_format',
      message: INVALID_FORMAT_MESSAGE,
    };
  }

  const display = formatDisplayWord(cleaned);
  const spelling = buildSpellingItems(display);

  if (display.length === 1) {
    return {
      allowed: true,
      kind: 'letter',
      normalized_text: normalizeBaseLetter(display),
      display_text: display.toLocaleUpperCase('pt-BR'),
      phonetic_letter: getPhoneticLetter(display),
      spelling,
      reason_code: null,
      message: null,
    };
  }

  return {
    allowed: true,
    kind: 'word',
    normalized_text: normalizeWordKey(display),
    display_text: display,
    phonetic_letter: null,
    spelling,
    reason_code: null,
    message: null,
  };
}
