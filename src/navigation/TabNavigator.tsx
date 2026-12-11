import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { TabParamList } from '@/navigation/types';
import { useAppTheme } from '@/hooks/useAppTheme';
import HomeScreen from '@/screens/HomeScreen';
import TaskQueueScreen from '@/screens/TaskQueueScreen';
import ResultReportScreen from '@/screens/ResultReportScreen';
import SettingsScreen from '@/screens/SettingsScreen';

const Tab = createBottomTabNavigator<TabParamList>();

type IoniconName = string;

interface TabIconConfig {
  focused: IoniconName;
  unfocused: IoniconName;
}

const TAB_ICONS: Record<keyof TabParamList, TabIconConfig> = {
  Home: { focused: 'home', unfocused: 'home-outline' },
  Tasks: { focused: 'list', unfocused: 'list-outline' },
  Reports: { focused: 'document-text', unfocused: 'document-text-outline' },
  Settings: { focused: 'settings', unfocused: 'settings-outline' },
};

export default function TabNavigator(): React.ReactElement {
  const { isDark } = useAppTheme();

  const activeColor = isDark ? '#F1F5F9' : '#2563EB';
  const inactiveColor = isDark ? '#64748B' : '#94A3B8';
  const backgroundColor = isDark ? '#0F172A' : '#FFFFFF';
  const borderColor = isDark ? '#334155' : '#E2E8F0';

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: {
          backgroundColor,
          borderTopColor: borderColor,
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        tabBarIcon: ({ focused, color, size }) => {
          const iconConfig = TAB_ICONS[route.name];
          const iconName = focused ? iconConfig.focused : iconConfig.unfocused;
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="Tasks" component={TaskQueueScreen} options={{ title: 'Tasks' }} />
      <Tab.Screen name="Reports" component={ResultReportScreen} options={{ title: 'Reports' }} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
    </Tab.Navigator>
  );
}