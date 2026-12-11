import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { type AppTheme, Fonts, getAppTheme, HoverShadow, SoftShadow } from '@/constants/Theme';
import { type AppVibe, getAppVibe, setAppVibe } from '@/lib/i18n';
import {
  type AuthUser,
  type SpiceLevel,
  API_BASE_URL,
  fetchProfiles,
  fetchSession,
  getLanguage,
  loginWithAppleToken,
  loginWithGoogleToken,
  logoutAccount,
  requestGoogleNonce,
  setLanguage,
  trackUserEvent,
  updateProfilePrefs,
} from '@/lib/api';

type LanguageOption = 'English' | 'Tamil';

const FEEDBACK_TOPICS = [
  'Love the 7-Day Meal Plan',
  'Great Madurai Comedy Vibe',
  'Easy Kitchen & To-Buy Sync',
  'Scan Accuracy Improvement',
  'Add More Sourashtra Recipes',
  'Speed / UI Suggestion',
] as const;

const FEEDBACK_EMAIL = 'kjlokeshkumar@gmail.com';

const GOOGLE_CLIENT_ID =
  (Constants.expoConfig?.extra?.googleClientId as string | undefined) ||
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
  '';

function extractIdToken(url: string): string | null {
  const hashIdx = url.indexOf('#');
  const queryIdx = url.indexOf('?');
  const fragment = hashIdx >= 0 ? url.slice(hashIdx + 1) : queryIdx >= 0 ? url.slice(queryIdx + 1) : '';
  if (!fragment) return null;
  const params = new URLSearchParams(fragment);
  return params.get('id_token');
}

