import { useMutation } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import { brand } from '@/brand';
import { EntryPanel } from '@/components/entry-panel';
import { PersonCard } from '@/components/person-card';
import { Note } from '@/components/screen-state';
import { Wordmark } from '@/components/wordmark';
import { useOnline } from '@/query';
import { useSession } from '@/session';
import { fluidType } from '@/theme/fluid';
import { colors, layout, space, type } from '@/theme/tokens';
import { useWide } from '@/theme/use-wide';

/** Demo sign-in: one button per sample person, nothing else. */
export default function SignIn() {
  // `as` is a sample person's name, from a side of /both (#71): that person signs in with no tap.
  const { as } = useLocalSearchParams<{ as?: string }>();
  const session = useSession();
  const online = useOnline();
  const wide = useWide();
  const window = useWindowDimensions();
  // Signing in sets the session, and the session opens the visits.
  const { mutate, ...signIn } = useMutation({ mutationFn: (email: string) => api.signIn(email) });

  // Only a person of this build's brand, and once: after signing out here, the picker stays.
  const named = brand.config.demoPeople.find((person) => person.name.toLowerCase() === as)?.email;
  const tried = useRef(false);
  useEffect(() => {
    if (!named || session || tried.current) return;
    tried.current = true;
    mutate(named);
  }, [named, session, mutate]);

  if (session) return <Redirect href="/visits" />;

  const people = (
    <>
      <Text style={[styles.title, wide && fluidType('question', window)]} role="heading">
        {brand.config.strings.signInHeading}
      </Text>
      <Text style={styles.body}>This is a demo with sample people.</Text>
      {!online && <Note tone="off">You’re offline. Signing in needs signal.</Note>}
      {signIn.isError && <Note tone="bad">We couldn’t sign you in. Try again.</Note>}
      {brand.config.demoPeople.map((person) => (
        <PersonCard
          key={person.email}
          name={person.name}
          role={person.role}
          disabled={!online || signIn.isPending}
          onPress={() => mutate(person.email)}
        />
      ))}
    </>
  );

  // Two apps side by side need the room, so only a wide web window offers them (#71).
  const pro = brand.config.demoPeople.find((person) => person.role === 'pro');
  const customer = brand.config.demoPeople.find((person) => person.role === 'customer');
  if (wide && pro && customer) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.page}>
          <EntryPanel
            pro={pro.name}
            customer={customer.name}
            disabled={!online}
            onBoth={() => router.push('/both')}
          />
          <View style={styles.people}>{people}</View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.column}>
        <View style={styles.patch}>
          <Wordmark />
        </View>
        {people}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { gap: space.lg, padding: space.xl },
  // As tall as the window at least. In a lower one the page scrolls.
  page: { flexGrow: 1, flexDirection: 'row', gap: space.lg, padding: space.lg },
  people: {
    flexGrow: layout.entry.people,
    flexShrink: 1,
    flexBasis: 0,
    maxWidth: layout.entry.peopleMax,
    justifyContent: 'center',
    gap: space.lg,
    padding: space['2xl'],
  },
  // screens.html: the patch centered, with more room above it than below.
  patch: {
    alignItems: 'center',
    paddingTop: space['3xl'] + space.xl,
    paddingBottom: space.xl,
  },
  title: { ...type.title, color: colors.text },
  body: { ...type.body, color: colors.text },
});
