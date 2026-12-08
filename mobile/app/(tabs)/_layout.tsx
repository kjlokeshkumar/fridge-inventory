import { Link, Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { Theme } from '@/constants/Theme';

function BrandHeaderTitle() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ fontSize: 20 }}>👨‍🍳</Text>
      <Text style={{ fontSize: 18, fontWeight: '700', color: Theme.textMain }}>
        Sourashtra <Text style={{ color: Theme.teal }}>Chef</Text>
      </Text>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Theme.teal,
        tabBarInactiveTintColor: Theme.textMuted,
        tabBarStyle: {
          backgroundColor: Theme.bgCard,
          borderTopColor: Theme.border,
        },
        headerStyle: {
          backgroundColor: Theme.bgMain,
        },
        headerTintColor: Theme.textMain,
        headerTitle: () => <BrandHeaderTitle />,
        sceneStyle: {
          backgroundColor: Theme.bgMain,
        },
        headerRight: () => (
          <Link href="/modal" asChild>
            <Pressable
              accessibilityLabel="Account & Settings"
              style={({ pressed }) => ({
                marginRight: 16,
                opacity: pressed ? 0.6 : 1,
              })}>
              <SymbolView
                name={{
                  ios: 'person.crop.circle',
                  android: 'account_circle',
                  web: 'account_circle',
                }}
                size={24}
                tintColor={Theme.teal}
              />
            </Pressable>
          </Link>
        ),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Kitchen',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'refrigerator',
                android: 'kitchen',
                web: 'kitchen',
              }}
              size={24}
              tintColor={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: 'Scan',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'camera',
                android: 'photo_camera',
                web: 'photo_camera',
              }}
              size={24}
              tintColor={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="recipes"
        options={{
          title: 'Recipes',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'book',
                android: 'restaurant_menu',
                web: 'restaurant_menu',
              }}
              size={24}
              tintColor={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}
