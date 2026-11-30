import { Stack } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { FloatingVoiceDock } from '@/components/ui/FloatingVoiceDock';
import { StudentVoiceProvider } from '@/features/speech/StudentVoiceContext';
import { useClarIATheme } from '@/theme/ThemeContext';

export default function StudentLayout() {
  const { colors } = useClarIATheme();
  return (
    <StudentVoiceProvider>
      <View style={styles.root}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bgCanvas },
            animation: 'fade',
          }}
        />
        <FloatingVoiceDock />
      </View>
    </StudentVoiceProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
