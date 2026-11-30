import { router } from 'expo-router';
import { ArrowLeft, BookOpen, Check, Sparkles, Volume2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Card } from '@/components/ui/Card';
import { PulseDot } from '@/components/ui/PulseDot';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import { CALIBRATION_LABELS } from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import { colors, radii, spacing, touchTargets } from '@/theme/tokens';

const POLL_INTERVAL_MS = 4000;

export default function StudentSessionScreen() {
  const { displayFont, bodyFont, scaleFont } = useClarIATheme();
  const { tabletStatus, adaptations, refreshStatus } = useStudentSession();
  const [feedback, setFeedback] = useState<string | null>(null);

  const student = tabletStatus?.student ?? null;
  const studentId = student?.id ?? null;

  useEffect(() => {
    if (!tabletStatus || tabletStatus.status !== 'paired' || !studentId) {
      void stopSpeaking();
      router.replace('/student');
    }
  }, [studentId, tabletStatus]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      void refreshStatus();
    }, POLL_INTERVAL_MS);
    return () => {
      clearInterval(intervalId);
    };
  }, [refreshStatus]);

  // Encerra áudio somente quando o estudante sair da tela de sessão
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

  const handleModulePreview = (title: string) => {
    const message = `${title} já está com seu perfil adaptado pronto para a próxima etapa da ClarIA, ${student.preferred_name}.`;
    setFeedback(message);
    void speakPtBr(message, { studentId: student.id });
  };

  return (
    <ScreenContainer scroll maxWidth={720}>
      <View style={styles.layout}>
        {/* Cabeçalho */}
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              void stopSpeaking();
              router.replace('/student/welcome');
            }}
            accessibilityRole="button"
            accessibilityLabel="Voltar para a tela de acolhimento"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <ArrowLeft size={18} color={colors.textSecondaryCard} />
            <Text style={[styles.backText, { fontFamily: bodyFont('semibold') }]}>Acolhimento</Text>
          </Pressable>

          <BrandWordmark size="sm" />

          <Pressable
            onPress={() => {
              void stopSpeaking();
              router.push('/student/calibration');
            }}
            accessibilityRole="button"
            accessibilityLabel="Ajustar preferências de acessibilidade"
            style={({ pressed }) => [styles.adjustBtn, pressed && styles.pressed]}
          >
            <Text style={[styles.adjustText, { fontFamily: bodyFont('semibold') }]}>Ajustar</Text>
          </Pressable>
        </View>

        {/* Resumo do perfil adaptado */}
        <View style={styles.hero}>
          <View style={styles.adaptedPill}>
            <Check size={15} color={colors.statusEmeraldText} />
            <Text
              style={[
                styles.adaptedPillText,
                { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
              ]}
            >
              Perfil adaptado aplicado
            </Text>
          </View>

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

          <Text
            style={[
              styles.summary,
              { fontFamily: bodyFont('regular'), fontSize: scaleFont(16) },
            ]}
          >
            Seu ambiente foi ajustado automaticamente para tornar as atividades mais leves e claras.
          </Text>

          <View style={styles.pillsRow}>
            {activeLabels.map((label) => (
              <Badge key={label} label={label} tone="cyan" />
            ))}
            {adaptations ? (
              <Badge
                label={`Apoio nível ${adaptations.scaffolding_level}`}
                tone="emerald"
              />
            ) : null}
          </View>
        </View>

        {/* Hub inicial dos módulos pedagógicos */}
        <View style={styles.modulesGrid}>
          <Pressable
            onPress={() => handleModulePreview('Experiência ClarIA')}
            accessibilityRole="button"
            accessibilityLabel="Experiência ClarIA: letras, palavras e apoio por voz"
            style={({ pressed }) => [
              styles.moduleCard,
              styles.moduleCardPrimary,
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
          </Pressable>

          <Pressable
            onPress={() => handleModulePreview('Leitura e Compreensão')}
            accessibilityRole="button"
            accessibilityLabel="Leitura e Compreensão: textos do cotidiano com áudio guiado"
            style={({ pressed }) => [styles.moduleCard, pressed && styles.pressed]}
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
          </Pressable>
        </View>

        {feedback ? (
          <Card tone="cyan" style={styles.feedbackCard}>
            <View style={styles.feedbackRow}>
              <Volume2 size={20} color={colors.accentCyan} />
              <Text
                style={[
                  styles.feedbackText,
                  { fontFamily: bodyFont('medium'), fontSize: scaleFont(15) },
                ]}
              >
                {feedback}
              </Text>
            </View>
          </Card>
        ) : null}

        {/* Status de conexão à aula */}
        <View style={styles.footer}>
          <View style={styles.connectedPill}>
            <PulseDot tone="emerald" size={8} />
            <Text
              style={[
                styles.connectedText,
                { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
              ]}
            >
              Conectado à aula • {tabletStatus.classroom_name}
            </Text>
          </View>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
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
    color: colors.textSecondaryCard,
    fontSize: 15,
  },
  adjustBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderMedium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustText: {
    color: colors.textPrimary,
    fontSize: 14,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.md,
  },
  adaptedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.statusEmeraldSoft,
    borderWidth: 1,
    borderColor: colors.statusEmeraldBorder,
  },
  adaptedPillText: {
    color: colors.statusEmeraldText,
  },
  heading: {
    color: colors.textPrimary,
    textAlign: 'center',
    letterSpacing: -0.6,
  },
  summary: {
    color: colors.textSecondaryCard,
    textAlign: 'center',
    maxWidth: 480,
    lineHeight: 24,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  modulesGrid: {
    gap: spacing.md,
  },
  moduleCard: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.xl,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderMedium,
  },
  moduleCardPrimary: {
    borderColor: colors.accentCyanBorder,
  },
  moduleIcon: {
    width: 56,
    height: 56,
    borderRadius: radii.lg,
    backgroundColor: colors.accentCyanSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleIconPrimary: {
    backgroundColor: colors.accentCyan,
  },
  moduleCopy: {
    flex: 1,
    gap: 4,
  },
  moduleTitle: {
    color: colors.textPrimary,
  },
  moduleDesc: {
    color: colors.textSecondaryCard,
    lineHeight: 20,
  },
  feedbackCard: {
    padding: spacing.md,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  feedbackText: {
    flex: 1,
    color: colors.textPrimary,
    lineHeight: 22,
  },
  footer: {
    alignItems: 'center',
    paddingTop: spacing.sm,
  },
  connectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.statusEmeraldSoft,
    borderWidth: 1,
    borderColor: colors.statusEmeraldBorder,
  },
  connectedText: {
    color: colors.statusEmeraldText,
  },
  pressed: {
    opacity: 0.85,
  },
});
