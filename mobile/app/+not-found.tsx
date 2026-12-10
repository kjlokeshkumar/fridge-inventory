import * as Linking from 'expo-linking';
import { Link, router, Stack, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { Theme } from '@/constants/Theme';
import { loginWithGoogleToken } from '@/lib/api';

function extractIdToken(url: string | null): string | null {
  if (!url) return null;
  const hashIdx = url.indexOf('#');
  const queryIdx = url.indexOf('?');
  const fragment =
    hashIdx >= 0 ? url.slice(hashIdx + 1) : queryIdx >= 0 ? url.slice(queryIdx + 1) : '';
  if (!fragment) return null;
  const params = new URLSearchParams(fragment);
  return params.get('id_token');
}

export default function NotFoundScreen() {
  const url = Linking.useURL();
  const pathname = usePathname();
  const [signingIn, setSigningIn] = useState(true);
  const handled = useRef(false);

  useEffect(() => {
    let active = true;

    async function resolveRoute() {
      const candidateUrl = url || (await Linking.getInitialURL());
      const idToken = extractIdToken(candidateUrl);

      if (idToken && !handled.current) {
        handled.current = true;
        try {
          await loginWithGoogleToken(idToken);
        } catch {
          // Ignore if modal.tsx already consumed the one-time nonce
        }
        if (active) router.replace('/(tabs)');
        return;
      }

      // If Expo Router landed here from an Expo Go / OAuth redirect path, return cleanly to tabs
      if (active) {
        router.replace('/(tabs)');
      }
    }

    void resolveRoute();
    return () => {
      active = false;
    };
  }, [url, pathname]);

  if (signingIn) {
    return (
      <>
        <Stack.Screen options={{ title: 'Sourashtra Chef' }} />
        <View style={styles.container}>
          <ActivityIndicator size="large" color={Theme.teal} />
          <Text style={styles.title}>Returning to Sourashtra Chef…</Text>
        </View>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Oops!' }} />
      <View style={styles.container}>
        <Text style={styles.title}>This screen doesn't exist ({pathname}).</Text>

        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Go to home screen!</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 12,
    backgroundColor: Theme.bgMain,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: Theme.textMain,
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
  linkText: {
    fontSize: 14,
    color: Theme.teal,
  },
});
