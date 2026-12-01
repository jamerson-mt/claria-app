import { router, useFocusEffect } from 'expo-router';
import {
  ArrowRight,
  Building2,
  GraduationCap,
  SlidersHorizontal,
  Tablet,
  Volume2,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { Input } from '@/components/ui/Input';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/features/auth/AuthContext';
import { speakPtBr, stopSpeaking } from '@/features/speech/speechService';
import { useStudentSession } from '@/features/student/StudentSessionContext';
import {
  getApiBaseUrl,
  getTunnelHeaders,
  normalizeApiUrl,
  resolveDefaultApiUrl,
  setCustomApiBaseUrl,
} from '@/services/config';
import { storage } from '@/services/storage';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

const FIRST_ACCESS_HOME_VOICE_KEY = 'claria_first_access_home_voice_v1';

export default function HomeScreen() {
  const { user, isLoading: authLoading } = useAuth();
  const { tabletStatus, isRestoringSession } = useStudentSession();
  const { colors, displayFont, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [serverUrlDraft, setServerUrlDraft] = useState(getApiBaseUrl());
  const [serverFeedback, setServerFeedback] = useState<string | null>(null);
  const [testingServer, setTestingServer] = useState(false);
  const [voicePhase, setVoicePhase] = useState<'idle' | 'loading' | 'speaking'>('idle');
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const redirectedRef = useRef(false);
  const firstAccessCheckedRef = useRef(false);

  const activeSessionTarget = useMemo<{
    route: '/admin' | '/teacher/classes' | '/student/session' | '/student/welcome';
    message: string;
  } | null>(() => {
    if (authLoading || isRestoringSession) return null;
    if (user?.role === 'admin') {
      return { route: '/admin', message: 'Abrindo gestão escolar...' };
    }
    if (user?.role === 'teacher') {
      return { route: '/teacher/classes', message: 'Abrindo suas turmas...' };
    }
    if (tabletStatus?.status === 'paired' && tabletStatus.student) {
      return tabletStatus.student.calibrated
        ? {
            route: '/student/session',
            message: `Retomando seus estudos, ${tabletStatus.student.preferred_name}...`,
          }
        : {
            route: '/student/welcome',
            message: `Abrindo sua aula, ${tabletStatus.student.preferred_name}...`,
          };
    }
    return null;
  }, [authLoading, isRestoringSession, tabletStatus, user]);

  // Se já existe aluno, professor ou gestor logado, pula direto para a tela da sessão
  useEffect(() => {
    if (!activeSessionTarget) {
      redirectedRef.current = false;
      return;
    }
    if (redirectedRef.current) return;
    redirectedRef.current = true;
    void stopSpeaking();
    router.replace(activeSessionTarget.route);
  }, [activeSessionTarget]);

  const startHomeVoiceGuide = useCallback(() => {
    const text =
      'Bem-vindo à ClarIA. Toque em Sou Aluno para entrar na aula, ou em Sou Professor para acessar suas turmas.';
    void speakPtBr(text, {
      cues: [
        { match: 'Sou Aluno', targetId: 'student' },
        { match: 'Sou Professor', targetId: 'teacher' },
      ],
      onLoading: () => setVoicePhase('loading'),
      onStart: () => setVoicePhase('speaking'),
      onHighlightChange: setSpotlight,
      onDone: () => {
        setVoicePhase('idle');
        setSpotlight(null);
      },
    });
  }, []);

  // No primeiro acesso ao aplicativo, inicia automaticamente a voz de acompanhamento guiada
  useFocusEffect(
    useCallback(() => {
      if (authLoading || isRestoringSession || activeSessionTarget) {
        return undefined;
      }

      let active = true;
      if (!firstAccessCheckedRef.current) {
        firstAccessCheckedRef.current = true;
        void storage.getItem(FIRST_ACCESS_HOME_VOICE_KEY).then((alreadyPlayed) => {
          if (!active || alreadyPlayed) return;
          void storage.setItem(FIRST_ACCESS_HOME_VOICE_KEY, '1');
          startHomeVoiceGuide();
        });
      }

      return () => {
        active = false;
        setVoicePhase('idle');
        setSpotlight(null);
        void stopSpeaking();
      };
    }, [activeSessionTarget, authLoading, isRestoringSession, startHomeVoiceGuide])
  );

  if (authLoading || isRestoringSession) {
    return <ClarIALoadingScreen message="Verificando sua sessão..." />;
  }

  if (activeSessionTarget) {
    return <ClarIALoadingScreen message={activeSessionTarget.message} />;
  }

  const handleListenOptions = () => {
    if (voicePhase !== 'idle') {
      void stopSpeaking();
      setVoicePhase('idle');
      setSpotlight(null);
      return;
    }
    startHomeVoiceGuide();
  };

  const handleOpenStudent = () => {
    void stopSpeaking();
    router.push('/student');
  };

  const handleOpenTeacher = () => {
    void stopSpeaking();
    router.push('/teacher/login');
  };

  const handleOpenAdmin = () => {
    void stopSpeaking();
    router.push('/admin/login');
  };

  const handleTestServer = async (rawUrl: string) => {
    const target = normalizeApiUrl(rawUrl) || resolveDefaultApiUrl();
    setTestingServer(true);
    setServerFeedback(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${target}/health`, {
        headers: getTunnelHeaders(target),
        signal: controller.signal,
      });
      setServerFeedback(
        res.ok
          ? `Conectado com sucesso em ${target}`
          : `Servidor respondeu HTTP ${res.status}.`
      );
    } catch {
      setServerFeedback(
        `Sem resposta de ${target}. Confira Wi-Fi e Firewall da porta 8000 no PC.`
      );
    } finally {
      clearTimeout(timer);
      setTestingServer(false);
    }
  };

  const handleSaveServer = async () => {
    await setCustomApiBaseUrl(serverUrlDraft);
    setSettingsSheetOpen(false);
  };

  const handleAutoServer = async () => {
    const resolved = await setCustomApiBaseUrl(null);
    setServerUrlDraft(resolved);
    await handleTestServer(resolved);
  };

  return (
    <ScreenContainer maxWidth={520}>
      <View style={styles.layout}>
        {/* Barra superior discreta: ouvir opções + ajustes */}
        <View style={styles.topBar}>
          <Pressable
            onPress={handleListenOptions}
            accessibilityRole="button"
            accessibilityLabel="Ouvir as opções de acesso em voz alta"
            accessibilityState={{ selected: voicePhase !== 'idle' }}
            style={({ pressed }) => [
              styles.topChip,
              voicePhase !== 'idle' && styles.topChipActive,
              pressed && styles.pressed,
            ]}
          >
            <Volume2
              size={18}
              color={voicePhase !== 'idle' ? colors.accentInk : colors.textPrimary}
            />
            <Text
              style={[
                styles.topChipText,
                voicePhase !== 'idle' && styles.topChipTextActive,
                { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
              ]}
            >
              {voicePhase === 'loading'
                ? 'Carregando...'
                : voicePhase === 'speaking'
                  ? 'Ouvindo'
                  : 'Ouvir'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setServerUrlDraft(getApiBaseUrl());
              setServerFeedback(null);
              setSettingsSheetOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Abrir ajustes de tema e servidor"
            style={({ pressed }) => [styles.topChip, pressed && styles.pressed]}
          >
            <SlidersHorizontal size={16} color={colors.textSecondaryCard} />
            <Text
              style={[
                styles.topChipText,
                { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
              ]}
            >
              Ajustes
            </Text>
          </Pressable>
        </View>

        {/* Centro minimalista */}
        <View style={styles.center}>
          <View style={styles.brandBlock}>
            <BrandWordmark size="xl" />
            <Text
              style={[
                styles.headline,
                { fontFamily: displayFont('bold'), fontSize: scaleFont(24) },
              ]}
            >
              Como deseja entrar?
            </Text>
          </View>

          <View style={styles.roleStack}>
            <Pressable
              onPress={handleOpenStudent}
              accessibilityRole="button"
              accessibilityLabel="Sou Aluno: entrar na aula"
              style={({ pressed }) => [
                styles.roleCard,
                styles.roleCardPrimary,
                spotlight === 'student' && styles.roleCardSpotlight,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.roleIconBox, styles.roleIconPrimary]}>
                <Tablet size={24} color={colors.accentCyan} />
              </View>

              <View style={styles.roleBody}>
                <Text
                  style={[
                    styles.roleTitle,
                    { fontFamily: displayFont('bold'), fontSize: scaleFont(20) },
                  ]}
                >
                  Sou Aluno
                </Text>
                <Text
                  style={[
                    styles.roleSub,
                    { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                  ]}
                >
                  Entrar na aula
                </Text>
              </View>

              <View style={[styles.arrowCircle, styles.arrowCirclePrimary]}>
                <ArrowRight size={20} color={colors.accentInk} />
              </View>
            </Pressable>

            <Pressable
              onPress={handleOpenTeacher}
              accessibilityRole="button"
              accessibilityLabel="Sou Professor: acessar turmas e chamada"
              style={({ pressed }) => [
                styles.roleCard,
                spotlight === 'teacher' && styles.roleCardSpotlight,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.roleIconBox}>
                <GraduationCap size={24} color={colors.textPrimary} />
              </View>

              <View style={styles.roleBody}>
                <Text
                  style={[
                    styles.roleTitle,
                    { fontFamily: displayFont('bold'), fontSize: scaleFont(20) },
                  ]}
                >
                  Sou Professor
                </Text>
                <Text
                  style={[
                    styles.roleSub,
                    { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                  ]}
                >
                  Turmas e chamada
                </Text>
              </View>

              <View style={styles.arrowCircle}>
                <ArrowRight size={20} color={colors.textSecondaryCard} />
              </View>
            </Pressable>
          </View>
        </View>

        {/* Rodapé discreto */}
        <View style={styles.footer}>
          <Pressable
            onPress={handleOpenAdmin}
            accessibilityRole="button"
            accessibilityLabel="Acessar Gestão Escolar"
            style={({ pressed }) => [styles.adminLink, pressed && styles.pressed]}
          >
            <Building2 size={16} color={colors.textSecondary} />
            <Text
              style={[
                styles.adminLinkText,
                { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
              ]}
            >
              Gestão escolar
            </Text>
          </Pressable>
        </View>
      </View>

      <BottomSheet
        visible={settingsSheetOpen}
        title="Ajustes"
        subtitle="Tema da tela e endereço do servidor da escola."
        onClose={() => setSettingsSheetOpen(false)}
      >
        <View style={styles.settingSection}>
          <Text
            style={[
              styles.settingLabel,
              { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
            ]}
          >
            Tema da tela
          </Text>
          <ThemeToggle size="teacher" />
        </View>

        <View style={styles.divider} />

        <View style={styles.settingSection}>
          <Input
            label="Servidor ClarIA (API)"
            value={serverUrlDraft}
            onChangeText={(text) => {
              setServerUrlDraft(text);
              setServerFeedback(null);
            }}
            placeholder="http://192.168.0.10:8000"
            autoCapitalize="none"
            keyboardType="url"
            warningMessage={serverFeedback}
          />
          <View style={styles.serverRow}>
            <Button
              label="Testar"
              variant="surface"
              onPress={() => void handleTestServer(serverUrlDraft)}
              loading={testingServer}
              style={styles.serverHalfBtn}
            />
            <Button
              label="Auto-detectar"
              variant="outlineCyan"
              onPress={() => void handleAutoServer()}
              style={styles.serverHalfBtn}
            />
          </View>
          <Button label="Salvar endereço" onPress={() => void handleSaveServer()} fullWidth />
        </View>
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
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
    },
    topChip: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderMedium,
    },
    topChipActive: {
      backgroundColor: c.accentCyan,
      borderColor: c.textPrimary,
    },
    topChipText: {
      color: c.textPrimary,
    },
    topChipTextActive: {
      color: c.accentInk,
    },
    center: {
      flex: 1,
      justifyContent: 'center',
      gap: spacing.xxl,
    },
    brandBlock: {
      alignItems: 'center',
      gap: spacing.md,
    },
    headline: {
      color: c.textSecondaryCard,
      letterSpacing: -0.4,
      textAlign: 'center',
    },
    roleStack: {
      gap: spacing.md,
    },
    roleCard: {
      minHeight: 88,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderRadius: radii.xl,
      backgroundColor: c.bgSurface,
      borderWidth: 1.5,
      borderColor: c.borderSubtle,
    },
    roleCardPrimary: {
      borderColor: c.accentCyanBorder,
    },
    roleCardSpotlight: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
      borderWidth: 2.5,
      transform: [{ scale: 1.02 }],
    },
    roleIconBox: {
      width: 52,
      height: 52,
      borderRadius: radii.lg,
      backgroundColor: c.bgSurfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    roleIconPrimary: {
      backgroundColor: c.accentCyanSoft,
    },
    roleBody: {
      flex: 1,
      gap: 2,
    },
    roleTitle: {
      color: c.textPrimary,
      letterSpacing: -0.3,
    },
    roleSub: {
      color: c.textSecondaryCard,
    },
    arrowCircle: {
      width: 40,
      height: 40,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    arrowCirclePrimary: {
      backgroundColor: c.accentCyan,
    },
    footer: {
      alignItems: 'center',
      paddingBottom: spacing.xs,
    },
    adminLink: {
      minHeight: touchTargets.teacher,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
    },
    adminLinkText: {
      color: c.textSecondary,
    },
    settingSection: {
      gap: spacing.sm,
    },
    settingLabel: {
      color: c.textPrimary,
    },
    divider: {
      height: 1,
      backgroundColor: c.borderSubtle,
      marginVertical: spacing.xs,
    },
    serverRow: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    serverHalfBtn: {
      flex: 1,
    },
    pressed: {
      opacity: 0.85,
      transform: [{ scale: 0.99 }],
    },
  });
