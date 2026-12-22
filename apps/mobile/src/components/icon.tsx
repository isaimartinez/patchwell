import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  MessageCircle,
  TriangleAlert,
} from 'lucide-react-native';
import { View } from 'react-native';

import { size } from '@/theme/tokens';

/**
 * The app's few icons, from Lucide (ISC license), drawn with react-native-svg (#64). Line icons only:
 * no grass, no leaves. Names say what an icon means here, not what Lucide calls it.
 */
const icons = {
  check: Check,
  clock: Clock,
  alert: TriangleAlert,
  'chevron-right': ChevronRight,
  'chevron-left': ChevronLeft,
  'chevron-down': ChevronDown,
  'chevron-up': ChevronUp,
  message: MessageCircle,
  send: ArrowUp,
} as const;

export type IconName = keyof typeof icons;

/**
 * One icon, in the color it is given. Decorative: a word next to it always says the same thing, so
 * screen readers skip it.
 */
export function Icon({
  name,
  color,
  small = false,
}: {
  name: IconName;
  color: string;
  small?: boolean;
}) {
  const Drawn = icons[name];
  const side = small ? size.iconSmall : size.icon;
  return (
    <View
      testID={`icon-${name}`}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: side, height: side }}
    >
      <Drawn size={side} color={color} />
    </View>
  );
}
