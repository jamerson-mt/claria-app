import { Check, RefreshCw, Server, WifiOff } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  getApiBaseUrl,
  getTunnelHeaders,
  normalizeApiUrl,
  resolveDefaultApiUrl,
  setCustomApiBaseUrl,
} from '@/services/config';
import { useClarIATheme } from '@/theme/ThemeContext';
import { radii, spacing, type ColorPalette } from '@/theme/tokens';

interface ConnectionBannerProps {
  message: string;
  onRetry?: () => void;
}

export function ConnectionBanner({ message, onRetry }: ConnectionBannerProps) {
  const { colors, bodyFont, scaleFont } = useClarIATheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState(getApiBaseUrl());
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const handleTest = async (rawUrl: string) => {
    const normalized = normalizeApiUrl(rawUrl) || resolveDefaultApiUrl();
    setTesting(true);
    setTestResult(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${normalized}/health`, {
        headers: getTunnelHeaders(normalized),
        signal: controller.signal,
      });
      if (res.ok) {
        setTestResult({ ok: true, text: `Conectado com sucesso em ${normalized}` });
      } else {
        setTestResult({ ok: false, text: `Servidor respondeu HTTP ${res.status}.` });
      }
    } catch {
      setTestResult({
        ok: false,
        text: `Não foi possível alcançar ${normalized}. Confira Wi-Fi e Firewall da porta 8000.`,
      });
    } finally {
      clearTimeout(timer);
      setTesting(false);
    }
  };

  const handleSaveUrl = async () => {
    await setCustomApiBaseUrl(urlDraft);
    setSheetOpen(false);
    onRetry?.();
  };

  const handleAutoDetect = async () => {
    const auto = await setCustomApiBaseUrl(null);
    setUrlDraft(auto);
    await handleTest(auto);
  };

  return (
    <>
      <View style={styles.banner} accessibilityRole="alert">
        <View style={styles.row}>
          <WifiOff size={18} color={colors.statusAmberText} />
          <Text
            style={[
              styles.text,
              { fontFamily: bodyFont('medium'), fontSize: scaleFont(14) },
            ]}
          >
            {message}
          </Text>
        </View>

        <View style={styles.actions}>
          {onRetry ? (
            <Button
              label="Tentar novamente"
              variant="amber"
              size="teacher"
              onPress={onRetry}
              leftIcon={<RefreshCw size={16} color={colors.statusAmberText} />}
              style={styles.actionBtn}
            />
          ) : null}
          <Button
            label="Servidor"
            variant="surface"
            size="teacher"
            onPress={() => {
              setUrlDraft(getApiBaseUrl());
              setTestResult(null);
              setSheetOpen(true);
            }}
            leftIcon={<Server size={16} color={colors.textSecondaryCard} />}
            style={styles.actionBtn}
          />
        </View>
      </View>

      <BottomSheet
        visible={sheetOpen}
        title="Endereço do Servidor ClarIA"
        subtitle="Informe o IP do computador onde o claria-backend está rodando (ex.: http://192.168.0.7:8000)."
        onClose={() => setSheetOpen(false)}
      >
        <Input
          label="URL do Backend"
          value={urlDraft}
          onChangeText={(text) => {
            setUrlDraft(text);
            setTestResult(null);
          }}
          placeholder="http://192.168.0.7:8000"
          autoCapitalize="none"
          keyboardType="url"
        />

        {testResult ? (
          <View style={testResult.ok ? styles.okBox : styles.warnBox}>
            {testResult.ok ? <Check size={16} color={colors.statusEmeraldText} /> : null}
            <Text
              style={[
                testResult.ok ? styles.okText : styles.warnText,
                { fontFamily: bodyFont('medium'), fontSize: scaleFont(13) },
              ]}
            >
              {testResult.text}
            </Text>
          </View>
        ) : null}

        <View style={styles.sheetActions}>
          <Button
            label="Testar"
            variant="surface"
            onPress={() => void handleTest(urlDraft)}
            loading={testing}
            style={styles.halfBtn}
          />
          <Button
            label="Auto-detectar"
            variant="outlineCyan"
            onPress={() => void handleAutoDetect()}
            style={styles.halfBtn}
          />
        </View>

        <Button label="Salvar e reconectar" onPress={() => void handleSaveUrl()} fullWidth />
      </BottomSheet>
    </>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    banner: {
      backgroundColor: c.statusAmberSoft,
      borderWidth: 1,
      borderColor: c.statusAmberBorder,
      borderRadius: radii.lg,
      padding: spacing.md,
      gap: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    text: {
      flex: 1,
      color: c.statusAmberText,
      lineHeight: 20,
    },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    actionBtn: {
      minHeight: 42,
      paddingHorizontal: spacing.md,
    },
    sheetActions: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    halfBtn: {
      flex: 1,
    },
    okBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      padding: spacing.sm,
      borderRadius: radii.md,
      backgroundColor: c.statusEmeraldSoft,
      borderWidth: 1,
      borderColor: c.statusEmeraldBorder,
    },
    okText: {
      flex: 1,
      color: c.statusEmeraldText,
    },
    warnBox: {
      padding: spacing.sm,
      borderRadius: radii.md,
      backgroundColor: c.statusAmberSoft,
      borderWidth: 1,
      borderColor: c.statusAmberBorder,
    },
    warnText: {
      color: c.statusAmberText,
      lineHeight: 19,
    },
  });
