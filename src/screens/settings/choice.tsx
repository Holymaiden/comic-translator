import { Pressable, Text, View } from 'react-native';

type Props<T extends string> = {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

export function Choice<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <View className="gap-1.5" accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text className="text-sm font-semibold text-ink">{label}</Text>
      <View className="flex-row gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(option.value)}
              className={`min-h-12 flex-1 items-center justify-center rounded-lg border px-2 ${
                selected ? 'border-ink bg-ink' : 'border-line bg-surface'
              }`}>
              <Text className={`text-center text-base font-semibold ${selected ? 'text-paper' : 'text-ink'}`}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
