import { Link, Tabs } from 'expo-router';
import { Image, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, ProfileBadge } from '@/components/AppIcon';
import { Fonts, Theme } from '@/constants/Theme';
import { useMobileCopy } from '@/lib/i18n';

function BrandHeaderTitle() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Image
        source={require('@/assets/images/icon.png')}
        style={{ width: 26, height: 26, borderRadius: 6 }}
        resizeMode="cover"
      />
      <Text style={{ fontSize: 18, fontFamily: Fonts.bold, color: Theme.textMain }}>
        Sourashtra <Text style={{ color: Theme.teal, fontFamily: Fonts.bold }}>Chef</Text>
      </Text>
    </View>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 12) + 8;
  const { copy } = useMobileCopy();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Theme.teal,
        tabBarInactiveTintColor: Theme.textMuted,
        tabBarStyle: {
          backgroundColor: Theme.bgCard,
          borderTopColor: Theme.border,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontFamily: Fonts.semibold,
        },
        headerStyle: {
          backgroundColor: Theme.bgMain,
        },
        headerTintColor: Theme.textMain,
        headerTitle: () => <BrandHeaderTitle />,
        sceneStyle: {
          backgroundColor: Theme.bgMain,
        },
        headerRightContainerStyle: {
          paddingRight: 16,
        },
        headerRight: () => (
          <Link href="/modal" asChild>
            <Pressable
              accessibilityLabel="Account & Settings"
              style={({ pressed }) => ({
                padding: 2,
                borderRadius: 20,
                opacity: pressed ? 0.7 : 1,
              })}>
              <ProfileBadge size={34} />
            </Pressable>
          </Link>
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
                backgroundColor: focused ? Theme.tealLight : 'transparent',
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
                backgroundColor: focused ? Theme.tealLight : 'transparent',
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
                backgroundColor: focused ? Theme.tealLight : 'transparent',
              }}>
              <AppIcon name="recipes" size={24} dimmed={!focused} />
            </View>
          ),
        }}
      />
    </Tabs>
  );
}
