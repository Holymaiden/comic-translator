import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';
import { useCSSVariable } from 'uniwind';

type Props = Omit<PressableProps, 'children'> & {
  label: string;
  variant?: 'primary' | 'secondary';
  busy?: boolean;
  className?: string;
};

export function Button({ label, variant = 'primary', busy, disabled, className = '', ...props }: Props) {
  const primary = variant === 'primary';
  const spinner = useCSSVariable(primary ? '--color-on-accent' : '--color-ink') as string;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy }}
      disabled={disabled || busy}
      className={`min-h-12 flex-row items-center justify-center gap-2 rounded-lg px-4 active:opacity-70 disabled:opacity-50 ${
        primary ? 'bg-accent' : 'border border-line bg-surface'
      } ${className}`}
      {...props}>
      {busy ? <ActivityIndicator color={spinner} /> : null}
      <Text className={`text-base font-semibold ${primary ? 'text-on-accent' : 'text-ink'}`}>{label}</Text>
    </Pressable>
  );
}
