import React, { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

interface StepOperationIconProps {
  icon: string;
  label: string;
  size?: number;
}

export function StepOperationIcon({ icon, label, size = 18 }: StepOperationIconProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    const isSpin = label === 'Grind';
    progress.value = withRepeat(
      isSpin
        ? withTiming(1, { duration: 1600, easing: Easing.linear })
        : withSequence(
            withTiming(1, { duration: 650, easing: Easing.inOut(Easing.ease) }),
            withTiming(0, { duration: 650, easing: Easing.inOut(Easing.ease) })
          ),
      -1,
      false
    );
  }, [label, progress]);

  const animatedStyle = useAnimatedStyle(() => {
    const p = progress.value;

    switch (label) {
      case 'Grind':
        return { transform: [{ rotate: `${p * 360}deg` }] };
      case 'Chop':
        return {
          transform: [
            { translateY: -4 * p },
            { rotate: `${-14 * p}deg` },
          ],
        };
      case 'Pour':
        return {
          transform: [{ rotate: `${-22 * p}deg` }, { translateY: 2 * p }],
        };
      case 'Temper & Roast':
        return {
          transform: [
            { translateY: -3 * p },
            { rotate: `${10 * (p - 0.5)}deg` },
          ],
        };
      case 'Prep & Mix':
        return {
          transform: [
            { translateX: 4 * (p - 0.5) },
            { rotate: `${12 * (p - 0.5)}deg` },
          ],
        };
      case 'Pressure Cook':
        return {
          transform: [{ translateY: -3 * p }, { scale: 1 + 0.08 * p }],
        };
      case 'Heat':
      case 'Cook':
        return {
          transform: [{ scale: 1 + 0.16 * p }, { translateY: -2 * p }],
        };
      case 'Extract & Strain':
        return {
          transform: [{ scale: 1 - 0.14 * p }],
        };
      default:
        return {
          transform: [{ translateY: -2.5 * p }],
        };
    }
  });

  return (
    <Animated.View style={[styles.wrap, animatedStyle]}>
      <Text style={{ fontSize: size }}>{icon}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
});
