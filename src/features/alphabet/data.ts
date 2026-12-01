import type { AlphabetSpellingLetter } from '@/features/agent/types';

export const VOWELS = ['A', 'E', 'I', 'O', 'U'] as const;

export const FULL_ALPHABET = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
] as const;

export const ALPHABET_WORDS: Record<string, readonly string[]> = {
  A: ['Abacaxi', 'Água', 'Árvore', 'Avião'],
  B: ['Barco', 'Bola', 'Bolo', 'Bota'],
  C: ['Café', 'Casa', 'Chave', 'Copo'],
  D: ['Dado', 'Dedo', 'Dente', 'Dia'],
  E: ['Estrela', 'Escada', 'Espelho', 'Elefante'],
  F: ['Faca', 'Farol', 'Flor', 'Folha'],
  G: ['Garfo', 'Gato', 'Gelo', 'Gota'],
  H: ['Harpa', 'Hélice', 'Hora', 'Horta'],
  I: ['Ilha', 'Igreja', 'Ímã', 'Ioiô'],
  J: ['Janela', 'Jarra', 'Jardim', 'Jornal'],
  K: ['Kart', 'Ketchup', 'Kiwi', 'Karatê'],
  L: ['Lago', 'Lápis', 'Livro', 'Lua'],
  M: ['Mala', 'Mapa', 'Mesa', 'Muro'],
  N: ['Navio', 'Neve', 'Ninho', 'Nuvem'],
  O: ['Olho', 'Ovo', 'Ônibus', 'Óculos'],
  P: ['Pão', 'Pedra', 'Peixe', 'Porta'],
  Q: ['Quadro', 'Quarto', 'Queijo', 'Quintal'],
  R: ['Rádio', 'Rede', 'Relógio', 'Rio'],
  S: ['Sabão', 'Sala', 'Sino', 'Sol'],
  T: ['Tapete', 'Tela', 'Tigre', 'Trem'],
  U: ['Uva', 'Urso', 'Universo', 'Unha'],
  V: ['Vaso', 'Vela', 'Vento', 'Violão'],
  W: ['Waffle', 'Web', 'Webcam', 'Wi-Fi'],
  X: ['Xadrez', 'Xale', 'Xarope', 'Xícara'],
  Y: ['Yakisoba', 'Yoga', 'Youtube', 'Yeti'],
  Z: ['Zebra', 'Zero', 'Zíper', 'Zona'],
};

/**
 * Mapa fonético PT-BR de 2+ caracteres em minúsculas.
 * Evita que motores TTS leiam "A maiúsculo" ou "A com acento agudo".
 */
export const PHONETIC_LETTERS: Record<string, string> = {
  a: 'á',
  b: 'bê',
  c: 'cê',
  ç: 'cê cedilha',
  d: 'dê',
  e: 'é',
  f: 'éfe',
  g: 'gê',
  h: 'agá',
  i: 'í',
  j: 'jota',
  k: 'cá',
  l: 'éle',
  m: 'ême',
  n: 'êne',
  o: 'ó',
  p: 'pê',
  q: 'quê',
  r: 'érre',
  s: 'ésse',
  t: 'tê',
  u: 'ú',
  v: 'vê',
  w: 'dáblio',
  x: 'xis',
  y: 'ípsilon',
  z: 'zê',
};

export function normalizeBaseLetter(ch: string): string {
  const lower = ch.trim().toLowerCase();
  if (!lower) return '';
  if (lower === 'ç') return 'ç';
  const base = lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return base.charAt(0);
}

export function getPhoneticLetter(ch: string): string {
  const base = normalizeBaseLetter(ch);
  return PHONETIC_LETTERS[base] ?? base;
}

export function normalizeWordKey(word: string): string {
  return word
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function formatDisplayWord(word: string): string {
  const clean = word.trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  if (clean.length === 1) return clean.toLocaleUpperCase('pt-BR');
  return clean.charAt(0).toLocaleUpperCase('pt-BR') + clean.slice(1).toLocaleLowerCase('pt-BR');
}

export function buildSpellingItems(displayWord: string): AlphabetSpellingLetter[] {
  return Array.from(displayWord).map((ch) => {
    const isLetter = /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(ch);
    return {
      char: ch,
      display: isLetter ? ch.toLocaleUpperCase('pt-BR') : ch,
      phonetic: isLetter ? getPhoneticLetter(ch) : '',
      is_letter: isLetter,
    };
  });
}
