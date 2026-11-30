import { router } from 'expo-router';
import { ArrowRight, LogOut, Volume2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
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
  const {
    tabletStatus,
    isVoiceCompanionActive,
    refreshStatus,
    hasNarratedScreen,
    markScreenNarrated,
    unlinkSelf,
  } = useStudentSession();

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [unlinkSheetOpen, setUnlinkSheetOpen] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  const student = tabletStatus?.student ?? null;
  const studentId = student?.id ?? null;
  const studentName = student?.preferred_name ?? null;
  const isCalibrated = Boolean(student?.calibrated);

  // Se o professor desvincular o aluno, volta automaticamente para a tela de espera
  useEffect(() => {
    if (!tabletStatus || tabletStatus.status !== 'paired' || !studentId) {
      void stopSpeaking();
      router.replace('/student');
    }
  }, [studentId, tabletStatus]);

  // Saudação nominal dispara uma única vez na sessão (nunca repete ao voltar para esta tela)
  useEffect(() => {
    if (!studentId || !studentName) return;
    if (hasNarratedScreen('welcome')) return;

    markScreenNarrated('welcome');
    const actionHint = isVoiceCompanionActive
      ? isCalibrated
        ? ' Toque em continuar estudos quando quiser.'
        : ' Toque em começar para deixarmos tudo do seu jeito.'
      : '';
    const greeting = `Olá, ${studentName}! Tudo pronto para começarmos.${actionHint}`;

    void speakPtBr(greeting, {
      studentId,
      onStart: () => setIsSpeaking(true),
      onDone: () => setIsSpeaking(false),
    });
  }, [
    hasNarratedScreen,
    isCalibrated,
    isVoiceCompanionActive,
    markScreenNarrated,
    studentId,
    studentName,
  ]);

  // Cancela áudio somente ao desmontar esta tela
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
    void speakPtBr(greeting, {
      studentId: student.id,
      onStart: () => setIsSpeaking(true),
      onDone: () => setIsSpeaking(false),
    });
  };

  const handleContinue = () => {
    void stopSpeaking();
    if (student.calibrated) {
      router.push('/student/session');
    } else {
      router.push('/student/calibration');
    }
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
    <ScreenContainer maxWidth={680}>
      <View style={styles.layout}>
        {/* Cabeçalho limpo sem tags redundantes */}
        <View style={styles.header}>
          <BrandWordmark size="md" />
          <Pressable
            onPress={handleReplay}
            accessibilityRole="button"
            accessibilityLabel="Ouvir a saudação novamente"
            accessibilityState={{ selected: isSpeaking }}
            style={({ pressed }) => [
              styles.iconBtn,
              isSpeaking && styles.iconBtnActive,
              pressed && styles.pressed,
            ]}
          >
            <Volume2
              size={22}
              color={isSpeaking ? colors.accentInk : colors.textPrimary}
            />
          </Pressable>
        </View>

        {/* Acolhimento nominal */}
        <View style={styles.center}>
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

        {/* Rodapé discreto para o aluno encerrar sua conta / número */}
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
  iconBtn: {
    width: touchTargets.student,
    height: touchTargets.student,
    borderRadius: radii.md,
    backgroundColor: colors.bgSurface,
    borderWidth: 1.5,
    borderColor: colors.borderMedium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    backgroundColor: colors.accentCyan,
    borderColor: colors.textPrimary,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.sm,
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
    alignItems: 'center',
    paddingBottom: spacing.xs,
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
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.82,
  },
});
