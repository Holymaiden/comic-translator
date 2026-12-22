import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { useCSSVariable } from 'uniwind';

/**
 * Uncontrolled on purpose: pass `defaultValue`, not `value`. A controlled input writes the text back
 * from JS and scrambles fast typing when the JS thread lags. Change `key` to reset it.
 */
type Props = Omit<TextInputProps, 'value'> & { label: string; hint?: string; error?: string };

export function TextField({ label, hint, error, ...props }: Props) {
  const placeholder = useCSSVariable('--color-muted') as string;
  return (
    <View className="gap-1.5">
      <Text className="text-sm font-semibold text-ink">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={placeholder}
        className="min-h-12 rounded-lg border border-line bg-surface px-3 text-base text-ink focus:border-accent"
        {...props}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" className="text-sm text-danger">
          {error}
        </Text>
      ) : hint ? (
        <Text className="text-sm text-muted">{hint}</Text>
      ) : null}
    </View>
  );
}
