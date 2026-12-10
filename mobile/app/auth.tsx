import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Fonts, Theme } from '@/constants/Theme';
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

export default function AuthCallbackScreen() {
  const url = Linking.useURL();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    async function finishAuth() {
      const idToken = extractIdToken(url);
      if (idToken) {
        try {
          await loginWithGoogleToken(idToken);
          router.replace('/(tabs)');
          return;
        } catch {
          // Fall through to modal so the user can retry cleanly
        }
      }
      router.replace('/modal');
    }

    void finishAuth();
  }, [url]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={Theme.teal} />
      <Text style={styles.text}>Completing Google Sign-In…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.bgMain,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  text: {
    fontSize: 15,
    fontFamily: Fonts.medium,
    color: Theme.textMain,
  },
});
