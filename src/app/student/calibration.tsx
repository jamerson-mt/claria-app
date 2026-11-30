import { router } from 'expo-router';
import { ArrowLeft, Check, Mic, Type, Volume2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { accessApi } from '@/features/access/api';
import { agentApi } from '@/features/agent/api';
import type { InteractionMode, LiteracyLevel } from '@/features/agent/types';
import { playAgentSpeech, speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import {
  CALIBRATION_OPTIONS,
  type CalibrationOptionKey,
} from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import {
  radii,
  spacing,
  touchTargets,
  type ColorPalette,
  type ColorSchemeMode,
} from '@/theme/tokens';

export default function StudentCalibrationScreen() {
  const { colors, displayFont, bodyFont, scaleFont, setAdaptive } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    tabletStatus,
    isVoiceCompanionActive,
    applyStudentUpdate,
    hasNarratedScreen,
    markScreenNarrated,
  } = useStudentSession();
  const student = tabletStatus?.student ?? null;
  const studentId = student?.id ?? null;

  const [selected, setSelected] = useState<Set<CalibrationOptionKey>>(() => {
    const initial = new Set<CalibrationOptionKey>();
    if (student?.preferences) {
      for (const pref of student.preferences) {
        if (pref === 'ouvir' || pref === 'ler-maior' || pref === 'falar') {
          initial.add(pref);
        }
      }
    }
    return initial;
  });
  const [speakingOption, setSpeakingOption] = useState<CalibrationOptionKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const handoffSpeechToSessionRef = useRef(false);
  const hasStudent = Boolean(student);

  useEffect(() => {
    if (!hasStudent) {
      void stopSpeaking();
      router.replace('/student');
    }
  }, [hasStudent]);

  useEffect(() => {
    if (!studentId || !isVoiceCompanionActive) return;
    if (hasNarratedScreen('calibration')) return;

    markScreenNarrated('calibration');
    void speakPtBr(
      'Nesta tela, você escolhe como fica mais confortável estudar: ouvir, ler maior ou falar, e também pode escolher entre tema escuro ou claro. Depois, toque em aplicar e continuar.',
      { studentId }
    );
  }, [hasNarratedScreen, isVoiceCompanionActive, markScreenNarrated, studentId]);

  useEffect(() => {
    return () => {
      if (!handoffSpeechToSessionRef.current) {
        void stopSpeaking();
      }
    };
  }, []);

  if (!student) {
    return null;
  }

  const toggleOption = (optionKey: CalibrationOptionKey, voiceFeedback: string) => {
    const next = new Set(selected);
    const willSelect = !next.has(optionKey);
    if (willSelect) {
      next.add(optionKey);
    } else {
      next.delete(optionKey);
    }
    setSelected(next);

    setAdaptive({
      fontScale: next.has('ler-maior') ? 1.22 : 1,
      useHyperlegible: next.has('ler-maior'),
      highContrast: next.has('ler-maior'),
    });

    if (willSelect) {
      void speakPtBr(voiceFeedback, {
        studentId: student.id,
        onLoading: () => setSpeakingOption(optionKey),
        onStart: () => setSpeakingOption(optionKey),
        onDone: () => setSpeakingOption((curr) => (curr === optionKey ? null : curr)),
      });
    } else if (speakingOption === optionKey) {
      void stopSpeaking();
      setSpeakingOption(null);
    }
  };

  const handleThemeChange = (mode: ColorSchemeMode) => {
    if (isVoiceCompanionActive || selected.has('ouvir')) {
      void speakPtBr(mode === 'light' ? 'Tema claro ativado.' : 'Tema escuro ativado.', {
        studentId: student.id,
      });
    }
  };

  const handleFinish = async () => {
    setSubmitting(true);
    setSpeakingOption(null);
    await stopSpeaking();

    const chosen = Array.from(selected);
    const finalPrefs = chosen.length > 0 ? chosen : ['ler-maior'];

    const isNonLiterate = student.difficulties.some((d) =>
      d.toLowerCase().includes('não alfabetiz')
    );
    const hasLowVision =
      finalPrefs.includes('ler-maior') ||
      student.difficulties.some((d) => d.toLowerCase().includes('baixa visão'));

    const literacyLevel: LiteracyLevel = isNonLiterate ? 'iniciante' : 'intermediario';
    const preferredModality: InteractionMode = finalPrefs.includes('falar')
      ? 'voz_primeiro'
      : finalPrefs.includes('ouvir')
        ? 'hibrido'
        : 'tradicional';

    try {
      const updatedStudent = await accessApi.syncStudentCalibration(student.id, finalPrefs, true);

      let agentResponse = null;
      try {
        agentResponse = await agentApi.calibrate({
          student_id: student.id,
          literacy_level: literacyLevel,
          preferred_modality: preferredModality,
          font_scale: hasLowVision ? 1.3 : 1.1,
          high_contrast: hasLowVision,
          auto_read_aloud: finalPrefs.includes('ouvir') || finalPrefs.includes('falar'),
          include_audio: true,
          inline_audio_base64: false,
          metadata: {
            preferred_name: student.preferred_name,
            difficulties: student.difficulties,
            calibration_preferences: finalPrefs,
          },
        });
      } catch {
        // Módulo operacional escolar segue normalmente mesmo se IA estiver indisponível
      }

      applyStudentUpdate(updatedStudent, agentResponse?.ui_adaptations ?? null);

      markScreenNarrated('session');
      handoffSpeechToSessionRef.current = true;
      if (agentResponse?.speech?.should_speak) {
        void playAgentSpeech(agentResponse.speech);
      } else if (finalPrefs.includes('ouvir') || finalPrefs.includes('falar')) {
        void speakPtBr(
          `Preferências aplicadas, ${student.preferred_name}. Escolha Experiência ClarIA ou Leitura e Compreensão para começar.`,
          { studentId: student.id }
        );
      }

      router.replace('/student/session');
    } catch {
      applyStudentUpdate({ ...student, calibrated: true, preferences: finalPrefs }, null);
      router.replace('/student/session');
    } finally {
      setSubmitting(false);
    }
  };

  const renderIcon = (key: CalibrationOptionKey, highlighted: boolean) => {
    const color = highlighted ? colors.accentCyan : colors.textPrimary;
    switch (key) {
      case 'ouvir':
        return <Volume2 size={30} color={color} />;
      case 'ler-maior':
        return <Type size={30} color={color} />;
      case 'falar':
        return <Mic size={30} color={color} />;
    }
  };

  return (
    <ScreenContainer scroll maxWidth={720}>
      <View style={styles.layout}>
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              void stopSpeaking();
              router.back();
            }}
            accessibilityRole="button"
            accessibilityLabel="Voltar para a tela anterior"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <ArrowLeft size={18} color={colors.textSecondaryCard} />
            <Text style={[styles.backText, { fontFamily: bodyFont('semibold') }]}>Voltar</Text>
          </Pressable>

          <BrandWordmark size="sm" />
        </View>

        <View style={styles.intro}>
          <Text
            style={[
              styles.title,
              {
                fontFamily: displayFont('bold'),
                fontSize: scaleFont(30),
                lineHeight: scaleFont(38),
              },
            ]}
          >
            Como fica mais confortável para você?
          </Text>
          <Text
            style={[
              styles.subtitle,
              { fontFamily: bodyFont('regular'), fontSize: scaleFont(16) },
            ]}
          >
            Toque em uma ou mais opções. Você pode alterar quando quiser.
          </Text>
        </View>

        <View style={styles.grid}>
          {CALIBRATION_OPTIONS.map((opt) => {
            const isSelected = selected.has(opt.key);
            const isCardSpeaking = speakingOption === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => toggleOption(opt.key, opt.voiceFeedback)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`${opt.title}: ${opt.description}`}
                style={({ pressed }) => [
                  styles.optionCard,
                  isSelected && styles.optionCardSelected,
                  isCardSpeaking && styles.optionCardSpeaking,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.checkCircle, isSelected && styles.checkCircleSelected]}>
                  {isSelected ? <Check size={14} color={colors.accentInk} /> : null}
                </View>

                <View
                  style={[
                    styles.iconWrap,
                    isSelected && styles.iconWrapSelected,
                    isCardSpeaking && styles.iconWrapSpeaking,
                  ]}
                >
                  {renderIcon(opt.key, isSelected || isCardSpeaking)}
                </View>

                <Text
                  style={[
                    styles.optionTitle,
                    { fontFamily: displayFont('bold'), fontSize: scaleFont(20) },
                  ]}
                >
                  {opt.title}
                </Text>
                <Text
                  style={[
                    styles.optionDesc,
                    { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                  ]}
                >
                  {opt.description}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Seção de Tema dentro de Ajustes */}
        <View style={styles.themeBox}>
          <Text
            style={[
              styles.themeLabel,
              { fontFamily: bodyFont('semibold'), fontSize: scaleFont(15) },
            ]}
          >
            Aparência da tela
          </Text>
          <ThemeToggle size="student" onChange={handleThemeChange} />
        </View>

        <View style={styles.footer}>
          <Button
            label="Aplicar e continuar"
            onPress={() => void handleFinish()}
            loading={submitting}
            variant="primary"
            size="studentPrimary"
            style={styles.finishBtn}
          />
        </View>
      </View>
    </ScreenContainer>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    layout: {
      flex: 1,
      gap: spacing.xl,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      minHeight: touchTargets.student,
    },
    backBtn: {
      minHeight: touchTargets.student,
      paddingHorizontal: spacing.sm,
      borderRadius: radii.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    backText: {
      color: c.textSecondaryCard,
      fontSize: 15,
    },
    intro: {
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    title: {
      color: c.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.5,
    },
    subtitle: {
      color: c.textSecondaryCard,
      textAlign: 'center',
      maxWidth: 480,
      lineHeight: 24,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.md,
    },
    optionCard: {
      flexGrow: 1,
      flexBasis: 190,
      minHeight: 196,
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.borderSubtle,
      padding: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      position: 'relative',
    },
    optionCardSelected: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
    },
    optionCardSpeaking: {
      borderWidth: 2,
      borderColor: c.textPrimary,
      backgroundColor: c.accentCyanSoft,
    },
    checkCircle: {
      position: 'absolute',
      top: spacing.md,
      right: spacing.md,
      width: 24,
      height: 24,
      borderRadius: radii.pill,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkCircleSelected: {
      backgroundColor: c.accentCyan,
      borderColor: c.accentCyan,
    },
    iconWrap: {
      width: 60,
      height: 60,
      borderRadius: radii.lg,
      backgroundColor: c.bgSurfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xxs,
    },
    iconWrapSelected: {
      backgroundColor: c.accentCyanSoft,
    },
    iconWrapSpeaking: {
      backgroundColor: c.accentCyanSoft,
    },
    optionTitle: {
      color: c.textPrimary,
      textAlign: 'center',
    },
    optionDesc: {
      color: c.textSecondaryCard,
      textAlign: 'center',
    },
    themeBox: {
      width: '100%',
      maxWidth: 420,
      alignSelf: 'center',
      gap: spacing.xs + 2,
    },
    themeLabel: {
      color: c.textSecondaryCard,
      textAlign: 'center',
    },
    footer: {
      alignItems: 'center',
      paddingTop: spacing.xs,
    },
    finishBtn: {
      width: '100%',
      maxWidth: 360,
      borderRadius: radii.lg,
    },
    pressed: {
      opacity: 0.86,
      transform: [{ scale: 0.99 }],
    },
  });
