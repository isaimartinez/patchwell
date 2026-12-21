import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AppFrame } from '@/components/app-frame';
import { Enter } from '@/components/enter';
import { Note } from '@/components/screen-state';
import { TopBar } from '@/components/top-bar';
import { useOnline } from '@/query';
import { radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Where a side of the page opens: the picker, which signs this sample person in by itself. */
const appFor = (name: string) => `/?as=${encodeURIComponent(name.toLowerCase())}`;

/** Two whole apps, each with its own session, and the story between them. */
export function BothSides({ pro, customer }: { pro: string; customer: string }) {
  const { colors } = useTheme();
  const online = useOnline();
  const text = { color: colors.text };
  const muted = { color: colors.textMuted };
  const steps = [
    [`${pro} can’t make a visit`, 'Offers other days, with the reason.'],
    [`${customer} picks one`, 'The booked day stands until then.'],
    ['Both see the new date', 'Nobody has to call or chase.'],
  ] as const;

  return (
    <View style={styles.page}>
      <Phone name={pro} role="Pro" />
      <View style={styles.story}>
        <TopBar back={{ label: 'Demo', onPress: () => router.replace('/') }} />
        <Text style={[styles.title, text]} role="heading">
          One visit, two people, one date.
        </Text>
        {!online && <Note tone="off">You’re offline. Both apps need signal to open.</Note>}
        {steps.map(([what, how]) => (
          <View key={what}>
            <Text style={[styles.what, { color: colors.primary }]}>{what}</Text>
            <Text style={[styles.how, text]}>{how}</Text>
          </View>
        ))}
        <Text style={[styles.small, muted]}>
          {`Try it: open a visit as ${pro} and tap “I can’t make…”.`}
        </Text>
        <Text style={[styles.small, muted]}>
          Both apps are real, with sample data. In one browser, a change shows on the other side
          right away. Between two devices, it shows the next time the app checks.
        </Text>
      </View>
      <Phone name={customer} role="Customer" />
    </View>
  );
}

function Phone({ name, role }: { name: string; role: string }) {
  const { colors, elevation } = useTheme();
  return (
    <Enter style={styles.side}>
      <Text style={[styles.name, { color: colors.text }]}>
        {name}
        <Text style={{ color: colors.textMuted }}>{`  ${role}`}</Text>
      </Text>
      <View
        style={[
          styles.phone,
          {
            borderColor: colors.text,
            backgroundColor: colors.background,
            boxShadow: elevation.column,
          },
        ]}
      >
        <AppFrame title={`${name}’s app, ${role.toLowerCase()}`} src={appFor(name)} />
      </View>
    </Enter>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    // Even on the narrowest wide window, each app gets more than a 320 px phone.
    justifyContent: 'space-evenly',
    gap: space.xl,
    padding: space.xl,
  },
  side: { flex: 1, maxWidth: size.phone.width, maxHeight: size.phone.height, height: '100%' },
  name: { ...type.label, textAlign: 'center', paddingBottom: space.md },
  phone: {
    flex: 1,
    borderWidth: size.phone.edge,
    borderRadius: radius.phone,
    overflow: 'hidden',
  },
  story: { width: size.phone.story, gap: space.lg },
  title: type.title,
  what: type.bodyStrong,
  how: type.body,
  small: type.small,
});
