import { useColorScheme } from 'react-native';
import { useSettingsStore } from '@/store/useSettingsStore';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppThemeState {
  mode: ThemeMode;
  isDark: boolean;
}

export function useAppTheme(): AppThemeState {
  const systemScheme = useColorScheme();
  const mode = useSettingsStore((state) => state.themeMode);
  const isDark = mode === 'system' ? systemScheme === 'dark' : mode === 'dark';
  return { mode, isDark };
}