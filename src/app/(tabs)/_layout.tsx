import { Redirect, Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { Icon, type IconName } from '../../components/Icon';
import { useAppState } from '../../state/AppState';
import { colors } from '../../theme';

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color }: { color: ColorValue }) => <Icon name={icon} color={String(color ?? colors.textMuted)} />,
});

export default function TabsLayout() {
  const { ready, onboarded } = useAppState();
  if (ready && !onboarded) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: '#1F222A' },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={tab('Scan', 'scan')} />
      <Tabs.Screen name="show" options={tab('Show Mode', 'show')} />
      <Tabs.Screen name="collection" options={tab('Collection', 'collection')} />
      <Tabs.Screen name="profile" options={tab('Profile', 'profile')} />
    </Tabs>
  );
}
