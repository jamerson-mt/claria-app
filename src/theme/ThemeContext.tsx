import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { colors, fonts } from './tokens';

export interface AdaptiveDisplaySettings {
  fontScale: number;
  highContrast: boolean;
  useHyperlegible: boolean;
}

interface ThemeContextValue {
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
  const [adaptive, setAdaptiveState] = useState<AdaptiveDisplaySettings>(DEFAULT_ADAPTIVE);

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
      adaptive,
      setAdaptive,
      resetAdaptive,
      scaleFont,
      bodyFont,
      displayFont,
      surfaceBorder: adaptive.highContrast ? colors.borderStrong : colors.borderSubtle,
    };
  }, [adaptive, resetAdaptive, setAdaptive]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useClarIATheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useClarIATheme deve ser utilizado dentro de ThemeProvider.');
  }
  return ctx;
}
