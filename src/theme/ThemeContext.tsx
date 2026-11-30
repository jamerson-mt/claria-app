import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { storage } from '@/services/storage';
import {
  darkColors,
  fonts,
  lightColors,
  type ColorPalette,
  type ColorSchemeMode,
} from './tokens';

const THEME_STORAGE_KEY = 'claria_color_scheme_v1';

export interface AdaptiveDisplaySettings {
  fontScale: number;
  highContrast: boolean;
  useHyperlegible: boolean;
}

interface ThemeContextValue {
  colorScheme: ColorSchemeMode;
  colors: ColorPalette;
  setColorScheme: (mode: ColorSchemeMode) => void;
  toggleColorScheme: () => void;
  adaptive: AdaptiveDisplaySettings;
  setAdaptive: (patch: Partial<AdaptiveDisplaySettings>) => void;
  resetAdaptive: () => void;
  scaleFont: (baseSize: number) => number;
  bodyFont: (weight?: 'regular' | 'medium' | 'semibold' | 'bold') => string;
  displayFont: (weight?: 'semibold' | 'bold' | 'extrabold') => string;
  surfaceBorder: string;
}

const DEFAULT_ADAPTIVE: AdaptiveDisplaySettings = {
  fontScale: 1,
  highContrast: false,
  useHyperlegible: false,
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [colorScheme, setColorSchemeState] = useState<ColorSchemeMode>('dark');
  const [adaptive, setAdaptiveState] = useState<AdaptiveDisplaySettings>(DEFAULT_ADAPTIVE);

  useEffect(() => {
    let active = true;
    void storage.getItem(THEME_STORAGE_KEY).then((saved) => {
      if (!active) return;
      if (saved === 'light' || saved === 'dark') {
        setColorSchemeState(saved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setColorScheme = useCallback((mode: ColorSchemeMode) => {
    setColorSchemeState(mode);
    void storage.setItem(THEME_STORAGE_KEY, mode);
  }, []);

  const toggleColorScheme = useCallback(() => {
    setColorSchemeState((prev) => {
      const next: ColorSchemeMode = prev === 'dark' ? 'light' : 'dark';
      void storage.setItem(THEME_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const setAdaptive = useCallback((patch: Partial<AdaptiveDisplaySettings>) => {
    setAdaptiveState((prev) => ({
      ...prev,
      ...patch,
      fontScale:
        patch.fontScale !== undefined
          ? Math.min(1.4, Math.max(1, patch.fontScale))
          : prev.fontScale,
    }));
  }, []);

  const resetAdaptive = useCallback(() => {
    setAdaptiveState(DEFAULT_ADAPTIVE);
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const palette = colorScheme === 'light' ? lightColors : darkColors;

    const scaleFont = (baseSize: number) => Math.round(baseSize * adaptive.fontScale);

    const bodyFont = (weight: 'regular' | 'medium' | 'semibold' | 'bold' = 'regular') => {
      if (adaptive.useHyperlegible) {
        return weight === 'semibold' || weight === 'bold'
          ? fonts.hyperBold
          : fonts.hyperRegular;
      }
      switch (weight) {
        case 'medium':
          return fonts.sansMedium;
        case 'semibold':
          return fonts.sansSemiBold;
        case 'bold':
          return fonts.sansBold;
        default:
          return fonts.sansRegular;
      }
    };

    const displayFont = (weight: 'semibold' | 'bold' | 'extrabold' = 'bold') => {
      if (adaptive.useHyperlegible) {
        return fonts.hyperBold;
      }
      switch (weight) {
        case 'semibold':
          return fonts.displaySemiBold;
        case 'extrabold':
          return fonts.displayExtraBold;
        default:
          return fonts.displayBold;
      }
    };

    return {
      colorScheme,
      colors: palette,
      setColorScheme,
      toggleColorScheme,
      adaptive,
      setAdaptive,
      resetAdaptive,
      scaleFont,
      bodyFont,
      displayFont,
      surfaceBorder: adaptive.highContrast ? palette.borderStrong : palette.borderSubtle,
    };
  }, [adaptive, colorScheme, resetAdaptive, setAdaptive, setColorScheme, toggleColorScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useClarIATheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useClarIATheme deve ser utilizado dentro de ThemeProvider.');
  }
  return ctx;
}
