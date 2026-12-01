import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, Check, MapPin, Volume2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { PulseDot } from '@/components/ui/PulseDot';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import { formatShiftLabel, getPairingPhrase } from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

const POLL_INTERVAL_MS = 2200;

export default function StudentWaitingScreen() {
  const { colors, displayFont, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    classrooms,
    selectedClassroomId,
    tabletStatus,
    isLoading,
    error,
    initializeTablet,
    selectClassroom,
    refreshStatus,
    releaseWaitingTablet,
  } = useStudentSession();

  const [voicePhase, setVoicePhase] = useState<'idle' | 'loading' | 'speaking'>('idle');
  const [roomSheetOpen, setRoomSheetOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const [exiting, setExiting] = useState(false);
  const redirectedRef = useRef(false);
  const exitingRef = useRef(false);
  const lastSpokenPairingIdRef = useRef<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      redirectedRef.current = false;
      exitingRef.current = false;
      void initializeTablet();

      return () => {
        setIsFocused(false);
        setVoicePhase('idle');
        void stopSpeaking();
      };
    }, [initializeTablet])
  );

  // Se o número expirou por tempo limite enquanto aguardava, gera um número novo automaticamente
  useEffect(() => {
    if (!isFocused || exitingRef.current || isLoading) return;
    if (tabletStatus?.status === 'released') {
      lastSpokenPairingIdRef.current = null;
      void initializeTablet();
    }
  }, [initializeTablet, isFocused, isLoading, tabletStatus?.status]);

  // Voz de acompanhamento ativa no primeiro acesso: anuncia o número novo automaticamente
  useEffect(() => {
    if (!isFocused || exitingRef.current) return;
    if (
      tabletStatus?.status === 'waiting' &&
      tabletStatus.code &&
      tabletStatus.pairing_id !== lastSpokenPairingIdRef.current
    ) {
      lastSpokenPairingIdRef.current = tabletStatus.pairing_id;
      const phrase = getPairingPhrase(tabletStatus.code);
      void speakPtBr(phrase, {
        onLoading: () => setVoicePhase('loading'),
        onStart: () => setVoicePhase('speaking'),
        onDone: () => setVoicePhase('idle'),
      });
    }
  }, [isFocused, tabletStatus?.code, tabletStatus?.pairing_id, tabletStatus?.status]);

  useEffect(() => {
    if (!isFocused || exitingRef.current) return;
    if (tabletStatus?.status === 'paired' && tabletStatus.student && !redirectedRef.current) {
      redirectedRef.current = true;
      void stopSpeaking();
      router.replace(tabletStatus.student.calibrated ? '/student/session' : '/student/welcome');
    }
  }, [isFocused, tabletStatus]);

  useEffect(() => {
    if (!isFocused || exitingRef.current) return undefined;
    if (!tabletStatus?.pairing_id || tabletStatus.status !== 'waiting') {
      return undefined;
    }

    const intervalId = setInterval(() => {
      void refreshStatus();
    }, POLL_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [isFocused, refreshStatus, tabletStatus?.pairing_id, tabletStatus?.status]);

  const handleSpeakNumber = async () => {
    if (!tabletStatus?.code) return;
    const phrase = getPairingPhrase(tabletStatus.code);
    await speakPtBr(phrase, {
      onLoading: () => setVoicePhase('loading'),
      onStart: () => setVoicePhase('speaking'),
      onDone: () => setVoicePhase('idle'),
    });
  };

  const handleExit = async () => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    setExiting(true);
    setRoomSheetOpen(false);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await releaseWaitingTablet();
    if (router.canDismiss()) {
      router.dismissAll();
    }
    router.replace('/');
  };

  const activeClassroom = classrooms.find((c) => c.id === selectedClassroomId);

  if (exiting) {
    return <ClarIALoadingScreen message="Voltando ao início..." />;
  }

  if ((isLoading || !tabletStatus || tabletStatus.status !== 'waiting') && !error) {
    return (
      <ClarIALoadingScreen
        message="Preparando o seu número de hoje..."
        subtitle="Conectando à sala de aula"
      />
    );
  }

  return (
    <ScreenContainer maxWidth={680}>
      <View style={styles.layout}>
        <View style={styles.header}>
          <Pressable
            onPress={() => void handleExit()}
            accessibilityRole="button"
            accessibilityLabel="Voltar para a tela inicial"
            style={({ pressed }) => [styles.ghostAction, pressed && styles.pressed]}
          >
            <ArrowLeft size={18} color={colors.textSecondary} />
            <Text style={[styles.ghostText, { fontFamily: bodyFont('medium') }]}>Início</Text>
          </Pressable>

          <BrandWordmark size="md" />

          <Pressable
            onPress={() => setRoomSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Alterar turma vinculada a este tablet"
            style={({ pressed }) => [styles.roomPill, pressed && styles.pressed]}
          >
            <MapPin size={14} color={colors.accentCyan} />
            <Text
              style={[styles.roomPillText, { fontFamily: bodyFont('semibold') }]}
              numberOfLines={1}
            >
              {activeClassroom?.code ?? 'Sala'}
            </Text>
          </Pressable>
        </View>

        {error ? (
          <View style={styles.errorWrap}>
            <ConnectionBanner message={error} onRetry={() => void initializeTablet()} />
          </View>
        ) : null}

        <View style={styles.center}>
          {tabletStatus ? (
            <>
              <Pressable
                onPress={() => void handleSpeakNumber()}
                style={({ pressed }) => [
                  styles.pairingCard,
                  voicePhase === 'speaking' && styles.pairingCardSpeaking,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Seu número de hoje é ${tabletStatus.code}. Toque para ouvir em voz alta.`}
              >
                <Text
                  style={[
                    styles.eyebrow,
                    { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
                  ]}
                >
                  SEU NÚMERO DE HOJE
                </Text>

                <View style={styles.codeLockup}>
                  <View style={styles.codeCueBar} />
                  <Text
                    style={[
                      styles.codeValue,
                      {
                        fontFamily: displayFont('extrabold'),
                        fontSize: scaleFont(96),
                      },
                    ]}
                  >
                    {tabletStatus.code}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.classroomCaption,
                    { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
                  ]}
                >
                  {tabletStatus.classroom_name}
                </Text>
              </Pressable>

              <Button
                label={
                  voicePhase === 'loading'
                    ? 'Preparando voz...'
                    : voicePhase === 'speaking'
                      ? 'Falando seu número...'
                      : 'Ouvir meu número'
                }
                onPress={() => void handleSpeakNumber()}
                variant="primary"
                size="studentPrimary"
                leftIcon={<Volume2 size={24} color={colors.accentInk} />}
                accessibilityLabel={`Ouvir meu número ${tabletStatus.code} em voz alta`}
                style={[styles.speakBtn, voicePhase !== 'idle' && styles.speakBtnActive]}
              />
            </>
          ) : null}
        </View>

        <View style={styles.footer}>
          <View style={styles.waitingStatus} accessibilityLiveRegion="polite">
            <PulseDot tone="amber" size={10} />
            <Text
              style={[
                styles.waitingText,
                { fontFamily: bodyFont('medium'), fontSize: scaleFont(16) },
              ]}
            >
              Aguardando o professor...
            </Text>
          </View>
        </View>
      </View>

      <BottomSheet
        visible={roomSheetOpen}
        title="Sala deste tablet"
        subtitle="Escolha em qual turma da escola este dispositivo está sendo utilizado."
        onClose={() => setRoomSheetOpen(false)}
      >
        {classrooms.map((room) => {
          const isSelected = room.id === selectedClassroomId;
          return (
            <Pressable
              key={room.id}
              onPress={() => {
                setRoomSheetOpen(false);
                void selectClassroom(room.id);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              style={({ pressed }) => [
                styles.roomOption,
                isSelected && styles.roomOptionSelected,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.roomOptionInfo}>
                <Text
                  style={[
                    styles.roomOptionName,
                    { fontFamily: displayFont('semibold'), fontSize: scaleFont(16) },
                  ]}
                >
                  {room.name}
                </Text>
                <Text
                  style={[
                    styles.roomOptionMeta,
                    { fontFamily: bodyFont('regular'), fontSize: scaleFont(13) },
                  ]}
                >
                  Código {room.code} • Turno {formatShiftLabel(room.shift)}
                </Text>
              </View>
              {isSelected ? <Check size={20} color={colors.accentCyan} /> : null}
            </Pressable>
          );
        })}
      </BottomSheet>
    </ScreenContainer>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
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
      minHeight: 52,
    },
    ghostAction: {
      minHeight: touchTargets.teacher,
      paddingHorizontal: spacing.sm,
      borderRadius: radii.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    ghostText: {
      color: c.textSecondary,
      fontSize: 14,
    },
    roomPill: {
      minHeight: 40,
      maxWidth: 132,
      paddingHorizontal: spacing.sm,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderMedium,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    roomPillText: {
      color: c.textPrimary,
      fontSize: 13,
    },
    errorWrap: {
      width: '100%',
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xl,
    },
    pairingCard: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: c.bgSurface,
      borderRadius: radii.xl,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      paddingVertical: spacing.xxl,
      paddingHorizontal: spacing.xl,
      alignItems: 'center',
      gap: spacing.md,
    },
    pairingCardSpeaking: {
      borderColor: c.accentCyan,
      backgroundColor: c.bgSurfaceElevated,
    },
    eyebrow: {
      color: c.textSecondaryCard,
      letterSpacing: 1.6,
    },
    codeLockup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
      paddingVertical: spacing.xs,
    },
    codeCueBar: {
      width: 6,
      height: 76,
      borderRadius: radii.pill,
      backgroundColor: c.accentCyan,
    },
    codeValue: {
      color: c.textPrimary,
      lineHeight: 108,
      letterSpacing: -2,
      fontVariant: ['tabular-nums'],
    },
    classroomCaption: {
      color: c.textSecondaryCard,
    },
    speakBtn: {
      width: '100%',
      maxWidth: 340,
      borderRadius: radii.lg,
    },
    speakBtnActive: {
      backgroundColor: c.accentCyanHover,
      borderWidth: 2,
      borderColor: c.textPrimary,
    },
    footer: {
      alignItems: 'center',
      paddingBottom: spacing.sm,
    },
    waitingStatus: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    waitingText: {
      color: c.textSecondaryCard,
    },
    roomOption: {
      minHeight: touchTargets.student,
      padding: spacing.md,
      borderRadius: radii.md,
      backgroundColor: c.bgSurfaceSubtle,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    roomOptionSelected: {
      borderColor: c.accentCyanBorder,
      backgroundColor: c.accentCyanSoft,
    },
    roomOptionInfo: {
      flex: 1,
      gap: 3,
    },
    roomOptionName: {
      color: c.textPrimary,
    },
    roomOptionMeta: {
      color: c.textSecondaryCard,
    },
    pressed: {
      opacity: 0.84,
    },
  });
