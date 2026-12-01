import { router, useFocusEffect } from 'expo-router';
import {
  Check,
  LogOut,
  Plus,
  SlidersHorizontal,
  UserPlus,
  Users,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { Badge } from '@/components/ui/Badge';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { Input } from '@/components/ui/Input';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { accessApi } from '@/features/access/api';
import type {
  AdminClassroomDetail,
  AdminOverviewResponse,
  AgeGroup,
  ClassroomShift,
} from '@/features/access/types';
import { useAuth } from '@/features/auth/AuthContext';
import { formatShiftLabel } from '@/features/student/utils';
import { ApiError } from '@/services/apiClient';
import { useClarIATheme } from '@/theme/ThemeContext';
import {
  AGE_GROUPS,
  CLASSROOM_SHIFTS,
  DIFFICULTY_SIGNALS,
  radii,
  spacing,
  touchTargets,
  type ColorPalette,
} from '@/theme/tokens';

type AdminTab = 'classrooms' | 'students' | 'teachers';

export default function AdminDashboardScreen() {
  const { token, user, isLoading: authLoading, signOut, handleUnauthorized } = useAuth();
  const { colors, displayFont, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('classrooms');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);

  const [classSheetOpen, setClassSheetOpen] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassCode, setNewClassCode] = useState('');
  const [newClassShift, setNewClassShift] = useState<ClassroomShift>('noite');
  const [newClassTeachers, setNewClassTeachers] = useState<string[]>([]);
  const [classFormError, setClassFormError] = useState<string | null>(null);
  const [savingClass, setSavingClass] = useState(false);

  const [assignClassroom, setAssignClassroom] = useState<AdminClassroomDetail | null>(null);
  const [assignTeacherIds, setAssignTeacherIds] = useState<string[]>([]);
  const [savingAssign, setSavingAssign] = useState(false);

  const [studentSheetOpen, setStudentSheetOpen] = useState(false);
  const [enrollClassId, setEnrollClassId] = useState<string>('');
  const [preferredName, setPreferredName] = useState('');
  const [fullName, setFullName] = useState('');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('30–59');
  const [difficulties, setDifficulties] = useState<string[]>([]);
  const [studentFormError, setStudentFormError] = useState<string | null>(null);
  const [savingStudent, setSavingStudent] = useState(false);

  const [teacherSheetOpen, setTeacherSheetOpen] = useState(false);
  const [teacherName, setTeacherName] = useState('');
  const [teacherEmail, setTeacherEmail] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('');
  const [teacherFormError, setTeacherFormError] = useState<string | null>(null);
  const [savingTeacher, setSavingTeacher] = useState(false);

  const loadOverview = useCallback(async () => {
    if (authLoading || signingOutRef.current) return;
    if (!token || user?.role !== 'admin') {
      router.replace('/admin/login');
      return;
    }
    try {
      const data = await accessApi.getAdminOverview(token);
      if (signingOutRef.current) return;
      setOverview(data);
      setError(null);
      setSelectedClassFilter((current) => {
        if (current && data.classrooms.some((c) => c.id === current)) return current;
        return data.classrooms[0]?.id ?? null;
      });
    } catch (err) {
      if (signingOutRef.current) return;
      if (err instanceof ApiError && err.status === 401) {
        await handleUnauthorized(err.message);
        router.replace('/admin/login');
        return;
      }
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os dados da escola.');
    } finally {
      if (!signingOutRef.current) {
        setLoading(false);
      }
    }
  }, [authLoading, handleUnauthorized, token, user?.role]);

  useFocusEffect(
    useCallback(() => {
      if (signingOutRef.current) return;
      void loadOverview();
    }, [loadOverview])
  );

  const selectedClassroom = useMemo(
    () => overview?.classrooms.find((c) => c.id === selectedClassFilter) ?? null,
    [overview, selectedClassFilter]
  );

  const handleSignOut = async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    setSettingsOpen(false);
    setClassSheetOpen(false);
    setStudentSheetOpen(false);
    setTeacherSheetOpen(false);
    setAssignClassroom(null);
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

  const openNewClassSheet = () => {
    setNewClassName('');
    setNewClassCode('');
    setNewClassShift('noite');
    setNewClassTeachers([]);
    setClassFormError(null);
    setClassSheetOpen(true);
  };

  const handleCreateClassroom = async () => {
    if (!token) return;
    if (!newClassName.trim() || !newClassCode.trim()) {
      setClassFormError('Informe o nome e o código curto da turma (ex.: 2A-M ou EJA-A).');
      return;
    }
    setSavingClass(true);
    setClassFormError(null);
    try {
      const created = await accessApi.createClassroom(
        {
          name: newClassName.trim(),
          code: newClassCode.trim().toUpperCase(),
          shift: newClassShift,
          teacher_ids: newClassTeachers,
        },
        token
      );
      setClassSheetOpen(false);
      setNotice(`Turma "${created.name}" criada com sucesso.`);
      await loadOverview();
    } catch (err) {
      setClassFormError(err instanceof Error ? err.message : 'Não foi possível criar a turma.');
    } finally {
      setSavingClass(false);
    }
  };

  const openAssignSheet = (classroom: AdminClassroomDetail) => {
    setAssignClassroom(classroom);
    setAssignTeacherIds(classroom.teachers.map((t) => t.id));
  };

  const handleSaveAssignedTeachers = async () => {
    if (!token || !assignClassroom) return;
    setSavingAssign(true);
    try {
      await accessApi.updateClassroomTeachers(assignClassroom.id, assignTeacherIds, token);
      setNotice(`Professores da turma "${assignClassroom.name}" atualizados.`);
      setAssignClassroom(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar os vínculos.');
    } finally {
      setSavingAssign(false);
    }
  };

  const openEnrollSheet = (classroomId?: string) => {
    setEnrollClassId(classroomId ?? selectedClassFilter ?? overview?.classrooms[0]?.id ?? '');
    setPreferredName('');
    setFullName('');
    setAgeGroup('30–59');
    setDifficulties([]);
    setStudentFormError(null);
    setStudentSheetOpen(true);
  };

  const handleEnrollStudent = async () => {
    if (!token) return;
    if (!enrollClassId) {
      setStudentFormError('Crie ou selecione uma turma antes de matricular.');
      return;
    }
    if (!preferredName.trim()) {
      setStudentFormError('Informe como a ClarIA deve chamar este estudante.');
      return;
    }

    setSavingStudent(true);
    setStudentFormError(null);
    try {
      const created = await accessApi.enrollStudent(
        enrollClassId,
        {
          preferred_name: preferredName.trim(),
          full_name: fullName.trim() || null,
          age_group: ageGroup,
          difficulties,
        },
        token
      );
      setStudentSheetOpen(false);
      setSelectedClassFilter(enrollClassId);
      setNotice(`${created.preferred_name} matriculado(a) na turma.`);
      await loadOverview();
    } catch (err) {
      setStudentFormError(err instanceof Error ? err.message : 'Não foi possível matricular.');
    } finally {
      setSavingStudent(false);
    }
  };

  const openNewTeacherSheet = () => {
    setTeacherName('');
    setTeacherEmail('');
    setTeacherPassword('');
    setTeacherFormError(null);
    setTeacherSheetOpen(true);
  };

  const handleCreateTeacher = async () => {
    if (!token) return;
    if (!teacherName.trim() || !teacherEmail.trim() || teacherPassword.length < 6) {
      setTeacherFormError('Preencha nome, e-mail válido e senha com ao menos 6 caracteres.');
      return;
    }
    setSavingTeacher(true);
    setTeacherFormError(null);
    try {
      const created = await accessApi.createTeacher(
        {
          name: teacherName.trim(),
          email: teacherEmail.trim(),
          password: teacherPassword,
        },
        token
      );
      setTeacherSheetOpen(false);
      setNotice(`Professor(a) ${created.name} cadastrado(a).`);
      await loadOverview();
    } catch (err) {
      setTeacherFormError(
        err instanceof Error ? err.message : 'Não foi possível cadastrar o professor.'
      );
    } finally {
      setSavingTeacher(false);
    }
  };

  const toggleIdInList = (list: string[], id: string): string[] =>
    list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

  if (authLoading || (loading && !overview)) {
    return (
      <ClarIALoadingScreen
        message="Carregando painel escolar..."
        subtitle="Sincronizando turmas, alunos e professores"
      />
    );
  }

  return (
    <ScreenContainer scroll maxWidth={720}>
      <View style={styles.root}>
        <View style={styles.topBar}>
          <View style={styles.brandGroup}>
            <BrandWordmark size="md" />
            <Badge label="Gestão Escolar" tone="cyan" />
          </View>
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
              accessibilityLabel="Sair da gestão escolar"
              style={({ pressed }) => [styles.topBtn, pressed && styles.pressed]}
            >
              <LogOut size={15} color={colors.textSecondaryCard} />
              <Text style={[styles.topBtnText, { fontFamily: bodyFont('medium') }]}>Sair</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.titleBlock}>
          <Text
            style={[
              styles.schoolTitle,
              { fontFamily: displayFont('bold'), fontSize: scaleFont(24) },
            ]}
          >
            {overview?.school_name ?? user?.school_name ?? 'Gestão Escolar'}
          </Text>
          <Text
            style={[
              styles.managerSub,
              { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
            ]}
          >
            Responsável: {user?.name ?? 'Gestor'}
          </Text>
        </View>

        {error ? <ConnectionBanner message={error} onRetry={() => void loadOverview()} /> : null}

        {notice ? (
          <View style={styles.noticeBar} accessibilityLiveRegion="polite">
            <Check size={16} color={colors.statusEmeraldText} />
            <Text style={[styles.noticeText, { fontFamily: bodyFont('medium') }]}>{notice}</Text>
          </View>
        ) : null}

        {overview ? (
          <>
            <View style={styles.statsRow}>
              <Card style={styles.statCard}>
                <Text style={[styles.statValue, { fontFamily: displayFont('bold') }]}>
                  {overview.total_classrooms}
                </Text>
                <Text style={[styles.statLabel, { fontFamily: bodyFont('medium') }]}>Turmas</Text>
              </Card>
              <Card style={styles.statCard}>
                <Text style={[styles.statValue, { fontFamily: displayFont('bold') }]}>
                  {overview.total_students}
                </Text>
                <Text style={[styles.statLabel, { fontFamily: bodyFont('medium') }]}>Alunos</Text>
              </Card>
              <Card style={styles.statCard}>
                <Text style={[styles.statValue, { fontFamily: displayFont('bold') }]}>
                  {overview.total_teachers}
                </Text>
                <Text style={[styles.statLabel, { fontFamily: bodyFont('medium') }]}>
                  Professores
                </Text>
              </Card>
            </View>

            <View style={styles.segmented} role="tablist">
              {(
                [
                  { id: 'classrooms', label: 'Turmas' },
                  { id: 'students', label: 'Alunos' },
                  { id: 'teachers', label: 'Professores' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => {
                      setActiveTab(tab.id);
                      setNotice(null);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        active && styles.segmentTextActive,
                        { fontFamily: bodyFont('semibold') },
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {activeTab === 'classrooms' ? (
              <View style={styles.tabSection}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionEyebrow, { fontFamily: bodyFont('semibold') }]}>
                    TURMAS DA ESCOLA
                  </Text>
                  <Button
                    label="Nova turma"
                    onPress={openNewClassSheet}
                    size="teacher"
                    leftIcon={<Plus size={16} color={colors.accentInk} />}
                    style={styles.compactCta}
                  />
                </View>

                <View style={styles.list}>
                  {overview.classrooms.map((room) => (
                    <Card key={room.id} style={styles.itemCard}>
                      <View style={styles.itemTop}>
                        <View style={styles.itemTitleWrap}>
                          <View style={styles.inlineBadges}>
                            <Badge label={room.code} tone="cyan" />
                            <Badge label={formatShiftLabel(room.shift)} tone="neutral" />
                          </View>
                          <Text
                            style={[
                              styles.itemTitle,
                              { fontFamily: displayFont('bold'), fontSize: scaleFont(18) },
                            ]}
                          >
                            {room.name}
                          </Text>
                        </View>
                        <Badge
                          label={`${room.total_students} ${
                            room.total_students === 1 ? 'aluno' : 'alunos'
                          }`}
                          tone="neutral"
                        />
                      </View>

                      <Text style={[styles.itemMeta, { fontFamily: bodyFont('regular') }]}>
                        Professores:{' '}
                        {room.teachers.length > 0
                          ? room.teachers.map((t) => t.name).join(', ')
                          : 'Nenhum professor atribuído'}
                      </Text>

                      <View style={styles.itemActions}>
                        <Button
                          label="Vincular professores"
                          variant="surface"
                          onPress={() => openAssignSheet(room)}
                          leftIcon={<Users size={15} color={colors.textPrimary} />}
                          style={styles.smallBtn}
                        />
                        <Button
                          label="+ Aluno"
                          variant="outlineCyan"
                          onPress={() => openEnrollSheet(room.id)}
                          leftIcon={<UserPlus size={15} color={colors.accentCyan} />}
                          style={styles.smallBtn}
                        />
                      </View>
                    </Card>
                  ))}
                </View>
              </View>
            ) : null}

            {activeTab === 'students' ? (
              <View style={styles.tabSection}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionEyebrow, { fontFamily: bodyFont('semibold') }]}>
                    MATRÍCULAS POR TURMA
                  </Text>
                  <Button
                    label="Matricular aluno"
                    onPress={() => openEnrollSheet()}
                    size="teacher"
                    leftIcon={<Plus size={16} color={colors.accentInk} />}
                    style={styles.compactCta}
                  />
                </View>

                <View style={styles.chipRow}>
                  {overview.classrooms.map((room) => {
                    const active = room.id === selectedClassFilter;
                    return (
                      <Pressable
                        key={room.id}
                        onPress={() => setSelectedClassFilter(room.id)}
                        style={[styles.filterChip, active && styles.filterChipActive]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            active && styles.filterChipTextActive,
                            { fontFamily: bodyFont('semibold') },
                          ]}
                        >
                          {room.code} • {room.students.length}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {selectedClassroom ? (
                  <View style={styles.list}>
                    {selectedClassroom.students.length === 0 ? (
                      <Card style={styles.itemCard}>
                        <Text style={[styles.itemMeta, { fontFamily: bodyFont('regular') }]}>
                          Nenhum aluno matriculado ainda em {selectedClassroom.name}.
                        </Text>
                      </Card>
                    ) : (
                      selectedClassroom.students.map((student) => (
                        <Card key={student.id} style={styles.itemCard}>
                          <View style={styles.itemTop}>
                            <View style={styles.itemTitleWrap}>
                              <Text
                                style={[
                                  styles.itemTitle,
                                  { fontFamily: displayFont('bold'), fontSize: scaleFont(17) },
                                ]}
                              >
                                {student.preferred_name}
                              </Text>
                              {student.full_name ? (
                                <Text
                                  style={[styles.itemMeta, { fontFamily: bodyFont('regular') }]}
                                >
                                  {student.full_name}
                                </Text>
                              ) : null}
                            </View>
                            <Badge
                              label={student.calibrated ? 'Calibrado' : '1º acesso'}
                              tone={student.calibrated ? 'emerald' : 'amber'}
                            />
                          </View>

                          <View style={styles.chipRow}>
                            <Badge label={student.age_group} tone="neutral" />
                            {student.difficulties.map((tag) => (
                              <Badge key={tag} label={tag} tone="neutral" />
                            ))}
                          </View>
                        </Card>
                      ))
                    )}
                  </View>
                ) : null}
              </View>
            ) : null}

            {activeTab === 'teachers' ? (
              <View style={styles.tabSection}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionEyebrow, { fontFamily: bodyFont('semibold') }]}>
                    CORPO DOCENTE
                  </Text>
                  <Button
                    label="Novo professor"
                    onPress={openNewTeacherSheet}
                    size="teacher"
                    leftIcon={<Plus size={16} color={colors.accentInk} />}
                    style={styles.compactCta}
                  />
                </View>

                <View style={styles.list}>
                  {overview.teachers.map((teacher) => {
                    const assignedClasses = overview.classrooms.filter((c) =>
                      c.teachers.some((t) => t.id === teacher.id)
                    );
                    return (
                      <Card key={teacher.id} style={styles.itemCard}>
                        <View style={styles.itemTop}>
                          <View style={styles.itemTitleWrap}>
                            <Text
                              style={[
                                styles.itemTitle,
                                { fontFamily: displayFont('bold'), fontSize: scaleFont(17) },
                              ]}
                            >
                              {teacher.name}
                            </Text>
                            <Text style={[styles.itemMeta, { fontFamily: bodyFont('regular') }]}>
                              {teacher.email}
                            </Text>
                          </View>
                          <Badge
                            label={`${assignedClasses.length} ${
                              assignedClasses.length === 1 ? 'turma' : 'turmas'
                            }`}
                            tone="cyan"
                          />
                        </View>
                        {assignedClasses.length > 0 ? (
                          <View style={styles.chipRow}>
                            {assignedClasses.map((c) => (
                              <Badge key={c.id} label={c.name} tone="neutral" />
                            ))}
                          </View>
                        ) : null}
                      </Card>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      {/* AJUSTES DE TEMA */}
      <BottomSheet
        visible={settingsOpen}
        title="Ajustes"
        subtitle="Alterne entre o tema escuro e o tema claro de alto contraste."
        onClose={() => setSettingsOpen(false)}
      >
        <Text style={[styles.fieldLabel, { fontFamily: bodyFont('semibold') }]}>Tema da tela</Text>
        <ThemeToggle size="teacher" />
      </BottomSheet>

      <BottomSheet
        visible={classSheetOpen}
        title="Nova turma"
        subtitle="Cadastre a turma e selecione quais professores terão acesso."
        onClose={() => setClassSheetOpen(false)}
      >
        <Input
          label="Nome da turma"
          helperTag="Obrigatório"
          value={newClassName}
          onChangeText={setNewClassName}
          placeholder="Ex.: 2º Ano A ou EJA — Turma A"
        />
        <Input
          label="Código curto"
          helperTag="Obrigatório"
          value={newClassCode}
          onChangeText={setNewClassCode}
          placeholder="Ex.: 2A-M ou EJA-A"
          autoCapitalize="characters"
        />

        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { fontFamily: bodyFont('semibold') }]}>Turno</Text>
          <View style={styles.chipRow}>
            {CLASSROOM_SHIFTS.map((shift) => {
              const active = newClassShift === shift.value;
              return (
                <Pressable
                  key={shift.value}
                  onPress={() => setNewClassShift(shift.value)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      active && styles.filterChipTextActive,
                      { fontFamily: bodyFont('semibold') },
                    ]}
                  >
                    {shift.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {overview && overview.teachers.length > 0 ? (
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { fontFamily: bodyFont('semibold') }]}>
              Professores vinculados
            </Text>
            <View style={styles.chipRow}>
              {overview.teachers.map((t) => {
                const selected = newClassTeachers.includes(t.id);
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => setNewClassTeachers((prev) => toggleIdInList(prev, t.id))}
                    style={[styles.filterChip, selected && styles.filterChipActive]}
                  >
                    {selected ? <Check size={14} color={colors.accentCyan} /> : null}
                    <Text
                      style={[
                        styles.filterChipText,
                        selected && styles.filterChipTextActive,
                        { fontFamily: bodyFont('semibold') },
                      ]}
                    >
                      {t.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {classFormError ? (
          <Text style={[styles.amberWarning, { fontFamily: bodyFont('medium') }]}>
            {classFormError}
          </Text>
        ) : null}

        <Button
          label="Criar turma"
          onPress={() => void handleCreateClassroom()}
          loading={savingClass}
          size="student"
          fullWidth
        />
      </BottomSheet>

      <BottomSheet
        visible={Boolean(assignClassroom)}
        title={assignClassroom ? `Professores • ${assignClassroom.code}` : 'Professores'}
        subtitle="Selecione os docentes autorizados a acessar a chamada desta turma."
        onClose={() => setAssignClassroom(null)}
      >
        <View style={styles.list}>
          {overview?.teachers.map((teacher) => {
            const selected = assignTeacherIds.includes(teacher.id);
            return (
              <Pressable
                key={teacher.id}
                onPress={() => setAssignTeacherIds((prev) => toggleIdInList(prev, teacher.id))}
                style={[styles.assignRow, selected && styles.assignRowSelected]}
              >
                <View style={styles.itemTitleWrap}>
                  <Text style={[styles.itemTitle, { fontFamily: bodyFont('semibold') }]}>
                    {teacher.name}
                  </Text>
                  <Text style={[styles.itemMeta, { fontFamily: bodyFont('regular') }]}>
                    {teacher.email}
                  </Text>
                </View>
                <View style={[styles.checkBox, selected && styles.checkBoxSelected]}>
                  {selected ? <Check size={14} color={colors.accentInk} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Button
          label="Salvar vínculos"
          onPress={() => void handleSaveAssignedTeachers()}
          loading={savingAssign}
          size="student"
          fullWidth
        />
      </BottomSheet>

      <BottomSheet
        visible={studentSheetOpen}
        title="Matricular aluno"
        subtitle="O aluno ficará disponível imediatamente na turma do professor."
        onClose={() => setStudentSheetOpen(false)}
      >
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { fontFamily: bodyFont('semibold') }]}>Turma</Text>
          <View style={styles.chipRow}>
            {overview?.classrooms.map((room) => {
              const active = enrollClassId === room.id;
              return (
                <Pressable
                  key={room.id}
                  onPress={() => setEnrollClassId(room.id)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      active && styles.filterChipTextActive,
                      { fontFamily: bodyFont('semibold') },
                    ]}
                  >
                    {room.code}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Input
          label="Como a ClarIA deve chamar?"
          helperTag="Obrigatório"
          value={preferredName}
          onChangeText={setPreferredName}
          placeholder="Ex.: Seu Antônio"
        />

        <Input
          label="Nome completo"
          helperTag="Opcional"
          value={fullName}
          onChangeText={setFullName}
          placeholder="Ex.: Antônio Ferreira da Silva"
        />

        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { fontFamily: bodyFont('semibold') }]}>
            Faixa etária
          </Text>
          <View style={styles.chipRow}>
            {AGE_GROUPS.map((group) => {
              const active = ageGroup === group;
              return (
                <Pressable
                  key={group}
                  onPress={() => setAgeGroup(group)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      active && styles.filterChipTextActive,
                      { fontFamily: bodyFont('semibold') },
                    ]}
                  >
                    {group}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { fontFamily: bodyFont('semibold') }]}>
            Sinais iniciais / dificuldades (opcional)
          </Text>
          <View style={styles.chipRow}>
            {DIFFICULTY_SIGNALS.map((signal) => {
              const active = difficulties.includes(signal);
              return (
                <Pressable
                  key={signal}
                  onPress={() => setDifficulties((prev) => toggleIdInList(prev, signal))}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  {active ? <Check size={14} color={colors.accentCyan} /> : null}
                  <Text
                    style={[
                      styles.filterChipText,
                      active && styles.filterChipTextActive,
                      { fontFamily: bodyFont('semibold') },
                    ]}
                  >
                    {signal}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {studentFormError ? (
          <Text style={[styles.amberWarning, { fontFamily: bodyFont('medium') }]}>
            {studentFormError}
          </Text>
        ) : null}

        <Button
          label="Salvar matrícula"
          onPress={() => void handleEnrollStudent()}
          loading={savingStudent}
          size="student"
          fullWidth
        />
      </BottomSheet>

      <BottomSheet
        visible={teacherSheetOpen}
        title="Cadastrar professor"
        subtitle="Crie o login do docente para vinculá-lo às turmas da escola."
        onClose={() => setTeacherSheetOpen(false)}
      >
        <Input
          label="Nome do professor"
          helperTag="Obrigatório"
          value={teacherName}
          onChangeText={setTeacherName}
          placeholder="Ex.: Prof. Helena Souza"
        />
        <Input
          label="E-mail institucional"
          helperTag="Obrigatório"
          value={teacherEmail}
          onChangeText={setTeacherEmail}
          placeholder="helena@claria.edu.br"
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <Input
          label="Senha inicial"
          helperTag="Obrigatório"
          value={teacherPassword}
          onChangeText={setTeacherPassword}
          placeholder="Mínimo de 6 caracteres"
          secureTextEntry
          autoCapitalize="none"
          warningMessage={teacherFormError}
        />

        <Button
          label="Cadastrar professor"
          onPress={() => void handleCreateTeacher()}
          loading={savingTeacher}
          size="student"
          fullWidth
        />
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
      flexWrap: 'wrap',
      gap: spacing.sm,
      minHeight: touchTargets.teacher,
    },
    brandGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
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
    titleBlock: {
      gap: 4,
    },
    schoolTitle: {
      color: c.textPrimary,
      letterSpacing: -0.4,
    },
    managerSub: {
      color: c.textSecondary,
    },
    noticeBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      backgroundColor: c.statusEmeraldSoft,
      borderWidth: 1,
      borderColor: c.statusEmeraldBorder,
    },
    noticeText: {
      flex: 1,
      color: c.statusEmeraldText,
      fontSize: 14,
    },
    statsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    statCard: {
      flex: 1,
      padding: spacing.md,
      gap: 2,
    },
    statValue: {
      color: c.textPrimary,
      fontSize: 26,
      fontVariant: ['tabular-nums'],
    },
    statLabel: {
      color: c.textSecondaryCard,
      fontSize: 13,
    },
    segmented: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: radii.md,
      backgroundColor: c.bgSurfaceSubtle,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      minHeight: 44,
      borderRadius: radii.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentBtnActive: {
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderMedium,
    },
    segmentText: {
      color: c.textSecondary,
      fontSize: 14,
    },
    segmentTextActive: {
      color: c.textPrimary,
    },
    tabSection: {
      gap: spacing.md,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    sectionEyebrow: {
      color: c.textSecondary,
      fontSize: 12,
      letterSpacing: 1,
    },
    compactCta: {
      minHeight: 44,
      paddingHorizontal: spacing.md,
    },
    list: {
      gap: spacing.sm + 2,
    },
    itemCard: {
      padding: spacing.md,
      gap: spacing.sm,
    },
    itemTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    itemTitleWrap: {
      flex: 1,
      gap: 4,
    },
    inlineBadges: {
      flexDirection: 'row',
      gap: 6,
    },
    itemTitle: {
      color: c.textPrimary,
    },
    itemMeta: {
      color: c.textSecondaryCard,
      fontSize: 13,
      lineHeight: 19,
    },
    itemActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      paddingTop: spacing.xs,
    },
    smallBtn: {
      minHeight: 42,
      paddingHorizontal: spacing.md,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    filterChip: {
      minHeight: 42,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderMedium,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    filterChipActive: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyan,
    },
    filterChipText: {
      color: c.textSecondaryCard,
      fontSize: 13,
    },
    filterChipTextActive: {
      color: c.accentCyan,
    },
    fieldGroup: {
      gap: spacing.xs,
    },
    fieldLabel: {
      color: c.textPrimary,
      fontSize: 14,
    },
    amberWarning: {
      color: c.statusAmberText,
      fontSize: 13,
    },
    assignRow: {
      minHeight: 60,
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
    assignRowSelected: {
      borderColor: c.accentCyanBorder,
      backgroundColor: c.accentCyanSoft,
    },
    checkBox: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: c.borderMedium,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkBoxSelected: {
      backgroundColor: c.accentCyan,
      borderColor: c.accentCyan,
    },
    pressed: {
      opacity: 0.84,
    },
  });
