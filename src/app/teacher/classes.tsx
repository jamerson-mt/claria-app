import { router, useFocusEffect } from 'expo-router';
import {
  ArrowRight,
  LogOut,
  RefreshCw,
  Tablet,
  Users,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { Badge } from '@/components/ui/Badge';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Card } from '@/components/ui/Card';
import { PulseDot } from '@/components/ui/PulseDot';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { accessApi } from '@/features/access/api';
import type { ClassroomSummary } from '@/features/access/types';
import { useAuth } from '@/features/auth/AuthContext';
import { formatShiftLabel } from '@/features/student/utils';
import { useClarIATheme } from '@/theme/ThemeContext';
import { colors, radii, spacing } from '@/theme/tokens';

export default function TeacherClassesScreen() {
  const { token, user, signOut } = useAuth();
  const { displayFont, bodyFont, scaleFont } = useClarIATheme();

  const [classrooms, setClassrooms] = useState<ClassroomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadClassrooms = useCallback(async () => {
    if (!token) {
      router.replace('/teacher/login');
      return;
    }
    setError(null);
    try {
      const data = await accessApi.listTeacherClassrooms(token);
      setClassrooms(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar suas turmas.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void loadClassrooms();
      const intervalId = setInterval(() => {
        void loadClassrooms();
      }, 6000);
      return () => clearInterval(intervalId);
    }, [loadClassrooms])
  );

  const handleSignOut = async () => {
    await signOut();
    router.replace('/');
  };

  return (
    <ScreenContainer scroll maxWidth={600}>
      <View style={styles.root}>
        {/* Topo */}
        <View style={styles.topBar}>
          <BrandWordmark size="md" />
          <Pressable
            onPress={() => void handleSignOut()}
            accessibilityRole="button"
            accessibilityLabel="Sair da conta do professor"
            style={({ pressed }) => [styles.signOutBtn, pressed && styles.pressed]}
          >
            <LogOut size={16} color={colors.textSecondaryCard} />
            <Text style={[styles.signOutText, { fontFamily: bodyFont('medium') }]}>Sair</Text>
          </Pressable>
        </View>

        {/* Identificação do docente */}
        <View style={styles.welcomeBlock}>
          <Text
            style={[
              styles.schoolName,
              { fontFamily: bodyFont('medium'), fontSize: scaleFont(13) },
            ]}
          >
            {user?.school_name ?? 'Escola Municipal ClarIA'}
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

        {/* Lista de turmas */}
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.accentCyan} />
          </View>
        ) : classrooms.length === 0 ? (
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
              Peça à Gestão Escolar para adicionar sua conta a uma turma ativa da EJA.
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
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  signOutBtn: {
    minHeight: 42,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  signOutText: {
    color: colors.textSecondaryCard,
    fontSize: 13,
  },
  welcomeBlock: {
    gap: spacing.xs,
  },
  schoolName: {
    color: colors.textSecondary,
  },
  teacherName: {
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  sectionLabel: {
    color: colors.textSecondary,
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
    color: colors.textSecondaryCard,
    fontSize: 13,
  },
  centerBox: {
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
  },
  emptyCard: {
    gap: spacing.xs,
  },
  emptyTitle: {
    color: colors.textPrimary,
  },
  emptyDesc: {
    color: colors.textSecondaryCard,
    lineHeight: 21,
  },
  classList: {
    gap: spacing.md,
  },
  classCard: {
    minHeight: 124,
    padding: spacing.lg,
    borderRadius: radii.xl,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: spacing.md,
  },
  classCardWaiting: {
    borderColor: colors.statusAmberBorder,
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
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  arrowWrap: {
    width: 38,
    height: 38,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurfaceElevated,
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
    borderTopColor: colors.borderSubtle,
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricText: {
    color: colors.textSecondaryCard,
  },
  waitingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.statusAmberSoft,
    borderWidth: 1,
    borderColor: colors.statusAmberBorder,
  },
  waitingBadgeText: {
    color: colors.statusAmberText,
  },
  noWaitingText: {
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
});
