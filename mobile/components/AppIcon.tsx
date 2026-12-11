import React from 'react';
import { Image, ImageStyle, StyleProp, View } from 'react-native';

const ICON_SOURCES = {
  kitchen: require('@/assets/icons/kitchen.png'),
  scan: require('@/assets/icons/scan.png'),
  recipes: require('@/assets/icons/recipes.png'),
  fridge: require('@/assets/icons/fridge.png'),
  pantry: require('@/assets/icons/pantry.png'),
  available: require('@/assets/icons/available.png'),
  toBuy: require('@/assets/icons/to-buy.png'),
  alerts: require('@/assets/icons/alerts.png'),
  account: require('@/assets/icons/account.png'),
  chef: require('@/assets/icons/chef.png'),
  breakfast: require('@/assets/icons/breakfast.png'),
  lunch: require('@/assets/icons/lunch.png'),
  snack: require('@/assets/icons/snack.png'),
  dinner: require('@/assets/icons/dinner.png'),
  veg: require('@/assets/icons/veg.png'),
  nonveg: require('@/assets/icons/nonveg.png'),
  bothDiet: require('@/assets/icons/both-diet.png'),
} as const;

export type AppIconName = keyof typeof ICON_SOURCES;

interface AppIconProps {
  name: AppIconName;
  size?: number;
  dimmed?: boolean;
  style?: StyleProp<ImageStyle>;
}

export function AppIcon({ name, size = 20, dimmed = false, style }: AppIconProps) {
  return (
    <Image
      source={ICON_SOURCES[name]}
      style={[
        {
          width: size,
          height: size,
          opacity: dimmed ? 0.65 : 1,
        },
        style,
      ]}
      resizeMode="contain"
    />
  );
}

/**
 * Sleek athletic / NBA-style geometric profile badge (crisp at every DPI, zero generic clipart).
 */
export function ProfileBadge({
  size = 34,
  bgColor = '#1F1A17',
  borderColor = '#D97706',
}: {
  size?: number;
  bgColor?: string;
  borderColor?: string;
}) {
  const headSize = Math.round(size * 0.31);
  const bodyWidth = Math.round(size * 0.56);
  const bodyHeight = Math.round(size * 0.28);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bgColor,
        borderWidth: 1.5,
        borderColor,
        alignItems: 'center',
        justifyContent: 'flex-end',
        overflow: 'hidden',
        shadowColor: '#000000',
        shadowOpacity: 0.16,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
      }}
    >
      <View
        style={{
          width: headSize,
          height: headSize,
          borderRadius: headSize / 2,
          backgroundColor: '#FFFDF6',
          marginBottom: Math.max(2, Math.round(size * 0.06)),
        }}
      />
      <View
        style={{
          width: bodyWidth,
          height: bodyHeight,
          borderTopLeftRadius: bodyWidth / 2,
          borderTopRightRadius: bodyWidth / 2,
          backgroundColor: '#FFFDF6',
        }}
      />
    </View>
  );
}