export default function ModalScreen() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [language, setLanguageState] = useState<LanguageOption>('English');
  const [vibe, setVibeState] = useState<AppVibe>('classic');
  const [submitting, setSubmitting] = useState(false);
  const [appleAuthAvailable, setAppleAuthAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [profileId, setProfileId] = useState<number | null>(null);
  const [householdSize, setHouseholdSize] = useState(2);
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel>('medium');
  const theme = useMemo(() => getAppTheme(vibe), [vibe]);
  const styles = useMemo(() => createStyles(theme), [theme]);

  const incomingUrl = Linking.useURL();

  useEffect(() => {
    const idToken = incomingUrl ? extractIdToken(incomingUrl) : null;
    if (!idToken || user || submitting) return;

    let active = true;
    setSubmitting(true);
    setError(null);
    loginWithGoogleToken(idToken)
      .then((res) => {
        if (!active) return;
        if (res.success && res.user) {
          setUser(res.user);
          setNotice('Signed in with Google.');
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      })
      .finally(() => {
        if (active) setSubmitting(false);
      });

    return () => {
      active = false;
    };
  }, [incomingUrl, user, submitting]);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    void AppleAuthentication.isAvailableAsync()
      .then((available) => {
        if (active) setAppleAuthAvailable(available);
      })
      .catch(() => {
        if (active) setAppleAuthAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadInitialState() {
      const [langResult, vibeResult, sessionResult, savedHouse, savedSpice] = await Promise.allSettled([
        getLanguage(),
        getAppVibe(),
        fetchSession(),
        AsyncStorage.getItem('householdSizeV1'),
        AsyncStorage.getItem('spiceLevelV1'),
      ]);

      if (!active) return;

      if (langResult.status === 'fulfilled') {
        setLanguageState(langResult.value);
      }

      if (vibeResult.status === 'fulfilled') {
        setVibeState(vibeResult.value);
      }

      if (savedHouse.status === 'fulfilled' && savedHouse.value) {
        const n = Number(savedHouse.value);
        if (Number.isInteger(n) && n >= 1 && n <= 12) setHouseholdSize(n);
      }
      if (savedSpice.status === 'fulfilled' && (savedSpice.value === 'mild' || savedSpice.value === 'medium' || savedSpice.value === 'spicy')) {
        setSpiceLevel(savedSpice.value);
      }

      if (sessionResult.status === 'fulfilled' && sessionResult.value.success) {
        setUser(sessionResult.value.user ?? null);
        try {
          const profRes = await fetchProfiles();
          const first = profRes.profiles?.[0];
          if (active && first) {
            setProfileId(first.id);
            if (first.householdSize) setHouseholdSize(first.householdSize);
            if (first.spiceLevel) setSpiceLevel(first.spiceLevel);
          }
        } catch {
          // ignore if no profile yet
        }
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
      trackUserEvent('language_selected', { language: next });
      setNotice(`Language set to ${next}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save language.');
    }
  }

  async function handleSelectVibe(next: AppVibe) {
    setError(null);
    setVibeState(next);
    try {
      await setAppVibe(next);
      trackUserEvent('theme_selected', { vibe: next });
      setNotice(
        next === 'madurai'
          ? 'Theme set to Madurai Comedy Vibes!'
          : 'Theme set to Classic 3D.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save theme.');
    }
  }

  async function handleAppleSignIn() {
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) {
        throw new Error('Apple did not return an identity token.');
      }

      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
        .filter(Boolean)
        .join(' ')
        .trim();

      const authRes = await loginWithAppleToken(
        credential.identityToken,
        fullName || null,
        credential.email || null,
      );
      if (!authRes.success || !authRes.user) {
        throw new Error('Apple Sign-In failed.');
      }

      setUser(authRes.user);
      setNotice('Signed in with Apple.');
      router.replace('/(tabs)');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'ERR_REQUEST_CANCELED') {
        setNotice('Apple Sign-In was canceled.');
        return;
      }
      setError(err instanceof Error ? err.message : 'Apple Sign-In failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const nonceRes = await requestGoogleNonce();
      const clientId = GOOGLE_CLIENT_ID || nonceRes.clientId || '';
      if (!clientId) {
        throw new Error('Google Sign-In Client ID is not configured on the server.');
      }
      if (!nonceRes.success || !nonceRes.nonce) {
        throw new Error('Unable to start Google Sign-In.');
      }

      const initialUrl = incomingUrl || (await Linking.getInitialURL()) || '';
      const redirectUri = initialUrl.startsWith('exp://')
        ? initialUrl.split('#')[0].split('?')[0]
        : __DEV__
          ? 'exp://127.0.0.1:8081'
          : Linking.createURL('/');
      const state = `mobile_redirect=${encodeURIComponent(redirectUri)}`;
      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth` +
        `?client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent(`${API_BASE_URL}/auth/google/callback`)}` +
        `&response_type=id_token` +
        `&scope=${encodeURIComponent('openid email profile')}` +
        `&prompt=select_account` +
        `&state=${encodeURIComponent(state)}` +
        `&nonce=${encodeURIComponent(nonceRes.nonce)}`;

      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
      if (result.type !== 'success' || !result.url) {
        if (result.type === 'cancel' || result.type === 'dismiss') {
          setNotice('Google Sign-In was canceled.');
          return;
        }
        throw new Error('Google Sign-In did not complete.');
      }

      const idToken = extractIdToken(result.url);
      if (!idToken) {
        throw new Error('Google did not return an ID token.');
      }

      const authRes = await loginWithGoogleToken(idToken);
      if (!authRes.success || !authRes.user) {
        throw new Error('Google Sign-In failed.');
      }

      setUser(authRes.user);
      setNotice('Signed in with Google.');
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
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

  const handleUpdateHousehold = async (nextSize: number) => {
    const clamped = Math.max(1, Math.min(12, nextSize));
    setHouseholdSize(clamped);
    await AsyncStorage.setItem('householdSizeV1', String(clamped));
    if (profileId) {
      void updateProfilePrefs({ id: profileId, householdSize: clamped }).catch(() => {});
    }
  };

  const handleUpdateSpice = async (nextSpice: SpiceLevel) => {
    setSpiceLevel(nextSpice);
    await AsyncStorage.setItem('spiceLevelV1', nextSpice);
    if (profileId) {
      void updateProfilePrefs({ id: profileId, spiceLevel: nextSpice }).catch(() => {});
    }
  };

  const toggleFeedbackTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic]
    );
  };

  const handleSendFeedbackEmail = async () => {
    setError(null);
    const appVersion = Constants.expoConfig?.version || '1.25.0';
    const subject = encodeURIComponent(`Sourashtra Chef Feedback (v${appVersion})`);
    const lines = [
      'Hi Lokesh,',
      '',
      'Selected Appreciation / Improvements:',
      ...(selectedTopics.length > 0 ? selectedTopics.map((t) => `- ${t}`) : ['- General Feedback']),
      '',
      'Additional Notes:',
      feedbackNote.trim() || '(None)',
      '',
      `App: v${appVersion} (${Platform.OS}) | Language: ${language} | Theme: ${vibe}`,
    ];
    const body = encodeURIComponent(lines.join('\n'));
    const mailtoUrl = `mailto:${FEEDBACK_EMAIL}?subject=${subject}&body=${body}`;
    try {
      const supported = await Linking.canOpenURL(mailtoUrl);
      if (!supported) {
        setError(`No email app found. You can email suggestions to ${FEEDBACK_EMAIL}.`);
        return;
      }
      await Linking.openURL(mailtoUrl);
      setNotice('Opened your email app with your feedback!');
    } catch {
      setError(`Could not open email app. Please email ${FEEDBACK_EMAIL}.`);
    }
  };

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
          <Text style={styles.sectionLabel}>APP THEME / VIBE</Text>
          <Text style={styles.cardSubtitle}>
            Choose Classic 3D or playful Madurai Comedy Vibes captions.
          </Text>
          <View style={styles.segmentedRow}>
            {(
              [
                { id: 'classic', label: 'Classic 3D' },
                { id: 'madurai', label: 'Madurai Comedy' },
              ] as const
            ).map((option) => {
              const selected = vibe === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => handleSelectVibe(option.id)}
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
                    {option.label}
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
              <ActivityIndicator color={theme.teal} />
              <Text style={styles.mutedText}>Checking session...</Text>
            </View>
          ) : user ? (
            <View style={styles.signedInBox}>
              <View style={styles.userBadge}>
                <Text style={styles.userBadgeLabel}>Signed in as</Text>
                <Text style={styles.usernameText}>
                  {user.displayName || user.email || user.username}
                </Text>
              </View>
              <Pressable
                onPress={handleLogout}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.signOutButton,
                  (pressed || submitting) && styles.pressed,
                ]}>
                {submitting ? (
                  <ActivityIndicator color={theme.danger} />
                ) : (
                  <Text style={styles.signOutText}>Sign Out</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={styles.form}>
              <Text style={styles.cardSubtitle}>
                Sign in to sync your kitchen inventory and meal plans across devices.
              </Text>
              {appleAuthAvailable && (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                  buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                  cornerRadius={10}
                  style={{ width: '100%', height: 48 }}
                  onPress={() => {
                    if (!submitting) void handleAppleSignIn();
                  }}
                />
              )}
              <Pressable
                onPress={handleGoogleSignIn}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.googleButton,
                  (pressed || submitting) && styles.pressed,
                ]}
                accessibilityLabel="Continue with Google">
                {submitting ? (
                  <ActivityIndicator color="#1F1F1F" />
                ) : (
                  <>
                    <Image
                      source={require('@/assets/icons/google-g.png')}
                      style={styles.googleLogo}
                      resizeMode="contain"
                    />
                    <Text style={styles.googleButtonText}>Continue with Google</Text>
                  </>
                )}
              </Pressable>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>KITCHEN PROFILE</Text>
          <Text style={styles.cardSubtitle}>
            Customize household servings and your preferred spice level.
          </Text>
          <View style={styles.householdRow}>
            <Text style={styles.householdLabel}>Household Size</Text>
            <View style={styles.householdStepper}>
              <Pressable
                onPress={() => void handleUpdateHousehold(householdSize - 1)}
                style={styles.householdStepBtn}
                accessibilityLabel="Decrease household size"
              >
                <Text style={styles.householdStepText}>−</Text>
              </Pressable>
              <Text style={styles.householdValue}>{householdSize}</Text>
              <Pressable
                onPress={() => void handleUpdateHousehold(householdSize + 1)}
                style={styles.householdStepBtn}
                accessibilityLabel="Increase household size"
              >
                <Text style={styles.householdStepText}>+</Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.segmentedRow}>
            {(
              [
                { id: 'mild', label: 'Mild' },
                { id: 'medium', label: 'Medium' },
                { id: 'spicy', label: 'Madurai Hot' },
              ] as const
            ).map((option) => {
              const selected = spiceLevel === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => void handleUpdateSpice(option.id)}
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
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>FEEDBACK & SUGGESTIONS</Text>
          <Text style={styles.cardSubtitle}>
            Tap what you loved or what we can improve, and send it straight to the developer.
          </Text>
          <View style={styles.feedbackChipsWrap}>
            {FEEDBACK_TOPICS.map((topic) => {
              const active = selectedTopics.includes(topic);
              return (
                <Pressable
                  key={topic}
                  onPress={() => toggleFeedbackTopic(topic)}
                  style={({ pressed }) => [
                    styles.feedbackChip,
                    active && styles.feedbackChipActive,
                    pressed && styles.pressed,
                  ]}>
                  <Text
                    style={[
                      styles.feedbackChipText,
                      active && styles.feedbackChipTextActive,
                    ]}>
                    {active ? `✓ ${topic}` : topic}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={feedbackNote}
            onChangeText={setFeedbackNote}
            placeholder="Any recipe ideas, bugs, or suggestions..."
            placeholderTextColor={theme.textMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            style={styles.feedbackInput}
          />
          <Pressable
            onPress={handleSendFeedbackEmail}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
            <Text style={styles.primaryButtonText}>Send Suggestions via Email</Text>
          </Pressable>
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

const createStyles = (Theme: AppTheme) =>
  StyleSheet.create({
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
    ...SoftShadow,
  },
  sectionLabel: {
    fontSize: 22,
    fontFamily: Fonts.heading,
    letterSpacing: 0.4,
    color: Theme.textMain,
  },
  cardSubtitle: {
    fontSize: 16,
    fontFamily: Fonts.regular,
    lineHeight: 22,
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
  googleButton: {
    height: 48,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#747775',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  googleLogo: {
    width: 20,
    height: 20,
  },
  googleButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F1F1F',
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
    borderRadius: 10,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    ...HoverShadow,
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
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Theme.border,
    backgroundColor: Theme.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    ...SoftShadow,
  },
  doneButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.textMain,
  },
  householdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  householdLabel: {
    fontSize: 16,
    fontFamily: Fonts.semibold,
    color: Theme.textMain,
  },
  householdStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  householdStepBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Theme.bgInput,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...SoftShadow,
  },
  householdStepText: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: Theme.textMain,
  },
  householdValue: {
    minWidth: 24,
    textAlign: 'center',
    fontSize: 17,
    fontFamily: Fonts.bold,
    color: Theme.teal,
  },
  feedbackChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  feedbackChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: Theme.bgInput,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  feedbackChipActive: {
    backgroundColor: Theme.tealLight,
    borderColor: Theme.teal,
  },
  feedbackChipText: {
    fontSize: 13,
    fontFamily: Fonts.semibold,
    color: Theme.textMuted,
  },
  feedbackChipTextActive: {
    color: Theme.teal,
    fontFamily: Fonts.bold,
  },
  feedbackInput: {
    minHeight: 78,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: Theme.bgInput,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    fontFamily: Fonts.regular,
    color: Theme.textMain,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
});
