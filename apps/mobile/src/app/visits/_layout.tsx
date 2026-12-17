import { Redirect, Stack } from 'expo-router';

import { useSession } from '@/session';
import { colors } from '@/theme/tokens';

/** Visits need a signed-in person. Without one, including after a 401, it is back to sign-in. */
export default function VisitsLayout() {
  const session = useSession();
  if (!session) return <Redirect href="/" />;

  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
