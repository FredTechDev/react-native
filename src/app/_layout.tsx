import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { MpesaModal } from '@/components/MpesaModal';
import { KahawaProvider } from '@/store/kahawaStore';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <KahawaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AnimatedSplashOverlay />
        <AppTabs />
        <MpesaModal />
      </ThemeProvider>
    </KahawaProvider>
  );
}

