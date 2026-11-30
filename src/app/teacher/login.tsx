import { router } from 'expo-router';
import { ArrowLeft, LogIn } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { Badge } from '@/components/ui/Badge';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { useAuth } from '@/features/auth/AuthContext';
import { ApiError } from '@/services/apiClient';
import { useClarIATheme } from '@/theme/ThemeContext';
import { colors, radii, spacing, touchTargets } from '@/theme/tokens';

export default function TeacherLoginScreen() {
  const { signIn } = useAuth();
  const { displayFont, bodyFont, scaleFont } = useClarIATheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [warning, setWarning] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setWarning(null);
    setNetworkError(null);

    if (!email.trim() || !password) {
      setWarning('Informe seu e-mail escolar e sua senha para entrar.');
      return;
    }

    setLoading(true);
    try {
      await signIn(email, password);
      router.replace('/teacher/classes');
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) {
        setNetworkError(err.message);
      } else {
        setWarning(
          err instanceof Error ? err.message : 'Não foi possível validar suas credenciais.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const fillDemoTeacher = () => {
    setEmail('professora@claria.edu.br');
    setPassword('claria123');
    setWarning(null);
    setNetworkError(null);
  };

  return (
    <ScreenContainer scroll centered maxWidth={460}>
      <View style={styles.root}>
        {/* Voltar */}
        <Pressable
          onPress={() => router.replace('/')}
          accessibilityRole="button"
          accessibilityLabel="Voltar para a tela inicial"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <ArrowLeft size={18} color={colors.textSecondary} />
          <Text style={[styles.backText, { fontFamily: bodyFont('medium') }]}>Tela inicial</Text>
        </Pressable>

        {/* Cabeçalho */}
        <View style={styles.header}>
          <BrandWordmark size="lg" />
          <Badge label="Acesso do Professor" tone="neutral" />
          <Text
            style={[
              styles.title,
              { fontFamily: displayFont('bold'), fontSize: scaleFont(26) },
            ]}
          >
            Entrar na sala de aula
          </Text>
          <Text
            style={[
              styles.subtitle,
              { fontFamily: bodyFont('regular'), fontSize: scaleFont(15) },
            ]}
          >
            Acesse suas turmas cadastradas pela gestão escolar para liberar tablets e acompanhar alunos.
          </Text>
        </View>

        {networkError ? <ConnectionBanner message={networkError} onRetry={() => void handleSubmit()} /> : null}

        {/* Formulário */}
        <Card style={styles.formCard}>
          <Input
            label="E-mail institucional"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (warning) setWarning(null);
            }}
            placeholder="professora@claria.edu.br"
            autoCapitalize="none"
            keyboardType="email-address"
            returnKeyType="next"
          />

          <Input
            label="Senha"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (warning) setWarning(null);
            }}
            placeholder="Digite sua senha"
            secureTextEntry
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={() => void handleSubmit()}
            warningMessage={warning}
          />

          <Button
            label="Entrar"
            onPress={() => void handleSubmit()}
            loading={loading}
            size="student"
            fullWidth
            leftIcon={<LogIn size={19} color={colors.accentInk} />}
            style={styles.submitBtn}
          />
        </Card>

        {/* Acesso rápido de desenvolvimento (discreto) */}
        <Pressable
          onPress={fillDemoTeacher}
          accessibilityRole="button"
          accessibilityLabel="Preencher conta de demonstração do professor"
          style={({ pressed }) => [styles.devBox, pressed && styles.pressed]}
        >
          <Text style={[styles.devLabel, { fontFamily: bodyFont('semibold') }]}>
            Conta inicial de desenvolvimento
          </Text>
          <Text style={[styles.devCreds, { fontFamily: bodyFont('regular') }]}>
            professora@claria.edu.br • claria123 (toque para preencher)
          </Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.xl,
  },
  backBtn: {
    minHeight: touchTargets.teacher,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  backText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  header: {
    gap: spacing.sm,
  },
  title: {
    color: colors.textPrimary,
    letterSpacing: -0.5,
    marginTop: spacing.xxs,
  },
  subtitle: {
    color: colors.textSecondary,
    lineHeight: 22,
  },
  formCard: {
    gap: spacing.md,
  },
  submitBtn: {
    marginTop: spacing.xs,
  },
  devBox: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.bgSurfaceSubtle,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: 4,
  },
  devLabel: {
    color: colors.textSecondaryCard,
    fontSize: 12,
    letterSpacing: 0.2,
  },
  devCreds: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  pressed: {
    opacity: 0.82,
  },
});
