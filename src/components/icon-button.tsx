import { Pressable, type PressableProps } from 'react-native';

import { Icon, type IconName } from './icon';

type Props = Omit<PressableProps, 'children'> & { icon: IconName; label: string };

export function IconButton({ icon, label, ...props }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      className="size-12 items-center justify-center rounded-lg active:bg-line/30 disabled:opacity-40"
      {...props}>
      <Icon name={icon} />
    </Pressable>
  );
}
