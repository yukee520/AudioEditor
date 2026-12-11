import React from 'react';
import { NavigationContainer, DefaultTheme, DarkTheme, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/navigation/types';
import { useAppTheme } from '@/hooks/useAppTheme';
import TabNavigator from '@/navigation/TabNavigator';
import FilePickerScreen from '@/screens/FilePickerScreen';
import ProcessConfigScreen from '@/screens/ProcessConfigScreen';
import TaskDetailScreen from '@/screens/TaskDetailScreen';
import NarrationMarkerScreen from '@/screens/NarrationMarkerScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

function buildNavigationTheme(isDark: boolean): Theme {
  const base = isDark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: '#2563EB',
      background: isDark ? '#0F172A' : '#F8FAFC',
      card: isDark ? '#1E293B' : '#FFFFFF',
      text: isDark ? '#F1F5F9' : '#0F172A',
      border: isDark ? '#334155' : '#E2E8F0',
      notification: '#EF4444',
    },
  };
}

export default function RootNavigator(): React.ReactElement {
  const { isDark } = useAppTheme();
  const navigationTheme = buildNavigationTheme(isDark);

  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="Tabs" component={TabNavigator} />
        <Stack.Screen
          name="FilePicker"
          component={FilePickerScreen}
          options={{ presentation: 'card' }}
        />
        <Stack.Screen
          name="ProcessConfig"
          component={ProcessConfigScreen}
          options={{ presentation: 'card' }}
        />
        <Stack.Screen
          name="TaskDetail"
          component={TaskDetailScreen}
          options={{ presentation: 'card' }}
        />
        <Stack.Screen
          name="NarrationMarker"
          component={NarrationMarkerScreen}
          options={{ presentation: 'modal' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}