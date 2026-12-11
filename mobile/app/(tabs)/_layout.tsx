import { Link, Tabs } from 'expo-router';
import { Image, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, ProfileBadge } from '@/components/AppIcon';
import { AppTheme, Fonts } from '@/constants/Theme';
import { setAppVibe, useMobileCopy } from '@/lib/i18n';

function BrandHeaderTitle({ theme, isMadurai }: { theme: AppTheme; isMadurai: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Image
        source={require('@/assets/images/icon.png')}
        style={{
          width: 26,
          height: 26,
          borderRadius: 6,
          borderWidth: isMadurai ? 1.5 : 0,
          borderColor: theme.accentGold,
        }}
        resizeMode="cover"
      />
      <Text style={{ fontSize: 23, fontFamily: Fonts.headingBold, letterSpacing: 0.3, color: theme.textMain }}>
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
  const { copy, vibe, theme } = useMobileCopy();
  const isMadurai = vibe === 'madurai';

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.tabBarActiveText,
        tabBarInactiveTintColor: theme.tabBarInactiveText,
        tabBarStyle: {
          backgroundColor: theme.tabBarBg,
          borderTopColor: isMadurai ? theme.rickshawYellow : theme.border,
          borderTopWidth: isMadurai ? 2 : 1,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontFamily: Fonts.semibold,
        },
        headerStyle: {
          backgroundColor: theme.headerBg,
        },
        headerTintColor: theme.textMain,
        headerTitle: () => <BrandHeaderTitle theme={theme} isMadurai={isMadurai} />,
        sceneStyle: {
          backgroundColor: theme.bgMain,
        },
        headerRightContainerStyle: {
          paddingRight: 16,
        },
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {isMadurai && (
              <Pressable
                onPress={() => {
                  void setAppVibe('classic');
                }}
                accessibilityLabel="Madurai Comedy theme active. Tap to switch back to Classic 3D."
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: theme.sareeMaroon,
                  borderWidth: 1.5,
                  borderColor: theme.rickshawYellow,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 999,
                  opacity: pressed ? 0.75 : 1,
                })}>
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 3.5,
                    backgroundColor: theme.rickshawYellow,
                  }}
                />
                <Text
                  style={{
                    fontSize: 11,
                    fontFamily: Fonts.bold,
                    color: theme.rickshawYellow,
                  }}>
                  Madurai ✕
                </Text>
              </Pressable>
            )}
            <Link href="/modal" asChild>
              <Pressable
                accessibilityLabel="Account & Settings"
                style={({ pressed }) => ({
                  padding: 2,
                  borderRadius: 20,
                  opacity: pressed ? 0.7 : 1,
                })}>
                <ProfileBadge
                  size={34}
                  bgColor={isMadurai ? theme.sareeMaroon : '#1F1A17'}
                  borderColor={isMadurai ? theme.rickshawYellow : '#D97706'}
                />
              </Pressable>
            </Link>
          </View>
        ),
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
    </Tabs>
  );
}
