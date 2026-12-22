import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

/** A titled group of related controls on its own surface. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="px-1 text-lg font-bold text-ink">
        {title}
      </Text>
      <View className="gap-4 rounded-2xl border border-line/30 bg-surface p-4">{children}</View>
    </View>
  );
}
