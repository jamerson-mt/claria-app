import { router, useFocusEffect } from 'expo-router';
import {
  ArrowRight,
  LogOut,
  RefreshCw,
  SlidersHorizontal,
  Tablet,
  Users,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { Badge } from '@/components/ui/Badge';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Card } from '@/components/ui/Card';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { PulseDot } from '@/components/ui/PulseDot';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { accessApi } from '@/features/access/api';
import type { ClassroomSummary } from '@/features/access/types';
import { useAuth } from '@/features/auth/AuthContext';
import { formatShiftLabel } from '@/features/student/utils';
import { ApiError } from '@/services/apiClient';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, type ColorPalette } from '@/theme/tokens';

export default function TeacherClassesScreen() {
  const { token, user, isLoading: authLoading, signOut, handleUnauthorized } = useAuth();
  const { colors, displayFont, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [classrooms, setClassrooms] = useState<ClassroomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);

  const loadClassrooms = useCallback(async () => {
    if (authLoading || signingOutRef.current) return;
    if (!token) {
      router.replace('/teacher/login');
      return;
    }
    setError(null);
    try {
      const data = await accessApi.listTeacherClassrooms(token);
      if (signingOutRef.current) return;
      setClassrooms(data);
    } catch (err) {
      if (signingOutRef.current) return;
      if (err instanceof ApiError && err.status === 401) {
        await handleUnauthorized(err.message);
        router.replace('/teacher/login');
        return;
      }
      setError(err instanceof Error ? err.message : 'Não foi possível carregar suas turmas.');
    } finally {
      if (!signingOutRef.current) {
        setLoading(false);
      }
    }
  }, [authLoading, handleUnauthorized, token]);

  useFocusEffect(
    useCallback(() => {
      if (signingOutRef.current) return undefined;
      void loadClassrooms();
      const intervalId = setInterval(() => {
        void loadClassrooms();
      }, 6000);
      return () => clearInterval(intervalId);
    }, [loadClassrooms])
  );

  const handleSignOut = async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    setSettingsOpen(false);
    await new Promise((resolve) => setTimeout(resolve, 120));
    await signOut();
    if (router.canDismiss()) {
      router.dismissAll();
    }
    router.replace('/');
  };

  if (signingOut) {
    return <ClarIALoadingScreen message="Encerrando sessão..." />;
  }

  if (authLoading || (loading && classrooms.length === 0)) {
    return (
      <ClarIALoadingScreen
        message="Carregando suas turmas..."
        subtitle="Buscando salas e status de presença"
      />
    );
  }

  return (
    <ScreenContainer scroll maxWidth={600}>
      <View style={styles.root}>
        <View style={styles.topBar}>
          <BrandWordmark size="md" />
          <View style={styles.topActions}>
            <Pressable
              onPress={() => setSettingsOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Abrir ajustes de tema"
              style={({ pressed }) => [styles.topBtn, pressed && styles.pressed]}
            >
              <SlidersHorizontal size={15} color={colors.textSecondaryCard} />
              <Text style={[styles.topBtnText, { fontFamily: bodyFont('medium') }]}>Ajustes</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSignOut()}
              accessibilityRole="button"
              accessibilityLabel="Sair da conta do professor"
              style={({ pressed }) => [styles.topBtn, pressed && styles.pressed]}
            >
              <LogOut size={15} color={colors.textSecondaryCard} />
              <Text style={[styles.topBtnText, { fontFamily: bodyFont('medium') }]}>Sair</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.welcomeBlock}>
          <Text
            style={[
              styles.schoolName,
              { fontFamily: bodyFont('medium'), fontSize: scaleFont(13) },
            ]}
          >
            {user?.school_name ?? 'Escola ClarIA'}
          </Text>
          <Text
            style={[
              styles.teacherName,
              { fontFamily: displayFont('bold'), fontSize: scaleFont(26) },
            ]}
          >
            Olá, {user?.name ?? 'Professor'}.
          </Text>
          <View style={styles.sectionHeader}>
            <Text
              style={[
                styles.sectionLabel,
                { fontFamily: bodyFont('semibold'), fontSize: scaleFont(12) },
              ]}
            >
              SUAS TURMAS ATIVAS
            </Text>
            <Pressable
              onPress={() => void loadClassrooms()}
              accessibilityRole="button"
              accessibilityLabel="Atualizar lista de turmas"
              style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}
            >
              <RefreshCw size={14} color={colors.textSecondaryCard} />
              <Text style={[styles.refreshText, { fontFamily: bodyFont('medium') }]}>
                Atualizar
              </Text>
            </Pressable>
          </View>
        </View>

        {error ? <ConnectionBanner message={error} onRetry={() => void loadClassrooms()} /> : null}

        {classrooms.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text
              style={[
                styles.emptyTitle,
                { fontFamily: displayFont('semibold'), fontSize: scaleFont(18) },
              ]}
            >
              Nenhuma turma vinculada ainda
            </Text>
            <Text
              style={[
                styles.emptyDesc,
                { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
              ]}
            >
              Peça à Gestão Escolar para adicionar sua conta a uma turma ativa.
            </Text>
          </Card>
        ) : (
          <View style={styles.classList}>
            {classrooms.map((classroom) => (
              <Pressable
                key={classroom.id}
                onPress={() => router.push(`/teacher/class/${classroom.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`Abrir turma ${classroom.name}`}
                style={({ pressed }) => [
                  styles.classCard,
                  classroom.waiting_tablets_count > 0 && styles.classCardWaiting,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.classTop}>
                  <View style={styles.classTitleGroup}>
                    <View style={styles.badgesRow}>
                      <Badge label={classroom.code} tone="neutral" />
                      <Badge label={formatShiftLabel(classroom.shift)} tone="neutral" />
                    </View>
                    <Text
                      style={[
                        styles.className,
                        { fontFamily: displayFont('bold'), fontSize: scaleFont(19) },
                      ]}
                    >
                      {classroom.name}
                    </Text>
                  </View>

                  <View style={styles.arrowWrap}>
                    <ArrowRight size={18} color={colors.textSecondaryCard} />
                  </View>
                </View>

                <View style={styles.classMetrics}>
                  <View style={styles.metricItem}>
                    <Users size={15} color={colors.statusEmeraldText} />
                    <Text
                      style={[
                        styles.metricText,
                        { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
                      ]}
                    >
                      {classroom.present_count} / {classroom.total_students} presentes
                    </Text>
                  </View>

                  {classroom.waiting_tablets_count > 0 ? (
                    <View style={styles.waitingBadge}>
                      <PulseDot tone="amber" size={7} />
                      <Tablet size={14} color={colors.statusAmberText} />
                      <Text
                        style={[
                          styles.waitingBadgeText,
                          { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
                        ]}
                      >
                        {classroom.waiting_tablets_count}{' '}
                        {classroom.waiting_tablets_count === 1
                          ? 'tablet aguardando'
                          : 'tablets aguardando'}
                      </Text>
                    </View>
                  ) : (
                    <Text
                      style={[
                        styles.noWaitingText,
                        { fontFamily: bodyFont('regular'), fontSize: scaleFont(13) },
                      ]}
                    >
                      Nenhum tablet na fila
                    </Text>
                  )}
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      <BottomSheet
        visible={settingsOpen}
        title="Ajustes"
        subtitle="Escolha a aparência mais confortável para a iluminação da sala."
        onClose={() => setSettingsOpen(false)}
      >
        <Text
          style={[
            styles.settingLabel,
            { fontFamily: bodyFont('semibold'), fontSize: scaleFont(14) },
          ]}
        >
          Tema da tela
        </Text>
        <ThemeToggle size="teacher" />
      </BottomSheet>
    </ScreenContainer>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    root: {
      gap: spacing.lg,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    topBtn: {
      minHeight: 42,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    topBtnText: {
      color: c.textSecondaryCard,
      fontSize: 13,
    },
    welcomeBlock: {
      gap: spacing.xs,
    },
    schoolName: {
      color: c.textSecondary,
    },
    teacherName: {
      color: c.textPrimary,
      letterSpacing: -0.5,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.md,
    },
    sectionLabel: {
      color: c.textSecondary,
      letterSpacing: 1.1,
    },
    refreshBtn: {
      minHeight: 36,
      paddingHorizontal: spacing.sm,
      borderRadius: radii.pill,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    refreshText: {
      color: c.textSecondaryCard,
      fontSize: 13,
    },
    emptyCard: {
      gap: spacing.xs,
    },
    emptyTitle: {
      color: c.textPrimary,
    },
    emptyDesc: {
      color: c.textSecondaryCard,
      lineHeight: 21,
    },
    classList: {
      gap: spacing.md,
    },
    classCard: {
      minHeight: 124,
      padding: spacing.lg,
      borderRadius: radii.xl,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      gap: spacing.md,
    },
    classCardWaiting: {
      borderColor: c.statusAmberBorder,
    },
    classTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    classTitleGroup: {
      flex: 1,
      gap: spacing.xs,
    },
    badgesRow: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    className: {
      color: c.textPrimary,
      letterSpacing: -0.3,
    },
    arrowWrap: {
      width: 38,
      height: 38,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    classMetrics: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: c.borderSubtle,
    },
    metricItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    metricText: {
      color: c.textSecondaryCard,
    },
    waitingBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radii.pill,
      backgroundColor: c.statusAmberSoft,
      borderWidth: 1,
      borderColor: c.statusAmberBorder,
    },
    waitingBadgeText: {
      color: c.statusAmberText,
    },
    noWaitingText: {
      color: c.textSecondary,
    },
    settingLabel: {
      color: c.textPrimary,
    },
    pressed: {
      opacity: 0.85,
      transform: [{ scale: 0.99 }],
    },
  });
