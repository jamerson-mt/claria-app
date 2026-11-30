import { RefreshCw, Server, WifiOff } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { getApiBaseUrl, setCustomApiBaseUrl } from '@/services/config';
import { useClarIATheme } from '@/theme/ThemeContext';
import { colors, radii, spacing } from '@/theme/tokens';

interface ConnectionBannerProps {
  message: string;
  onRetry?: () => void;
}

export function ConnectionBanner({ message, onRetry }: ConnectionBannerProps) {
  const { bodyFont, scaleFont } = useClarIATheme();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState(getApiBaseUrl());

  const handleSaveUrl = async () => {
    await setCustomApiBaseUrl(urlDraft);
    setSheetOpen(false);
    onRetry?.();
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
        subtitle="Informe a URL do claria-backend na rede local (ex.: http://192.168.1.10:8000)."
        onClose={() => setSheetOpen(false)}
      >
        <Input
          label="URL do Backend"
          value={urlDraft}
          onChangeText={setUrlDraft}
          placeholder="http://localhost:8000"
          autoCapitalize="none"
          keyboardType="url"
        />
        <Button label="Salvar e reconectar" onPress={handleSaveUrl} fullWidth />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.statusAmberSoft,
    borderWidth: 1,
    borderColor: colors.statusAmberBorder,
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
    color: colors.statusAmberText,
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
});
