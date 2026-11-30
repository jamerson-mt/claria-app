import { Stack } from 'expo-router';
import React from 'react';
import { useClarIATheme } from '@/theme/ThemeContext';

export default function TeacherLayout() {
  const { colors } = useClarIATheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bgCanvas },
        animation: 'fade',
      }}
    />
  );
}
