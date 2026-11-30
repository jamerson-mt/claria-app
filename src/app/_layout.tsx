import {
  AtkinsonHyperlegible_400Regular,
  AtkinsonHyperlegible_700Bold,
} from '@expo-google-fonts/atkinson-hyperlegible';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ClarIALoadingScreen } from '@/components/ui/ClarIALoadingScreen';
import { AuthProvider } from '@/features/auth/AuthContext';
import { StudentSessionProvider } from '@/features/student/StudentSessionContext';
import { loadSavedApiBaseUrl } from '@/services/config';
import { ThemeProvider, useClarIATheme } from '@/theme/ThemeContext';

function RootNavigator() {
  const { colorScheme, colors } = useClarIATheme();
  return (
    <>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bgCanvas },
          animation: 'fade',
        }}
      />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    AtkinsonHyperlegible_400Regular,
    AtkinsonHyperlegible_700Bold,
  });

  const [configReady, setConfigReady] = useState(false);

  useEffect(() => {
    void loadSavedApiBaseUrl().finally(() => setConfigReady(true));
  }, []);

  if (!fontsLoaded || !configReady) {
    return (
      <>
        <StatusBar style="light" />
        <ClarIALoadingScreen standalone message="Preparando a ClarIA..." />
      </>
    );
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <StudentSessionProvider>
            <RootNavigator />
          </StudentSessionProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
