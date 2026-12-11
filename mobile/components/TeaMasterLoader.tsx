import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { type AppTheme, Fonts, SoftShadow } from '@/constants/Theme';

interface TeaMasterLoaderProps {
  theme: AppTheme;
  caption: string;
}

/**
 * Animated Madurai "Tea Shop Anna" Meter-Tea (Aathu Tea) loader:
 * Alternately lifts the left and right stainless-steel tumblers high,
 * pouring a steaming frothy tea stream from one cup to the other.
 */
export function TeaMasterLoader({ theme, caption }: TeaMasterLoaderProps) {
  const cycle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(cycle, {
        toValue: 1,
        duration: 2200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [cycle]);

  // Left tumbler: high + tilted during 0.08..0.42, low during 0.52..0.92
  const leftY = cycle.interpolate({
    inputRange: [0, 0.14, 0.4, 0.52, 0.88, 1],
    outputRange: [8, -42, -42, 10, 10, 8],
  });
  const leftRotate = cycle.interpolate({
    inputRange: [0, 0.14, 0.4, 0.52, 1],
    outputRange: ['0deg', '42deg', '42deg', '0deg', '0deg'],
  });

  // Right tumbler: low during 0..0.48, high + tilted during 0.58..0.90
  const rightY = cycle.interpolate({
    inputRange: [0, 0.46, 0.6, 0.86, 1],
    outputRange: [10, 10, -42, -42, 10],
  });
  const rightRotate = cycle.interpolate({
    inputRange: [0, 0.46, 0.6, 0.86, 1],
    outputRange: ['0deg', '0deg', '-42deg', '-42deg', '0deg'],
  });

  // Pouring stream from Left -> Right
  const leftPourOpacity = cycle.interpolate({
    inputRange: [0, 0.12, 0.18, 0.38, 0.44, 1],
    outputRange: [0, 0, 1, 1, 0, 0],
  });

  // Pouring stream from Right -> Left
  const rightPourOpacity = cycle.interpolate({
    inputRange: [0, 0.56, 0.62, 0.84, 0.9, 1],
    outputRange: [0, 0, 1, 1, 0, 0],
  });

  // Subtle shoulder sway for Tea Master Anna
  const annaSway = cycle.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['0deg', '-5deg', '0deg', '5deg', '0deg'],
  });

  // Rising steam bob
  const steamY = cycle.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, -8, 0],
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
        {/* Tea Master Anna silhouette & towel */}
        <Animated.View
          style={[
            styles.annaWrap,
            { transform: [{ rotate: annaSway }] },
          ]}
        >
          <View style={[styles.annaHead, { backgroundColor: '#6B3F2A' }]}>
            <View style={styles.annaMustache} />
          </View>
          <View style={[styles.annaBody, { backgroundColor: theme.teal }]}>
            <View style={[styles.annaTowel, { backgroundColor: '#FFFDF6' }]} />
          </View>
        </Animated.View>

        {/* Left -> Right Tea Stream */}
        <Animated.View
          style={[
            styles.pourStream,
            styles.pourLeftToRight,
            { opacity: leftPourOpacity },
          ]}
        />

        {/* Right -> Left Tea Stream */}
        <Animated.View
          style={[
            styles.pourStream,
            styles.pourRightToLeft,
            { opacity: rightPourOpacity },
          ]}
        />

        {/* Steam wisps */}
        <Animated.Text
          style={[
            styles.steamText,
            { transform: [{ translateY: steamY }] },
          ]}
        >
          ♨️
        </Animated.Text>

        {/* Left & Right Stainless Steel Tumblers */}
        <View style={styles.tumblersRow}>
          <Animated.View
            style={[
              styles.tumbler,
              {
                transform: [{ translateY: leftY }, { rotate: leftRotate }],
              },
            ]}
          >
            <View style={styles.tumblerRim} />
            <View style={styles.teaFill} />
          </Animated.View>

          <Animated.View
            style={[
              styles.tumbler,
              {
                transform: [{ translateY: rightY }, { rotate: rightRotate }],
              },
            ]}
          >
            <View style={styles.tumblerRim} />
            <View style={styles.teaFill} />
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
    width: 172,
    height: 144,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 18,
    overflow: 'hidden',
    ...SoftShadow,
  },
  annaWrap: {
    position: 'absolute',
    top: 12,
    alignItems: 'center',
    opacity: 0.92,
  },
  annaHead: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 4,
  },
  annaMustache: {
    width: 14,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#1E120D',
  },
  annaBody: {
    width: 44,
    height: 26,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    marginTop: 2,
    overflow: 'hidden',
    alignItems: 'flex-end',
  },
  annaTowel: {
    width: 11,
    height: 26,
    marginRight: 5,
    opacity: 0.95,
  },
  steamText: {
    position: 'absolute',
    bottom: 46,
    fontSize: 16,
    opacity: 0.75,
  },
  tumblersRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    width: 96,
  },
  tumbler: {
    width: 24,
    height: 30,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: '#D1D5DB',
    borderWidth: 1.5,
    borderColor: '#6B7280',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  tumblerRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: '#F3F4F6',
  },
  teaFill: {
    height: 16,
    backgroundColor: '#B45309',
    borderTopWidth: 2,
    borderTopColor: '#FDE68A',
  },
  pourStream: {
    position: 'absolute',
    bottom: 24,
    width: 5,
    height: 62,
    borderRadius: 3,
    backgroundColor: '#D97706',
    borderLeftWidth: 1.5,
    borderLeftColor: '#FEF3C7',
  },
  pourLeftToRight: {
    transform: [{ rotate: '-28deg' }],
  },
  pourRightToLeft: {
    transform: [{ rotate: '28deg' }],
  },
  caption: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    textAlign: 'center',
  },
});
