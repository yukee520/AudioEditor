import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ThemeMode } from '@/hooks/useAppTheme';
import type { BreathAttenuation, ProcessConfig } from '@/types/process';
import { DEFAULT_PROCESS_CONFIG } from '@/types/process';

interface SettingsState {
  themeMode: ThemeMode;
  defaultConfig: ProcessConfig;
  autoRefreshTasks: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  setDefaultConfig: (config: ProcessConfig) => void;
  setAutoRefreshTasks: (enabled: boolean) => void;
  updateDefaultField: <K extends keyof ProcessConfig>(key: K, value: ProcessConfig[K]) => void;
  setDefaultBreathAttenuation: (value: BreathAttenuation) => void;
  resetDefaults: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      themeMode: 'system',
      defaultConfig: DEFAULT_PROCESS_CONFIG,
      autoRefreshTasks: true,
      setThemeMode: (mode: ThemeMode): void => {
        set({ themeMode: mode });
      },
      setDefaultConfig: (config: ProcessConfig): void => {
        set({ defaultConfig: config });
      },
      setAutoRefreshTasks: (enabled: boolean): void => {
        set({ autoRefreshTasks: enabled });
      },
      updateDefaultField: <K extends keyof ProcessConfig>(key: K, value: ProcessConfig[K]): void => {
        set((state) => ({
          defaultConfig: { ...state.defaultConfig, [key]: value },
        }));
      },
      setDefaultBreathAttenuation: (value: BreathAttenuation): void => {
        set((state) => ({
          defaultConfig: { ...state.defaultConfig, breathAttenuation: value },
        }));
      },
      resetDefaults: (): void => {
        set({ defaultConfig: DEFAULT_PROCESS_CONFIG });
      },
    }),
    {
      name: 'settings-store',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        themeMode: state.themeMode,
        defaultConfig: state.defaultConfig,
        autoRefreshTasks: state.autoRefreshTasks,
      }),
    },
  ),
);