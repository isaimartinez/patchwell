import { useMutation } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import { brand } from '@/brand';
import { Button } from '@/components/action-button';
import { PersonCard } from '@/components/person-card';
import { Note } from '@/components/screen-state';
import { Wordmark } from '@/components/wordmark';
import { useOnline } from '@/query';
import { useSession } from '@/session';
import { colors, space, type } from '@/theme/tokens';
import { useWide } from '@/theme/use-wide';

/** Demo sign-in: one button per sample person, nothing else. */
export default function SignIn() {
  // `as` is a sample person's name, from a side of /both (#71): that person signs in with no tap.
  const { as } = useLocalSearchParams<{ as?: string }>();
  const session = useSession();
  const online = useOnline();
  const wide = useWide();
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

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.column}>
        <View style={styles.patch}>
          <Wordmark />
        </View>
        <Text style={styles.title} role="heading">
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
        {/* Two apps side by side need the room (#71). */}
        {wide ? (
          <Button
            label="See both sides at once"
            disabled={!online}
            onPress={() => router.push('/both')}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { gap: space.lg, padding: space.xl },
  // screens.html: the patch centered, with more room above it than below.
  patch: {
    alignItems: 'center',
    paddingTop: space['3xl'] + space.xl,
    paddingBottom: space.xl,
  },
  title: { ...type.title, color: colors.text },
  body: { ...type.body, color: colors.text },
});
