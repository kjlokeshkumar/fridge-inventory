import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Theme } from '@/constants/Theme';
import {
  type AuthUser,
  fetchSession,
  getLanguage,
  loginAccount,
  logoutAccount,
  setLanguage,
} from '@/lib/api';

type LanguageOption = 'English' | 'Tamil';
type AuthMode = 'login' | 'register';

export default function ModalScreen() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [language, setLanguageState] = useState<LanguageOption>('English');
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [passkey, setPasskey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadInitialState() {
      const [langResult, sessionResult] = await Promise.allSettled([
        getLanguage(),
        fetchSession(),
      ]);

      if (!active) return;

      if (langResult.status === 'fulfilled') {
        setLanguageState(langResult.value);
      }

      if (sessionResult.status === 'fulfilled' && sessionResult.value.success) {
        setUser(sessionResult.value.user ?? null);
      }

      setLoading(false);
    }

    loadInitialState();
    return () => {
      active = false;
    };
  }, []);

  async function handleSelectLanguage(next: LanguageOption) {
    setError(null);
    setLanguageState(next);
    try {
      await setLanguage(next);
      setNotice(`Language set to ${next}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save language.');
    }
  }

  async function handleAuthSubmit() {
    const trimmedUsername = username.trim();
    if (!trimmedUsername || !passkey) {
      setError('Enter both a username and passkey.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const res = await loginAccount(trimmedUsername, passkey, mode);
      setUser(res.user ?? { id: 0, username: trimmedUsername });
      setPasskey('');
      setNotice(mode === 'register' ? 'Account created and signed in.' : 'Signed in.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      await logoutAccount();
      setUser(null);
      setNotice('Signed out.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign out.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>LANGUAGE</Text>
          <Text style={styles.cardSubtitle}>
            Choose your preferred language for recipes and inventory labels.
          </Text>
          <View style={styles.segmentedRow}>
            {(['English', 'Tamil'] as const).map((option) => {
              const selected = language === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => handleSelectLanguage(option)}
                  style={({ pressed }) => [
                    styles.segmentButton,
                    selected && styles.segmentButtonActive,
                    pressed && styles.pressed,
                  ]}>
                  <Text
                    style={[
                      styles.segmentText,
                      selected && styles.segmentTextActive,
                    ]}>
                    {option === 'Tamil' ? 'தமிழ் (Tamil)' : 'English'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>ACCOUNT</Text>

          {loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={Theme.teal} />
              <Text style={styles.mutedText}>Checking session...</Text>
            </View>
          ) : user ? (
            <View style={styles.signedInBox}>
              <View style={styles.userBadge}>
                <Text style={styles.userBadgeLabel}>Signed in as</Text>
                <Text style={styles.usernameText}>{user.username}</Text>
              </View>
              <Pressable
                onPress={handleLogout}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.signOutButton,
                  (pressed || submitting) && styles.pressed,
                ]}>
                {submitting ? (
                  <ActivityIndicator color={Theme.danger} />
                ) : (
                  <Text style={styles.signOutText}>Sign Out</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={styles.form}>
              <View style={styles.segmentedRow}>
                {(['login', 'register'] as const).map((authMode) => {
                  const selected = mode === authMode;
                  return (
                    <Pressable
                      key={authMode}
                      onPress={() => {
                        setMode(authMode);
                        setError(null);
                      }}
                      style={({ pressed }) => [
                        styles.segmentButton,
                        selected && styles.segmentButtonActive,
                        pressed && styles.pressed,
                      ]}>
                      <Text
                        style={[
                          styles.segmentText,
                          selected && styles.segmentTextActive,
                        ]}>
                        {authMode === 'login' ? 'Sign In' : 'Register'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Username</Text>
                <TextInput
                  value={username}
                  onChangeText={setUsername}
                  placeholder="Enter username"
                  placeholderTextColor={Theme.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="username"
                  style={styles.input}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Passkey</Text>
                <TextInput
                  value={passkey}
                  onChangeText={setPasskey}
                  placeholder="Enter passkey"
                  placeholderTextColor={Theme.textMuted}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="password"
                  onSubmitEditing={handleAuthSubmit}
                  style={styles.input}
                />
              </View>

              <Pressable
                onPress={handleAuthSubmit}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.primaryButton,
                  (pressed || submitting) && styles.pressed,
                ]}>
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    {mode === 'login' ? 'Sign In' : 'Create Account'}
                  </Text>
                )}
              </Pressable>
            </View>
          )}
        </View>

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {notice ? (
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.doneButton, pressed && styles.pressed]}>
          <Text style={styles.doneButtonText}>Done</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: Theme.bgMain,
  },
  container: {
    padding: 16,
    gap: 16,
  },
  card: {
    backgroundColor: Theme.bgCard,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Theme.border,
    padding: 16,
    gap: 12,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: Theme.textMuted,
  },
  cardSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: Theme.textMuted,
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 10,
  },
  segmentButton: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: Theme.border,
    backgroundColor: Theme.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  segmentButtonActive: {
    backgroundColor: Theme.teal,
    borderColor: Theme.teal,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.textMain,
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  mutedText: {
    fontSize: 14,
    color: Theme.textMuted,
  },
  signedInBox: {
    gap: 12,
  },
  userBadge: {
    backgroundColor: Theme.bgStrip,
    borderRadius: 10,
    padding: 12,
    gap: 2,
  },
  userBadgeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.textMuted,
  },
  usernameText: {
    fontSize: 17,
    fontWeight: '700',
    color: Theme.textMain,
  },
  signOutButton: {
    height: 44,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: Theme.danger,
    backgroundColor: Theme.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.danger,
  },
  form: {
    gap: 12,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.textMain,
  },
  input: {
    height: 44,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: Theme.border,
    backgroundColor: Theme.bgInput,
    paddingHorizontal: 12,
    fontSize: 15,
    color: Theme.textMain,
  },
  primaryButton: {
    height: 44,
    borderRadius: 8,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  errorBanner: {
    backgroundColor: Theme.dangerBg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Theme.danger,
    padding: 12,
  },
  errorText: {
    fontSize: 14,
    fontWeight: '500',
    color: Theme.danger,
  },
  noticeBanner: {
    backgroundColor: Theme.tealLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Theme.teal,
    padding: 12,
  },
  noticeText: {
    fontSize: 14,
    fontWeight: '500',
    color: Theme.teal,
  },
  doneButton: {
    height: 44,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: Theme.border,
    backgroundColor: Theme.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.textMain,
  },
  pressed: {
    opacity: 0.75,
  },
});
