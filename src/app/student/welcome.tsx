import { router } from 'expo-router';
import { ArrowRight, Check, Volume2 } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import { useClarIATheme } from '@/theme/ThemeContext';
import { colors, radii, spacing, touchTargets } from '@/theme/tokens';

const POLL_INTERVAL_MS = 3500;

export default function StudentWelcomeScreen() {
  const { displayFont, bodyFont, scaleFont } = useClarIATheme();
  const { tabletStatus, refreshStatus } = useStudentSession();
  const [caption, setCaption] = useState<string | null>(null);
  const greetedStudentRef = useRef<string | null>(null);

  const student = tabletStatus?.student ?? null;
  const studentId = student?.id ?? null;
  const studentName = student?.preferred_name ?? null;

  // Se o professor desvincular o aluno, volta automaticamente para a tela de espera com novo número
  useEffect(() => {
    if (!tabletStatus || tabletStatus.status !== 'paired' || !studentId) {
      void stopSpeaking();
      router.replace('/student');
    }
  }, [studentId, tabletStatus]);

  // Saudação nominal dispara uma única vez por aluno (não é interrompida pelo polling)
  useEffect(() => {
    if (!studentId || !studentName) return;
    if (greetedStudentRef.current !== studentId) {
      greetedStudentRef.current = studentId;
      const greeting = `Olá, ${studentName}! Tudo pronto para começarmos.`;
      setCaption(greeting);
      void speakPtBr(greeting, { studentId });
    }
  }, [studentId, studentName]);

  // Cancela áudio somente ao sair desta tela
  useEffect(() => {
    return () => {
      void stopSpeaking();
    };
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => {
      void refreshStatus();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [refreshStatus]);

  if (!student || !tabletStatus) {
    return null;
  }

  const handleReplay = () => {
    const greeting = `Olá, ${student.preferred_name}! Tudo pronto para começarmos.`;
    setCaption(greeting);
    void speakPtBr(greeting, { studentId: student.id });
  };

  const handleContinue = () => {
    void stopSpeaking();
    if (student.calibrated) {
      router.push('/student/session');
    } else {
      router.push('/student/calibration');
    }
  };

  return (
    <ScreenContainer maxWidth={680}>
      <View style={styles.layout}>
        {/* Cabeçalho */}
        <View style={styles.header}>
          <BrandWordmark size="md" />
          <View style={styles.headerRight}>
            <Badge label={`Tablet ${tabletStatus.code}`} tone="emerald" dot />
            <Pressable
              onPress={handleReplay}
              accessibilityRole="button"
              accessibilityLabel="Ouvir a saudação novamente"
              style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            >
              <Volume2 size={22} color={colors.textPrimary} />
            </Pressable>
          </View>
        </View>

        {/* Acolhimento nominal */}
        <View style={styles.center}>
          {student.calibrated ? (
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
          ) : null}

          <Text
            style={[
              styles.heading,
              {
                fontFamily: displayFont('bold'),
                fontSize: scaleFont(40),
                lineHeight: scaleFont(48),
              },
            ]}
          >
            Olá, {student.preferred_name}.
          </Text>

          <Text
            style={[
              styles.subtitle,
              {
                fontFamily: bodyFont('regular'),
                fontSize: scaleFont(20),
                lineHeight: scaleFont(28),
              },
            ]}
          >
            Tudo pronto para começarmos.
          </Text>

          <Button
            label={student.calibrated ? 'Continuar estudos' : 'Começar'}
            onPress={handleContinue}
            variant="primary"
            size="studentPrimary"
            rightIcon={<ArrowRight size={22} color={colors.accentInk} />}
            style={styles.cta}
          />
        </View>

        {/* Legenda acessível */}
        <View style={styles.footer}>
          {caption ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[
                styles.caption,
                { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
              ]}
            >
              “{caption}”
            </Text>
          ) : null}
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  layout: {
    flex: 1,
    justifyContent: 'space-between',
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 56,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconBtn: {
    width: touchTargets.student,
    height: touchTargets.student,
    borderRadius: radii.md,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderMedium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.sm,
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
    letterSpacing: -0.8,
  },
  subtitle: {
    color: colors.textSecondaryCard,
    textAlign: 'center',
    maxWidth: 440,
  },
  cta: {
    width: '100%',
    maxWidth: 340,
    marginTop: spacing.md,
    borderRadius: radii.lg,
  },
  footer: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 440,
  },
  pressed: {
    opacity: 0.82,
  },
});
