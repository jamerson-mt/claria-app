import { router } from 'expo-router';
import { ArrowLeft, BookOpen, LogOut, Sparkles, Volume2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import { CALIBRATION_LABELS } from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

const POLL_INTERVAL_MS = 4000;

type ModuleKey = 'experiencia' | 'leitura';

export default function StudentSessionScreen() {
  const { colors, displayFont, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    tabletStatus,
    isVoiceCompanionActive,
    refreshStatus,
    hasNarratedScreen,
    markScreenNarrated,
    unlinkSelf,
  } = useStudentSession();

  const [activeModule, setActiveModule] = useState<ModuleKey | null>(null);
  const [unlinkSheetOpen, setUnlinkSheetOpen] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  const student = tabletStatus?.student ?? null;
  const studentId = student?.id ?? null;
  const studentName = student?.preferred_name ?? null;

  useEffect(() => {
    if (!tabletStatus || tabletStatus.status !== 'paired' || !studentId) {
      void stopSpeaking();
      router.replace('/student');
    }
  }, [studentId, tabletStatus]);

  useEffect(() => {
    if (!studentId || !studentName || !isVoiceCompanionActive) return;
    if (hasNarratedScreen('session')) return;

    markScreenNarrated('session');
    void speakPtBr(
      `Sessão pronta, ${studentName}. Escolha Experiência ClarIA ou Leitura e Compreensão para começar.`,
      { studentId }
    );
  }, [hasNarratedScreen, isVoiceCompanionActive, markScreenNarrated, studentId, studentName]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      void refreshStatus();
    }, POLL_INTERVAL_MS);
    return () => {
      clearInterval(intervalId);
    };
  }, [refreshStatus]);

  useEffect(() => {
    return () => {
      void stopSpeaking();
    };
  }, []);

  if (!student || !tabletStatus) {
    return null;
  }

  const activeLabels =
    student.preferences.length > 0
      ? student.preferences.map((key) => CALIBRATION_LABELS[key] ?? key)
      : ['Texto ampliado', 'Toque facilitado'];

  const handleModulePress = (key: ModuleKey, title: string) => {
    const message = `${title} já está com seu perfil adaptado pronto para a próxima etapa da ClarIA, ${student.preferred_name}.`;
    setActiveModule(key);
    void speakPtBr(message, {
      studentId: student.id,
      onStart: () => setActiveModule(key),
      onDone: () => setActiveModule((curr) => (curr === key ? null : curr)),
    });
  };

  const handleConfirmUnlink = async () => {
    setUnlinking(true);
    try {
      await unlinkSelf();
      setUnlinkSheetOpen(false);
      router.replace('/student');
    } finally {
      setUnlinking(false);
    }
  };

  return (
    <ScreenContainer scroll maxWidth={720}>
      <View style={styles.layout}>
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              void stopSpeaking();
              router.replace('/student/welcome');
            }}
            accessibilityRole="button"
            accessibilityLabel="Voltar para a tela inicial do aluno"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <ArrowLeft size={18} color={colors.textSecondaryCard} />
            <Text style={[styles.backText, { fontFamily: bodyFont('semibold') }]}>Voltar</Text>
          </Pressable>

          <BrandWordmark size="sm" />

          <Pressable
            onPress={() => {
              void stopSpeaking();
              router.push('/student/calibration');
            }}
            accessibilityRole="button"
            accessibilityLabel="Ajustar preferências de acessibilidade e tema"
            style={({ pressed }) => [styles.adjustBtn, pressed && styles.pressed]}
          >
            <Text style={[styles.adjustText, { fontFamily: bodyFont('semibold') }]}>Ajustes</Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <Text
            style={[
              styles.heading,
              {
                fontFamily: displayFont('bold'),
                fontSize: scaleFont(34),
                lineHeight: scaleFont(42),
              },
            ]}
          >
            Sessão pronta, {student.preferred_name}.
          </Text>

          <View style={styles.pillsRow}>
            {activeLabels.map((label) => (
              <Badge key={label} label={label} tone="cyan" />
            ))}
          </View>
        </View>

        <View style={styles.modulesGrid}>
          <Pressable
            onPress={() => handleModulePress('experiencia', 'Experiência ClarIA')}
            accessibilityRole="button"
            accessibilityState={{ selected: activeModule === 'experiencia' }}
            accessibilityLabel="Experiência ClarIA: letras, palavras e apoio por voz"
            style={({ pressed }) => [
              styles.moduleCard,
              styles.moduleCardPrimary,
              activeModule === 'experiencia' && styles.moduleCardSpeaking,
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.moduleIcon, styles.moduleIconPrimary]}>
              <Sparkles size={24} color={colors.accentInk} />
            </View>
            <View style={styles.moduleCopy}>
              <Text
                style={[
                  styles.moduleTitle,
                  { fontFamily: displayFont('bold'), fontSize: scaleFont(20) },
                ]}
              >
                Experiência ClarIA
              </Text>
              <Text
                style={[
                  styles.moduleDesc,
                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                ]}
              >
                Letras, palavras cotidianas e soletração guiada por voz.
              </Text>
            </View>
            <View
              style={[
                styles.speakIndicator,
                activeModule === 'experiencia' && styles.speakIndicatorActive,
              ]}
            >
              <Volume2
                size={18}
                color={
                  activeModule === 'experiencia' ? colors.accentInk : colors.textSecondaryCard
                }
              />
            </View>
          </Pressable>

          <Pressable
            onPress={() => handleModulePress('leitura', 'Leitura e Compreensão')}
            accessibilityRole="button"
            accessibilityState={{ selected: activeModule === 'leitura' }}
            accessibilityLabel="Leitura e Compreensão: textos do cotidiano com áudio guiado"
            style={({ pressed }) => [
              styles.moduleCard,
              activeModule === 'leitura' && styles.moduleCardSpeaking,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.moduleIcon}>
              <BookOpen size={24} color={colors.accentCyan} />
            </View>
            <View style={styles.moduleCopy}>
              <Text
                style={[
                  styles.moduleTitle,
                  { fontFamily: displayFont('bold'), fontSize: scaleFont(20) },
                ]}
              >
                Leitura e Compreensão
              </Text>
              <Text
                style={[
                  styles.moduleDesc,
                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                ]}
              >
                Textos do cotidiano com leitura sincronizada e modo foco.
              </Text>
            </View>
            <View
              style={[
                styles.speakIndicator,
                activeModule === 'leitura' && styles.speakIndicatorActive,
              ]}
            >
              <Volume2
                size={18}
                color={activeModule === 'leitura' ? colors.accentInk : colors.textSecondaryCard}
              />
            </View>
          </Pressable>
        </View>

        <View style={styles.footer}>
          <Pressable
            onPress={() => setUnlinkSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Sair da conta e encerrar este número"
            style={({ pressed }) => [styles.unlinkLink, pressed && styles.pressed]}
          >
            <LogOut size={16} color={colors.textSecondary} />
            <Text
              style={[
                styles.unlinkText,
                { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
              ]}
            >
              Sair da conta
            </Text>
          </Pressable>
        </View>
      </View>

      <BottomSheet
        visible={unlinkSheetOpen}
        title="Sair da sua conta?"
        subtitle="O número atual será encerrado e este tablet ficará livre para o próximo acesso."
        onClose={() => setUnlinkSheetOpen(false)}
      >
        <Button
          label="Sim, desvincular conta"
          variant="amber"
          size="student"
          loading={unlinking}
          onPress={() => void handleConfirmUnlink()}
          fullWidth
        />
        <Button
          label="Continuar na aula"
          variant="surface"
          size="student"
          onPress={() => setUnlinkSheetOpen(false)}
          fullWidth
        />
      </BottomSheet>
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
      minHeight: touchTargets.student,
    },
    backBtn: {
      minHeight: touchTargets.student,
      paddingHorizontal: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    backText: {
      color: c.textSecondaryCard,
      fontSize: 15,
    },
    adjustBtn: {
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    adjustText: {
      color: c.textPrimary,
      fontSize: 14,
    },
    hero: {
      alignItems: 'center',
      gap: spacing.md,
      paddingTop: spacing.xs,
    },
    heading: {
      color: c.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.6,
    },
    pillsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    modulesGrid: {
      gap: spacing.md,
    },
    moduleCard: {
      minHeight: 108,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radii.xl,
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
    },
    moduleCardPrimary: {
      borderColor: c.accentCyanBorder,
    },
    moduleCardSpeaking: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
      borderWidth: 2,
    },
    moduleIcon: {
      width: 56,
      height: 56,
      borderRadius: radii.lg,
      backgroundColor: c.accentCyanSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    moduleIconPrimary: {
      backgroundColor: c.accentCyan,
    },
    moduleCopy: {
      flex: 1,
      gap: 4,
    },
    moduleTitle: {
      color: c.textPrimary,
    },
    moduleDesc: {
      color: c.textSecondaryCard,
      lineHeight: 20,
    },
    speakIndicator: {
      width: 40,
      height: 40,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    speakIndicatorActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    footer: {
      alignItems: 'center',
      paddingTop: spacing.md,
    },
    unlinkLink: {
      minHeight: touchTargets.teacher,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    unlinkText: {
      color: c.textSecondary,
    },
    pressed: {
      opacity: 0.85,
    },
  });
