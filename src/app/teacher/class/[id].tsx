import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Check,
  Plus,
  SlidersHorizontal,
  Unlink,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { Badge } from '@/components/ui/Badge';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { PulseDot } from '@/components/ui/PulseDot';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { accessApi } from '@/features/access/api';
import type { LiveClassSessionResponse, StudentResponse } from '@/features/access/types';
import { useAuth } from '@/features/auth/AuthContext';
import { useClarIATheme } from '@/theme/ThemeContext';
import {
  colors,
  DIFFICULTY_SIGNALS,
  radii,
  spacing,
  touchTargets,
} from '@/theme/tokens';

const POLL_INTERVAL_MS = 2500;

function formatTodayLabel(): string {
  try {
    const formatted = new Intl.DateTimeFormat('pt-BR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(new Date());
    const clean = formatted.replace(/\./g, '');
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  } catch {
    return 'Hoje';
  }
}

export default function TeacherLiveClassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { displayFont, bodyFont, scaleFont } = useClarIATheme();

  const [session, setSession] = useState<LiveClassSessionResponse | null>(null);
  const [selectedPairingId, setSelectedPairingId] = useState<string | null>(null);
  const [instructionAlert, setInstructionAlert] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Bottom Sheet de Dificuldades / Sinais iniciais para a IA
  const [editingStudent, setEditingStudent] = useState<StudentResponse | null>(null);
  const [draftDifficulties, setDraftDifficulties] = useState<string[]>([]);
  const [customSignal, setCustomSignal] = useState('');
  const [savingDifficulties, setSavingDifficulties] = useState(false);

  const todayLabel = useMemo(() => formatTodayLabel(), []);

  const loadLive = useCallback(async () => {
    if (!token || !id) return;
    try {
      const data = await accessApi.getLiveClassroom(id, token);
      setSession(data);
      setError(null);
      // Limpa seleção se o tablet selecionado não estiver mais na fila
      setSelectedPairingId((current) => {
        if (!current) return null;
        return data.waiting_tablets.some((t) => t.pairing_id === current) ? current : null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível sincronizar a turma.');
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => {
    if (!token) {
      router.replace('/teacher/login');
      return;
    }
    const kickoffId = setTimeout(() => {
      void loadLive();
    }, 0);
    const intervalId = setInterval(() => {
      void loadLive();
    }, POLL_INTERVAL_MS);
    return () => {
      clearTimeout(kickoffId);
      clearInterval(intervalId);
    };
  }, [loadLive, token]);

  const selectedTablet =
    session?.waiting_tablets.find((t) => t.pairing_id === selectedPairingId) ?? null;

  const handleSelectTablet = (pairingId: string) => {
    setInstructionAlert(null);
    setSelectedPairingId((prev) => (prev === pairingId ? null : pairingId));
  };

  const handlePairStudent = async (student: StudentResponse) => {
    if (!token || !id || !session) return;
    if (student.paired_code) return;

    if (!selectedTablet) {
      if (session.waiting_tablets.length > 0) {
        setInstructionAlert(
          `Selecione primeiro um número de tablet acima para liberar para ${student.preferred_name}.`
        );
      } else {
        setInstructionAlert('Nenhum tablet está aguardando na sala neste momento.');
      }
      return;
    }

    setBusyStudentId(student.id);
    setInstructionAlert(null);
    try {
      const updated = await accessApi.pairTablet(id, selectedTablet.pairing_id, student.id, token);
      setSession(updated);
      setSelectedPairingId(null);
    } catch (err) {
      setInstructionAlert(
        err instanceof Error ? err.message : 'Não foi possível concluir o pareamento.'
      );
    } finally {
      setBusyStudentId(null);
    }
  };

  const handleUnpairStudent = async (student: StudentResponse) => {
    if (!token || !id) return;
    setBusyStudentId(student.id);
    setInstructionAlert(null);
    try {
      const updated = await accessApi.unpairStudent(id, student.id, token);
      setSession(updated);
    } catch (err) {
      setInstructionAlert(
        err instanceof Error ? err.message : 'Não foi possível desvincular este aluno.'
      );
    } finally {
      setBusyStudentId(null);
    }
  };

  const openDifficultiesSheet = (student: StudentResponse) => {
    setEditingStudent(student);
    setDraftDifficulties(student.difficulties.slice());
    setCustomSignal('');
  };

  const toggleDifficulty = (label: string) => {
    setDraftDifficulties((prev) =>
      prev.some((d) => d.toLowerCase() === label.toLowerCase())
        ? prev.filter((d) => d.toLowerCase() !== label.toLowerCase())
        : [...prev, label]
    );
  };

  const handleAddCustomDifficulty = () => {
    const cleaned = customSignal.trim();
    if (!cleaned) return;
    if (!draftDifficulties.some((d) => d.toLowerCase() === cleaned.toLowerCase())) {
      setDraftDifficulties((prev) => [...prev, cleaned]);
    }
    setCustomSignal('');
  };

  const handleSaveDifficulties = async () => {
    if (!token || !id || !editingStudent) return;
    setSavingDifficulties(true);
    try {
      const updatedStudent = await accessApi.updateStudentDifficulties(
        id,
        editingStudent.id,
        draftDifficulties,
        token
      );
      setSession((prev) =>
        prev
          ? {
              ...prev,
              students: prev.students.map((s) => (s.id === updatedStudent.id ? updatedStudent : s)),
            }
          : prev
      );
      setEditingStudent(null);
    } catch (err) {
      setInstructionAlert(
        err instanceof Error ? err.message : 'Não foi possível salvar as dificuldades.'
      );
    } finally {
      setSavingDifficulties(false);
    }
  };

  const allChipOptions = useMemo(() => {
    const base: string[] = [...DIFFICULTY_SIGNALS];
    for (const extra of draftDifficulties) {
      if (!base.some((b) => b.toLowerCase() === extra.toLowerCase())) {
        base.push(extra);
      }
    }
    return base;
  }, [draftDifficulties]);

  return (
    <ScreenContainer scroll maxWidth={560}>
      <View style={styles.root}>
        {/* Cabeçalho de uma mão */}
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Voltar para minhas turmas"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <ArrowLeft size={18} color={colors.textSecondaryCard} />
            <Text style={[styles.backText, { fontFamily: bodyFont('semibold') }]}>Turmas</Text>
          </Pressable>

          {session ? (
            <Badge
              label={`${session.present_count} / ${session.total_students} ${
                session.present_count === 1 ? 'presente' : 'presentes'
              }`}
              tone={session.present_count > 0 ? 'emerald' : 'neutral'}
              dot={session.present_count > 0}
            />
          ) : null}
        </View>

        {session ? (
          <View style={styles.titleBlock}>
            <Text
              style={[
                styles.classTitle,
                { fontFamily: displayFont('bold'), fontSize: scaleFont(24) },
              ]}
            >
              {session.classroom.name}
            </Text>
            <Text
              style={[
                styles.dateMeta,
                { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
              ]}
            >
              {todayLabel} • Código {session.classroom.code}
            </Text>
          </View>
        ) : null}

        {error ? <ConnectionBanner message={error} onRetry={() => void loadLive()} /> : null}

        {loading && !session ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.accentCyan} />
          </View>
        ) : session ? (
          <>
            {/* BLOCO 1 — TABLETS AGUARDANDO NA SALA */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionEyebrow, { fontFamily: bodyFont('semibold') }]}>
                  TABLETS AGUARDANDO NA SALA
                </Text>
                <View style={styles.liveTag}>
                  <PulseDot tone="emerald" size={6} />
                  <Text style={[styles.liveTagText, { fontFamily: bodyFont('semibold') }]}>
                    Tempo real
                  </Text>
                </View>
              </View>

              {session.waiting_tablets.length === 0 ? (
                <Card style={styles.emptyQueueCard}>
                  <Text
                    style={[
                      styles.emptyQueueText,
                      { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                    ]}
                  >
                    Nenhum tablet aguardando no momento. Quando um aluno abrir o tablet nesta turma, o número aparecerá aqui automaticamente.
                  </Text>
                </Card>
              ) : (
                <View style={styles.chipsWrap}>
                  {session.waiting_tablets.map((tablet) => {
                    const isSelected = selectedPairingId === tablet.pairing_id;
                    return (
                      <Pressable
                        key={tablet.pairing_id}
                        onPress={() => handleSelectTablet(tablet.pairing_id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={`Tablet ${tablet.code}. ${
                          isSelected ? 'Selecionado.' : 'Toque para selecionar.'
                        }`}
                        style={({ pressed }) => [
                          styles.waitingChip,
                          isSelected && styles.waitingChipSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View
                          style={[
                            styles.waitingChipDot,
                            isSelected && styles.waitingChipDotSelected,
                          ]}
                        />
                        <Text
                          style={[
                            styles.waitingChipCode,
                            isSelected && styles.waitingChipCodeSelected,
                            { fontFamily: displayFont('bold') },
                          ]}
                        >
                          {tablet.code}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* Barra de instrução contextual */}
              {selectedTablet ? (
                <View style={styles.instructionBar} accessibilityLiveRegion="polite">
                  <Text
                    style={[
                      styles.instructionText,
                      { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
                    ]}
                  >
                    Toque no nome do aluno para liberar o tablet {selectedTablet.code}
                  </Text>
                  <Pressable
                    onPress={() => setSelectedPairingId(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Cancelar seleção do tablet"
                    style={({ pressed }) => [styles.cancelChipBtn, pressed && styles.pressed]}
                  >
                    <Text style={[styles.cancelChipText, { fontFamily: bodyFont('semibold') }]}>
                      Cancelar
                    </Text>
                  </Pressable>
                </View>
              ) : instructionAlert ? (
                <View style={styles.instructionBarAmber} accessibilityLiveRegion="polite">
                  <Text
                    style={[
                      styles.instructionTextAmber,
                      { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
                    ]}
                  >
                    {instructionAlert}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* BLOCO 2 — ALUNOS MATRICULADOS NA TURMA */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionEyebrow, { fontFamily: bodyFont('semibold') }]}>
                  ALUNOS MATRICULADOS ({session.total_students})
                </Text>
                <Text style={[styles.rosterHint, { fontFamily: bodyFont('regular') }]}>
                  {selectedTablet
                    ? `Liberando tablet ${selectedTablet.code}`
                    : 'Toque em Sinais IA para editar dificuldades'}
                </Text>
              </View>

              <View style={styles.rosterList}>
                {session.students.map((student) => {
                  const isPaired = Boolean(student.paired_code);
                  const isBusy = busyStudentId === student.id;
                  const readyToPair = Boolean(selectedTablet && !isPaired);

                  return (
                    <View
                      key={student.id}
                      style={[
                        styles.studentCard,
                        readyToPair && styles.studentCardReady,
                        isPaired && styles.studentCardPaired,
                      ]}
                    >
                      {/* Área principal de toque (para liberar tablet quando não pareado) */}
                      <Pressable
                        onPress={() => {
                          if (!isPaired) {
                            void handlePairStudent(student);
                          }
                        }}
                        disabled={isPaired || isBusy}
                        accessibilityRole={isPaired ? 'text' : 'button'}
                        accessibilityLabel={
                          isPaired
                            ? `${student.preferred_name}, presente no tablet ${student.paired_code}`
                            : selectedTablet
                              ? `Vincular ${student.preferred_name} ao tablet ${selectedTablet.code}`
                              : `${student.preferred_name}, ${student.age_group}`
                        }
                        style={({ pressed }) => [
                          styles.studentMainPress,
                          pressed && !isPaired && styles.pressed,
                        ]}
                      >
                        <View style={styles.studentTopRow}>
                          <Text
                            style={[
                              styles.studentName,
                              { fontFamily: displayFont('bold'), fontSize: scaleFont(18) },
                            ]}
                          >
                            {student.preferred_name}
                          </Text>

                          {isPaired ? (
                            <Badge
                              label={`Presente • Tablet ${student.paired_code}`}
                              tone="emerald"
                              dot
                            />
                          ) : (
                            <Badge
                              label={student.calibrated ? 'Calibrado' : '1º acesso'}
                              tone={student.calibrated ? 'emerald' : 'amber'}
                            />
                          )}
                        </View>

                        <View style={styles.tagsRow}>
                          <View style={styles.metaTag}>
                            <Text style={[styles.metaTagText, { fontFamily: bodyFont('medium') }]}>
                              {student.age_group}
                            </Text>
                          </View>
                          {student.difficulties.map((tag) => (
                            <View key={tag} style={styles.metaTag}>
                              <Text
                                style={[styles.metaTagText, { fontFamily: bodyFont('medium') }]}
                              >
                                {tag}
                              </Text>
                            </View>
                          ))}
                          {student.difficulties.length === 0 ? (
                            <Text style={[styles.noDiffHint, { fontFamily: bodyFont('regular') }]}>
                              Sem dificuldades registradas
                            </Text>
                          ) : null}
                        </View>
                      </Pressable>

                      {/* Rodapé de ações do aluno */}
                      <View style={styles.studentFooter}>
                        <Pressable
                          onPress={() => openDifficultiesSheet(student)}
                          accessibilityRole="button"
                          accessibilityLabel={`Editar dificuldades de ${student.preferred_name}`}
                          style={({ pressed }) => [styles.diffBtn, pressed && styles.pressed]}
                        >
                          <SlidersHorizontal size={14} color={colors.textSecondaryCard} />
                          <Text style={[styles.diffBtnText, { fontFamily: bodyFont('semibold') }]}>
                            Sinais IA / Dificuldades
                          </Text>
                        </Pressable>

                        {isPaired ? (
                          <Pressable
                            onPress={() => void handleUnpairStudent(student)}
                            disabled={isBusy}
                            accessibilityRole="button"
                            accessibilityLabel={`Desvincular ${student.preferred_name} do tablet ${student.paired_code}`}
                            style={({ pressed }) => [styles.unlinkBtn, pressed && styles.pressed]}
                          >
                            <Unlink size={14} color={colors.statusAmberText} />
                            <Text
                              style={[styles.unlinkBtnText, { fontFamily: bodyFont('semibold') }]}
                            >
                              {isBusy ? 'Liberando...' : 'Desvincular'}
                            </Text>
                          </Pressable>
                        ) : readyToPair ? (
                          <Pressable
                            onPress={() => void handlePairStudent(student)}
                            disabled={isBusy}
                            style={({ pressed }) => [styles.pairCueBtn, pressed && styles.pressed]}
                          >
                            <Text
                              style={[styles.pairCueText, { fontFamily: bodyFont('bold') }]}
                            >
                              {isBusy ? 'Liberando...' : `Liberar ${selectedTablet?.code} →`}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </>
        ) : null}
      </View>

      {/* BOTTOM SHEET — ADICIONAR / EDITAR DIFICULDADES DO ALUNO */}
      <BottomSheet
        visible={Boolean(editingStudent)}
        title={
          editingStudent
            ? `Dificuldades • ${editingStudent.preferred_name}`
            : 'Dificuldades do aluno'
        }
        subtitle="Estes sinais ajudam a ClarIA a adaptar fonte, voz e ritmo desde o primeiro toque."
        onClose={() => setEditingStudent(null)}
      >
        <View style={styles.signalGrid}>
          {allChipOptions.map((signal) => {
            const active = draftDifficulties.some(
              (d) => d.toLowerCase() === signal.toLowerCase()
            );
            return (
              <Pressable
                key={signal}
                onPress={() => toggleDifficulty(signal)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                style={({ pressed }) => [
                  styles.signalChip,
                  active && styles.signalChipActive,
                  pressed && styles.pressed,
                ]}
              >
                {active ? <Check size={14} color={colors.accentCyan} /> : null}
                <Text
                  style={[
                    styles.signalChipText,
                    active && styles.signalChipTextActive,
                    { fontFamily: bodyFont('semibold') },
                  ]}
                >
                  {signal}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.customRow}>
          <View style={styles.customInputWrap}>
            <Input
              label="Adicionar outro sinal pedagógico"
              helperTag="Opcional"
              value={customSignal}
              onChangeText={setCustomSignal}
              placeholder="Ex.: Sensibilidade a brilho"
              returnKeyType="done"
              onSubmitEditing={handleAddCustomDifficulty}
            />
          </View>
          <Pressable
            onPress={handleAddCustomDifficulty}
            accessibilityRole="button"
            accessibilityLabel="Adicionar sinal personalizado"
            style={({ pressed }) => [styles.addCustomBtn, pressed && styles.pressed]}
          >
            <Plus size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        <Button
          label="Salvar sinais do aluno"
          onPress={() => void handleSaveDifficulties()}
          loading={savingDifficulties}
          size="student"
          fullWidth
        />
      </BottomSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: touchTargets.teacher,
  },
  backBtn: {
    minHeight: touchTargets.teacher,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backText: {
    color: colors.textSecondaryCard,
    fontSize: 14,
  },
  titleBlock: {
    gap: 4,
  },
  classTitle: {
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  dateMeta: {
    color: colors.textSecondary,
  },
  centerBox: {
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionEyebrow: {
    color: colors.textSecondary,
    fontSize: 12,
    letterSpacing: 1,
  },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  liveTagText: {
    color: colors.statusEmeraldText,
    fontSize: 12,
  },
  rosterHint: {
    color: colors.textSecondary,
    fontSize: 12,
    flexShrink: 1,
    textAlign: 'right',
  },
  emptyQueueCard: {
    padding: spacing.md,
  },
  emptyQueueText: {
    color: colors.textSecondaryCard,
    lineHeight: 21,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  waitingChip: {
    minWidth: 84,
    minHeight: 54,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.bgSurface,
    borderWidth: 1.5,
    borderColor: colors.borderMedium,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  waitingChipSelected: {
    backgroundColor: colors.accentCyanSoft,
    borderColor: colors.accentCyan,
  },
  waitingChipDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: colors.statusAmber,
  },
  waitingChipDotSelected: {
    backgroundColor: colors.accentCyan,
  },
  waitingChipCode: {
    color: colors.textPrimary,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  waitingChipCodeSelected: {
    color: colors.accentCyan,
  },
  instructionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.accentCyanSoft,
    borderWidth: 1,
    borderColor: colors.accentCyanBorder,
  },
  instructionText: {
    flex: 1,
    color: colors.textPrimary,
    lineHeight: 20,
  },
  cancelChipBtn: {
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
  },
  cancelChipText: {
    color: colors.accentCyan,
    fontSize: 13,
  },
  instructionBarAmber: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.statusAmberSoft,
    borderWidth: 1,
    borderColor: colors.statusAmberBorder,
  },
  instructionTextAmber: {
    color: colors.statusAmberText,
    lineHeight: 20,
  },
  rosterList: {
    gap: spacing.sm + 2,
  },
  studentCard: {
    backgroundColor: colors.bgSurface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  studentCardReady: {
    borderColor: colors.accentCyanBorder,
  },
  studentCardPaired: {
    borderColor: colors.statusEmeraldBorder,
  },
  studentMainPress: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  studentTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  studentName: {
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  metaTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  metaTagText: {
    color: colors.textSecondaryCard,
    fontSize: 12,
  },
  noDiffHint: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  studentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    backgroundColor: colors.bgSurfaceSubtle,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  diffBtn: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.xs,
  },
  diffBtnText: {
    color: colors.textSecondaryCard,
    fontSize: 13,
  },
  unlinkBtn: {
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unlinkBtnText: {
    color: colors.statusAmberText,
    fontSize: 13,
  },
  pairCueBtn: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.accentCyan,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pairCueText: {
    color: colors.accentInk,
    fontSize: 13,
  },
  signalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  signalChip: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurfaceSubtle,
    borderWidth: 1,
    borderColor: colors.borderMedium,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  signalChipActive: {
    backgroundColor: colors.accentCyanSoft,
    borderColor: colors.accentCyan,
  },
  signalChipText: {
    color: colors.textSecondaryCard,
    fontSize: 14,
  },
  signalChipTextActive: {
    color: colors.accentCyan,
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  customInputWrap: {
    flex: 1,
  },
  addCustomBtn: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.bgSurfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderMedium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.84,
  },
});
