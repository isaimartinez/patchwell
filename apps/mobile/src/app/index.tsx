import { useMutation } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import { brand } from '@/brand';
import { Button } from '@/components/action-button';
import { Note } from '@/components/screen-state';
import { Wordmark } from '@/components/wordmark';
import { useOnline } from '@/query';
import { useSession } from '@/session';
import { colors, space, type } from '@/theme/tokens';

const roleWord = { customer: 'customer', pro: 'pro' } as const;

/** Demo sign-in: one button per sample person, nothing else. */
export default function SignIn() {
  const session = useSession();
  const online = useOnline();
  // Signing in sets the session, and the session opens the visits.
  const signIn = useMutation({ mutationFn: (email: string) => api.signIn(email) });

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
        {brand.config.demoPeople.map((person, index) => (
          <Button
            key={person.email}
            label={`Continue as ${person.name}, ${roleWord[person.role]}`}
            variant={index === 0 ? 'main' : 'secondary'}
            disabled={!online || signIn.isPending}
            onPress={() => signIn.mutate(person.email)}
          />
        ))}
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
