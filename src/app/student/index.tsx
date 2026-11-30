import { router } from 'expo-router';
import { ArrowLeft, Check, MapPin, Volume2 } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { PulseDot } from '@/components/ui/PulseDot';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { preloadSpeech, speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import { formatShiftLabel, getPairingPhrase } from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import { colors, radii, spacing, touchTargets } from '@/theme/tokens';

const POLL_INTERVAL_MS = 2200;

export default function StudentWaitingScreen() {
  const { displayFont, bodyFont, scaleFont } = useClarIATheme();
  const {
    classrooms,
    selectedClassroomId,
    tabletStatus,
    isLoading,
    error,
    initializeTablet,
    selectClassroom,
    refreshStatus,
    clearTabletSession,
  } = useStudentSession();

  const [voicePhase, setVoicePhase] = useState<'idle' | 'loading' | 'speaking'>('idle');
  const [caption, setCaption] = useState<string | null>(null);
  const [roomSheetOpen, setRoomSheetOpen] = useState(false);
  const redirectedRef = useRef(false);

  useEffect(() => {
    redirectedRef.current = false;
    void initializeTablet();
  }, [initializeTablet]);

  useEffect(() => {
    return () => {
      void stopSpeaking();
    };
  }, []);

  // Pré-aquece em segundo plano o áudio da Layla para o número exibido
  useEffect(() => {
    if (tabletStatus?.status === 'waiting' && tabletStatus.code) {
      void preloadSpeech(getPairingPhrase(tabletStatus.code));
    }
  }, [tabletStatus?.code, tabletStatus?.status]);

  // Se o tablet já estiver pareado ou for liberado durante o polling, abre acolhimento
  useEffect(() => {
    if (tabletStatus?.status === 'paired' && tabletStatus.student && !redirectedRef.current) {
      redirectedRef.current = true;
      void stopSpeaking();
      router.replace('/student/welcome');
    }
  }, [tabletStatus]);

  // Polling em tempo real enquanto aguarda o professor liberar o tablet
  useEffect(() => {
    if (!tabletStatus?.pairing_id || tabletStatus.status !== 'waiting') {
      return;
    }

    const intervalId = setInterval(() => {
      void refreshStatus();
    }, POLL_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [refreshStatus, tabletStatus?.pairing_id, tabletStatus?.status]);

  const handleSpeakNumber = async () => {
    if (!tabletStatus?.code) return;
    const phrase = getPairingPhrase(tabletStatus.code);
    setCaption(phrase);
    await speakPtBr(phrase, {
      onLoading: () => setVoicePhase('loading'),
      onStart: () => setVoicePhase('speaking'),
      onDone: () => setVoicePhase('idle'),
    });
  };

  const handleExit = () => {
    void stopSpeaking();
    clearTabletSession();
    router.replace('/');
  };

  const activeClassroom = classrooms.find((c) => c.id === selectedClassroomId);

  return (
    <ScreenContainer maxWidth={680}>
      <View style={styles.layout}>
        {/* Topo minimalista */}
        <View style={styles.header}>
          <Pressable
            onPress={handleExit}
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

        {/* Centro Editorial — Número de 2 dígitos + Botão de Voz */}
        <View style={styles.center}>
          {isLoading && !tabletStatus ? (
            <View style={styles.loadingState}>
              <ActivityIndicator size="large" color={colors.accentCyan} />
              <Text
                style={[
                  styles.loadingText,
                  { fontFamily: bodyFont('medium'), fontSize: scaleFont(16) },
                ]}
              >
                Preparando o seu número de hoje...
              </Text>
            </View>
          ) : tabletStatus ? (
            <>
              <View
                style={[styles.pairingCard, voicePhase === 'speaking' && styles.pairingCardSpeaking]}
                accessible
                accessibilityLabel={`Seu número de hoje é ${tabletStatus.code}`}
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
              </View>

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
                style={styles.speakBtn}
              />

              {caption ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[
                    styles.caption,
                    { fontFamily: bodyFont('regular'), fontSize: scaleFont(15) },
                  ]}
                >
                  “{caption}”
                </Text>
              ) : null}
            </>
          ) : null}
        </View>

        {/* Rodapé calmo */}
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

      {/* Bottom Sheet discreto para trocar a sala/turma onde o tablet está */}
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
    color: colors.textSecondary,
    fontSize: 14,
  },
  roomPill: {
    minHeight: 40,
    maxWidth: 132,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderMedium,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  roomPillText: {
    color: colors.textPrimary,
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
  loadingState: {
    alignItems: 'center',
    gap: spacing.md,
  },
  loadingText: {
    color: colors.textSecondary,
  },
  pairingCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.bgSurface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderMedium,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  pairingCardSpeaking: {
    borderColor: colors.accentCyan,
  },
  eyebrow: {
    color: colors.textSecondaryCard,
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
    backgroundColor: colors.accentCyan,
  },
  codeValue: {
    color: colors.textPrimary,
    lineHeight: 108,
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  classroomCaption: {
    color: colors.textSecondaryCard,
  },
  speakBtn: {
    width: '100%',
    maxWidth: 340,
    borderRadius: radii.lg,
  },
  caption: {
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 420,
    lineHeight: 22,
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
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  waitingText: {
    color: colors.textSecondaryCard,
  },
  roomOption: {
    minHeight: touchTargets.student,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.bgSurfaceSubtle,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  roomOptionSelected: {
    borderColor: colors.accentCyanBorder,
    backgroundColor: colors.accentCyanSoft,
  },
  roomOptionInfo: {
    flex: 1,
    gap: 3,
  },
  roomOptionName: {
    color: colors.textPrimary,
  },
  roomOptionMeta: {
    color: colors.textSecondaryCard,
  },
  pressed: {
    opacity: 0.84,
  },
});
