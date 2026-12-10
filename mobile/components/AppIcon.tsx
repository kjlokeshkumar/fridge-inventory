import React from 'react';
import { Image, ImageStyle, StyleProp } from 'react-native';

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
