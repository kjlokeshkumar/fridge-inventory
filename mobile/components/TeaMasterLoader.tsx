import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { type AppTheme, Fonts, SoftShadow } from '@/constants/Theme';

interface TeaMasterLoaderProps {
  theme: AppTheme;
  caption: string;
}

/**
 * Animated Meter-Tea (Aathu Tea) loader:
 * Alternately raises one stainless-steel tea pot high above the other,
 * pouring a tall steaming stream straight into the lower pot with frothy splash.
 */
export function TeaMasterLoader({ theme, caption }: TeaMasterLoaderProps) {
  const cycle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(cycle, {
        toValue: 1,
        duration: 2600,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [cycle]);

  // Phase 1 (0.05..0.45): Left pot rises high & pours right into Right pot
  // Phase 2 (0.55..0.95): Right pot rises high & pours left into Left pot
  const leftY = cycle.interpolate({
    inputRange: [0, 0.14, 0.42, 0.54, 0.9, 1],
    outputRange: [0, -74, -74, 4, 4, 0],
  });
  const leftX = cycle.interpolate({
    inputRange: [0, 0.14, 0.42, 0.54, 0.9, 1],
    outputRange: [0, 12, 12, 0, 0, 0],
  });
  const leftRotate = cycle.interpolate({
    inputRange: [0, 0.14, 0.42, 0.52, 1],
    outputRange: ['0deg', '58deg', '58deg', '0deg', '0deg'],
  });

  const rightY = cycle.interpolate({
    inputRange: [0, 0.46, 0.62, 0.9, 1],
    outputRange: [4, 4, -74, -74, 4],
  });
  const rightX = cycle.interpolate({
    inputRange: [0, 0.46, 0.62, 0.9, 1],
    outputRange: [0, 0, -12, -12, 0],
  });
  const rightRotate = cycle.interpolate({
    inputRange: [0, 0.46, 0.62, 0.9, 1],
    outputRange: ['0deg', '0deg', '-58deg', '-58deg', '0deg'],
  });

  // Left -> Right tall tea stream (aligned from tilted left pot lip down into right pot)
  const leftStreamOpacity = cycle.interpolate({
    inputRange: [0, 0.12, 0.17, 0.39, 0.44, 1],
    outputRange: [0, 0, 1, 1, 0, 0],
  });
  const leftStreamScaleY = cycle.interpolate({
    inputRange: [0, 0.12, 0.2, 0.39, 0.44, 1],
    outputRange: [0.1, 0.1, 1, 1, 0.1, 0.1],
  });

  // Right -> Left tall tea stream (aligned from tilted right pot lip down into left pot)
  const rightStreamOpacity = cycle.interpolate({
    inputRange: [0, 0.6, 0.65, 0.87, 0.92, 1],
    outputRange: [0, 0, 1, 1, 0, 0],
  });
  const rightStreamScaleY = cycle.interpolate({
    inputRange: [0, 0.6, 0.68, 0.87, 0.92, 1],
    outputRange: [0.1, 0.1, 1, 1, 0.1, 0.1],
  });

  // Froth splash pulse on the receiving pot
  const rightFrothScale = cycle.interpolate({
    inputRange: [0, 0.16, 0.3, 0.42, 1],
    outputRange: [0.75, 1.12, 1.24, 0.8, 0.75],
  });
  const leftFrothScale = cycle.interpolate({
    inputRange: [0, 0.64, 0.78, 0.9, 1],
    outputRange: [0.75, 1.12, 1.24, 0.8, 0.75],
  });

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.stage,
          {
            backgroundColor: theme.bgCard,
            borderColor: theme.border,
          },
        ]}
      >
        {/* Subtle warm Madurai stall backdrop glow */}
        <View style={[styles.backdropGlow, { backgroundColor: theme.bgStrip }]} />

        {/* Tall Stream: Left High Pot -> Right Low Pot */}
        <Animated.View
          style={[
            styles.teaStream,
            styles.streamToRight,
            {
              opacity: leftStreamOpacity,
              transform: [{ rotate: '-10deg' }, { scaleY: leftStreamScaleY }],
            },
          ]}
        >
          <View style={styles.teaStreamCore} />
        </Animated.View>

        {/* Tall Stream: Right High Pot -> Left Low Pot */}
        <Animated.View
          style={[
            styles.teaStream,
            styles.streamToLeft,
            {
              opacity: rightStreamOpacity,
              transform: [{ rotate: '10deg' }, { scaleY: rightStreamScaleY }],
            },
          ]}
        >
          <View style={styles.teaStreamCore} />
        </Animated.View>

        {/* Two Stainless Steel Tea Pots */}
        <View style={styles.potsRow}>
          {/* Left Pot */}
          <Animated.View
            style={[
              styles.potWrap,
              {
                transform: [
                  { translateX: leftX },
                  { translateY: leftY },
                  { rotate: leftRotate },
                ],
              },
            ]}
          >
            <View style={styles.potHandleLeft} />
            <View style={styles.potBody}>
              <View style={styles.potRim} />
              <View style={styles.potHighlight} />
              <Animated.View
                style={[
                  styles.potFroth,
                  { transform: [{ scaleX: leftFrothScale }] },
                ]}
              />
              <View style={styles.potTea} />
            </View>
          </Animated.View>

          {/* Right Pot */}
          <Animated.View
            style={[
              styles.potWrap,
              {
                transform: [
                  { translateX: rightX },
                  { translateY: rightY },
                  { rotate: rightRotate },
                ],
              },
            ]}
          >
            <View style={styles.potBody}>
              <View style={styles.potRim} />
              <View style={styles.potHighlight} />
              <Animated.View
                style={[
                  styles.potFroth,
                  { transform: [{ scaleX: rightFrothScale }] },
                ]}
              />
              <View style={styles.potTea} />
            </View>
            <View style={styles.potHandleRight} />
          </Animated.View>
        </View>
      </View>

      <Text style={[styles.caption, { color: theme.teal }]}>{caption}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  stage: {
    width: 184,
    height: 168,
    borderRadius: 26,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 18,
    overflow: 'hidden',
    ...SoftShadow,
  },
  backdropGlow: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 68,
    top: 16,
    opacity: 0.45,
  },
  potsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    width: 118,
  },
  potWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  potBody: {
    width: 36,
    height: 44,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    backgroundColor: '#E5E7EB',
    borderWidth: 1.5,
    borderColor: '#6B7280',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  potRim: {
    position: 'absolute',
    top: 0,
    left: -2,
    right: -2,
    height: 5,
    backgroundColor: '#F9FAFB',
    borderBottomWidth: 1,
    borderBottomColor: '#9CA3AF',
  },
  potHighlight: {
    position: 'absolute',
    top: 6,
    bottom: 4,
    left: 5,
    width: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    zIndex: 2,
  },
  potFroth: {
    height: 6,
    backgroundColor: '#FEF3C7',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  potTea: {
    height: 18,
    backgroundColor: '#B45309',
  },
  potHandleLeft: {
    width: 8,
    height: 20,
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 6,
    borderWidth: 2,
    borderRightWidth: 0,
    borderColor: '#6B7280',
    marginRight: -1,
  },
  potHandleRight: {
    width: 8,
    height: 20,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 6,
    borderWidth: 2,
    borderLeftWidth: 0,
    borderColor: '#6B7280',
    marginLeft: -1,
  },
  teaStream: {
    position: 'absolute',
    top: 56,
    width: 7,
    height: 82,
    borderRadius: 4,
    backgroundColor: '#C26D23',
    alignItems: 'center',
    overflow: 'hidden',
    zIndex: 1,
  },
  teaStreamCore: {
    width: 2.5,
    height: '100%',
    backgroundColor: '#FDE68A',
    opacity: 0.9,
  },
  streamToRight: {
    right: 52,
  },
  streamToLeft: {
    left: 52,
  },
  caption: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    textAlign: 'center',
  },
});
