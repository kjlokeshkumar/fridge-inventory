import { router, Tabs } from 'expo-router';
import { Image, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, ProfileBadge } from '@/components/AppIcon';
import { AppTheme, Fonts } from '@/constants/Theme';
import { setLanguage, trackUserEvent } from '@/lib/api';
import { setAppVibe, useMobileCopy } from '@/lib/i18n';

function BrandHeaderTitle({ theme, isMadurai }: { theme: AppTheme; isMadurai: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Image
        source={require('@/assets/images/icon.png')}
        style={{
          width: 36,
          height: 36,
          borderRadius: 9,
          borderWidth: isMadurai ? 1.5 : 1,
          borderColor: isMadurai ? theme.rickshawYellow : theme.accentGold,
        }}
        resizeMode="cover"
      />
      <Text style={{ fontSize: 24, fontFamily: Fonts.headingBold, letterSpacing: 0.3, color: theme.textMain }}>
        Sourashtra <Text style={{ color: theme.teal, fontFamily: Fonts.headingBold }}>Chef</Text>
      </Text>
      {isMadurai && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 2 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.sareeMaroon }} />
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.rickshawYellow }} />
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.gopuramTeal }} />
        </View>
      )}
    </View>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 12) + 8;
  const { lang, copy, vibe, theme } = useMobileCopy();
  const isMadurai = vibe === 'madurai';

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.tabBarActiveText,
        tabBarInactiveTintColor: theme.tabBarInactiveText,
        tabBarStyle: {
          backgroundColor: theme.tabBarBg,
          borderTopColor: isMadurai ? theme.rickshawYellow : theme.accentGold,
          borderTopWidth: 2,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 10.5,
          fontFamily: Fonts.semibold,
        },
        headerStyle: {
          backgroundColor: theme.headerBg,
        },
        headerTintColor: theme.textMain,
        headerTitleAlign: 'center',
        headerTitle: () => <BrandHeaderTitle theme={theme} isMadurai={isMadurai} />,
        sceneStyle: {
          backgroundColor: theme.bgMain,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: copy.tabKitchen,
          tabBarIcon: ({ focused }) => (
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 2,
                borderRadius: 12,
                backgroundColor: focused ? theme.tabBarActivePill : 'transparent',
              }}>
              <AppIcon name="kitchen" size={24} dimmed={!focused} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: copy.tabScan,
          tabBarIcon: ({ focused }) => (
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 2,
                borderRadius: 12,
                backgroundColor: focused ? theme.tabBarActivePill : 'transparent',
              }}>
              <AppIcon name="scan" size={24} dimmed={!focused} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="recipes"
        options={{
          title: copy.tabRecipes,
          tabBarIcon: ({ focused }) => (
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 2,
                borderRadius: 12,
                backgroundColor: focused ? theme.tabBarActivePill : 'transparent',
              }}>
              <AppIcon name="recipes" size={24} dimmed={!focused} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="lang"
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            const nextLang = lang === 'Tamil' ? 'English' : 'Tamil';
            void setLanguage(nextLang);
            trackUserEvent('language_selected', { language: nextLang, source: 'tab_bar' });
          },
        }}
        options={{
          title: lang === 'Tamil' ? 'தமிழ்' : 'English',
          tabBarAccessibilityLabel: 'Switch between Tamil and English',
          tabBarIcon: () => (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 7,
                paddingVertical: 3,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: isMadurai ? theme.rickshawYellow : theme.accentGold,
                backgroundColor: theme.tabBarActivePill,
              }}>
              <Text
                style={{
                  fontSize: 11,
                  fontFamily: Fonts.bold,
                  color: lang === 'Tamil' ? theme.tabBarActiveText : theme.tabBarInactiveText,
                }}>
                த
              </Text>
              <Text
                style={{
                  fontSize: 10,
                  fontFamily: Fonts.regular,
                  color: theme.tabBarInactiveText,
                }}>
                /
              </Text>
              <Text
                style={{
                  fontSize: 11,
                  fontFamily: Fonts.bold,
                  color: lang === 'English' ? theme.tabBarActiveText : theme.tabBarInactiveText,
                }}>
                EN
              </Text>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="theme-toggle"
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            const nextVibe = isMadurai ? 'classic' : 'madurai';
            void setAppVibe(nextVibe);
            trackUserEvent('theme_selected', { vibe: nextVibe, source: 'tab_bar' });
          },
        }}
        options={{
          title: isMadurai ? 'Madurai' : 'Classic',
          tabBarAccessibilityLabel: 'Switch between Classic 3D and Madurai Comedy theme',
          tabBarIcon: () => (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 7,
                paddingVertical: 5,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: isMadurai ? theme.rickshawYellow : theme.accentGold,
                backgroundColor: isMadurai ? theme.sareeMaroon : theme.tabBarActivePill,
              }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isMadurai ? theme.rickshawYellow : '#266972' }} />
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isMadurai ? '#FFFFFF' : theme.accentGold }} />
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isMadurai ? theme.gopuramTeal : '#FAF4E8' }} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/modal');
          },
        }}
        options={{
          title: 'Account',
          tabBarAccessibilityLabel: 'Open Account and Settings',
          tabBarIcon: () => (
            <ProfileBadge
              size={24}
              bgColor={isMadurai ? theme.sareeMaroon : '#1F1A17'}
              borderColor={isMadurai ? theme.rickshawYellow : '#D97706'}
            />
          ),
        }}
      />
    </Tabs>
  );
}
