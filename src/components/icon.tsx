import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useCSSVariable } from 'uniwind';

const ICONS = {
  back: { ios: 'chevron.left', android: 'arrow_back' },
  reload: { ios: 'arrow.clockwise', android: 'refresh' },
  settings: { ios: 'gearshape', android: 'settings' },
  close: { ios: 'xmark', android: 'close' },
  show: { ios: 'eye', android: 'visibility' },
  hide: { ios: 'eye.slash', android: 'visibility_off' },
} as const satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const color = useCSSVariable('--color-ink') as string;
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} />;
}
