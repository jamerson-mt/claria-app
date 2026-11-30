import { router } from 'expo-router';
import {
  ArrowRight,
  Building2,
  GraduationCap,
  SlidersHorizontal,
  Tablet,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/features/auth/AuthContext';
import {
  getApiBaseUrl,
  normalizeApiUrl,
  resolveDefaultApiUrl,
  setCustomApiBaseUrl,
} from '@/services/config';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

export default function HomeScreen() {
  const { user } = useAuth();
  const { colors, displayFont, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [serverUrlDraft, setServerUrlDraft] = useState(getApiBaseUrl());
  const [serverFeedback, setServerFeedback] = useState<string | null>(null);
  const [testingServer, setTestingServer] = useState(false);

  const handleOpenStudent = () => {
    router.push('/student');
  };

  const handleOpenTeacher = () => {
    if (user && (user.role === 'teacher' || user.role === 'admin')) {
      router.push('/teacher/classes');
      return;
    }
    router.push('/teacher/login');
  };

  const handleOpenAdmin = () => {
    if (user && user.role === 'admin') {
      router.push('/admin');
      return;
    }
    router.push('/admin/login');
  };

  const handleTestServer = async (rawUrl: string) => {
    const target = normalizeApiUrl(rawUrl) || resolveDefaultApiUrl();
    setTestingServer(true);
    setServerFeedback(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${target}/health`, { signal: controller.signal });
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
    <ScreenContainer scroll centered maxWidth={560}>
      <View style={styles.root}>
        {/* Cabeçalho editorial minimalista */}
        <View style={styles.hero}>
          <Badge label="Acessibilidade WCAG 2.2 AAA" tone="cyan" dot />
          <View style={styles.brandBlock}>
            <BrandWordmark size="xl" />
            <Text
              style={[
                styles.headline,
                { fontFamily: displayFont('bold'), fontSize: scaleFont(26) },
              ]}
            >
              Como você vai acessar hoje?
            </Text>
            <Text
              style={[
                styles.lead,
                { fontFamily: bodyFont('regular'), fontSize: scaleFont(15) },
              ]}
            >
              Escolha o perfil deste dispositivo para iniciar com conforto, clareza e foco na aula.
            </Text>
          </View>
        </View>

        {/* Acessos principais de sala de aula */}
        <View style={styles.roleStack}>
          <Pressable
            onPress={handleOpenStudent}
            accessibilityRole="button"
            accessibilityLabel="Acesso do Aluno no tablet compartilhado"
            style={({ pressed }) => [
              styles.roleCard,
              styles.roleCardPrimary,
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.roleIconBox, styles.roleIconPrimary]}>
              <Tablet size={26} color={colors.accentCyan} />
            </View>

            <View style={styles.roleBody}>
              <Text
                style={[
                  styles.roleEyebrow,
                  { fontFamily: bodyFont('semibold'), color: colors.accentCyan },
                ]}
              >
                TABLET DA SALA
              </Text>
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
                  styles.roleDesc,
                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                ]}
              >
                Exibe seu número de 2 dígitos na tela com apoio de voz até o professor liberar sua aula.
              </Text>
            </View>

            <View style={[styles.arrowCircle, styles.arrowCirclePrimary]}>
              <ArrowRight size={20} color={colors.accentInk} />
            </View>
          </Pressable>

          <Pressable
            onPress={handleOpenTeacher}
            accessibilityRole="button"
            accessibilityLabel="Acesso do Professor para chamada ao vivo e turmas"
            style={({ pressed }) => [styles.roleCard, pressed && styles.pressed]}
          >
            <View style={styles.roleIconBox}>
              <GraduationCap size={26} color={colors.textPrimary} />
            </View>

            <View style={styles.roleBody}>
              <Text
                style={[
                  styles.roleEyebrow,
                  { fontFamily: bodyFont('semibold'), color: colors.textSecondaryCard },
                ]}
              >
                CELULAR • UMA MÃO
              </Text>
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
                  styles.roleDesc,
                  { fontFamily: bodyFont('regular'), fontSize: scaleFont(14) },
                ]}
              >
                Acesse suas turmas, libere tablets em 2 toques e registre dificuldades para a IA.
              </Text>
            </View>

            <View style={styles.arrowCircle}>
              <ArrowRight size={20} color={colors.textSecondaryCard} />
            </View>
          </Pressable>
        </View>

        {/* Rodapé discreto: Gestão Escolar + Ajustes (Tema & Servidor) */}
        <View style={styles.footer}>
          <Pressable
            onPress={handleOpenAdmin}
            accessibilityRole="button"
            accessibilityLabel="Acessar Gestão Escolar como administrador"
            style={({ pressed }) => [styles.footerLink, pressed && styles.pressed]}
          >
            <Building2 size={17} color={colors.textSecondary} />
            <Text
              style={[
                styles.footerLinkText,
                { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
              ]}
            >
              Gestão Escolar (Administrador)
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
            style={({ pressed }) => [styles.settingsChip, pressed && styles.pressed]}
          >
            <SlidersHorizontal size={15} color={colors.textSecondaryCard} />
            <Text
              style={[
                styles.settingsChipText,
                { fontFamily: bodyFont('semibold'), fontSize: scaleFont(13) },
              ]}
            >
              Ajustes
            </Text>
          </Pressable>
        </View>
      </View>

      <BottomSheet
        visible={settingsSheetOpen}
        title="Ajustes"
        subtitle="Personalize a aparência do aplicativo e a conexão com o servidor da escola."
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
    root: {
      gap: spacing.xxl,
      paddingVertical: spacing.md,
    },
    hero: {
      gap: spacing.lg,
    },
    brandBlock: {
      gap: spacing.sm,
    },
    headline: {
      color: c.textPrimary,
      letterSpacing: -0.6,
      marginTop: spacing.xs,
    },
    lead: {
      color: c.textSecondary,
      lineHeight: 23,
    },
    roleStack: {
      gap: spacing.md,
    },
    roleCard: {
      minHeight: 112,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radii.xl,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    roleCardPrimary: {
      borderColor: c.accentCyanBorder,
      backgroundColor: c.bgSurface,
    },
    roleIconBox: {
      width: 54,
      height: 54,
      borderRadius: radii.lg,
      backgroundColor: c.bgSurfaceElevated,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    roleIconPrimary: {
      backgroundColor: c.accentCyanSoft,
      borderColor: c.accentCyanBorder,
    },
    roleBody: {
      flex: 1,
      gap: 4,
    },
    roleEyebrow: {
      fontSize: 11,
      letterSpacing: 0.9,
    },
    roleTitle: {
      color: c.textPrimary,
      letterSpacing: -0.3,
    },
    roleDesc: {
      color: c.textSecondaryCard,
      lineHeight: 20,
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
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: c.borderSubtle,
    },
    footerLink: {
      minHeight: touchTargets.teacher,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.xs,
    },
    footerLinkText: {
      color: c.textSecondary,
    },
    settingsChip: {
      minHeight: 42,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.borderMedium,
    },
    settingsChipText: {
      color: c.textPrimary,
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
