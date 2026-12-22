import { useLocalSearchParams } from 'expo-router';

import { SettingsScreen } from '@/screens/settings';

export default function Settings() {
  const { series } = useLocalSearchParams<{ series?: string }>();
  return <SettingsScreen series={series} />;
}
