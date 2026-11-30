import { router } from 'expo-router';
import { ArrowLeft, LogIn } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { Input } from '@/components/ui/Input';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { useAuth } from '@/features/auth/AuthContext';
import { ApiError } from '@/services/apiClient';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, touchTargets, type ColorPalette } from '@/theme/tokens';

export default function TeacherLoginScreen() {
  const { user, isLoading: authLoading, signIn } = useAuth();
  const { colors, displayFont, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [warning, setWarning] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isAlreadyTeacher = Boolean(
    user && (user.role === 'teacher' || user.role === 'admin')
  );

  useEffect(() => {
    if (!authLoading && isAlreadyTeacher) {
      router.replace('/teacher/classes');
    }
  }, [authLoading, isAlreadyTeacher]);

  if (authLoading || isAlreadyTeacher) {
    return <ClarIALoadingScreen message="Abrindo suas turmas..." />;
  }

  const handleSubmit = async () => {
    setWarning(null);
    setNetworkError(null);

    if (!email.trim() || !password) {
      setWarning('Informe seu e-mail escolar e sua senha.');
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
    <ScreenContainer scroll centered maxWidth={440}>
      <View style={styles.root}>
        <Pressable
          onPress={() => router.replace('/')}
          accessibilityRole="button"
          accessibilityLabel="Voltar para a tela inicial"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        >
          <ArrowLeft size={18} color={colors.textSecondary} />
          <Text style={[styles.backText, { fontFamily: bodyFont('medium') }]}>Voltar</Text>
        </Pressable>

        <View style={styles.header}>
          <BrandWordmark size="lg" />
          <Text
            style={[
              styles.title,
              { fontFamily: displayFont('bold'), fontSize: scaleFont(24) },
            ]}
          >
            Acesso do Professor
          </Text>
        </View>

        {networkError ? (
          <ConnectionBanner message={networkError} onRetry={() => void handleSubmit()} />
        ) : null}

        <Card style={styles.formCard}>
          <Input
            label="E-mail"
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

        <Pressable
          onPress={fillDemoTeacher}
          accessibilityRole="button"
          accessibilityLabel="Preencher conta de teste do professor"
          style={({ pressed }) => [styles.demoLink, pressed && styles.pressed]}
        >
          <Text style={[styles.demoText, { fontFamily: bodyFont('medium') }]}>
            Usar conta de teste (professora@claria.edu.br)
          </Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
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
      color: c.textSecondary,
      fontSize: 14,
    },
    header: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    title: {
      color: c.textPrimary,
      letterSpacing: -0.4,
      textAlign: 'center',
    },
    formCard: {
      gap: spacing.md,
    },
    submitBtn: {
      marginTop: spacing.xs,
    },
    demoLink: {
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radii.pill,
    },
    demoText: {
      color: c.textSecondary,
      fontSize: 13,
      textAlign: 'center',
    },
    pressed: {
      opacity: 0.82,
    },
  });
