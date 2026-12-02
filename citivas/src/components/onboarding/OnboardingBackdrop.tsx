import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

/**
 * One vivid colour scheme per onboarding slide. Each slide gets its own
 * full-bleed gradient so the background swipes with the content.
 */
export interface OnboardingPalette {
  /** Top-left stop */
  from: string;
  /** Middle stop */
  via: string;
  /** Bottom-right stop */
  to: string;
  /** Highlight colour used for the accented word, dots and glow */
  accent: string;
  /** Primary ambient glow */
  glow: string;
  /** Secondary ambient glow */
  glowAlt: string;
}

export const ONBOARDING_PALETTES: OnboardingPalette[] = [
  {
    // 1 — Your City. Unlocked. (deep ocean blue → electric blue)
    from: '#062A63',
    via: '#1256B8',
    to: '#3B82F6',
    accent: '#FFC145',
    glow: '#38BDF8',
    glowAlt: '#F59E0B',
  },
  {
    // 2 — One App. Every City. (teal → emerald)
    from: '#03302F',
    via: '#0F766E',
    to: '#14B8A6',
    accent: '#FDE68A',
    glow: '#34D399',
    glowAlt: '#22D3EE',
  },
  {
    // 3 — Everything You Need (violet → orchid)
    from: '#2E0A5E',
    via: '#7C3AED',
    to: '#C084FC',
    accent: '#FDE047',
    glow: '#E879F9',
    glowAlt: '#6366F1',
  },
  {
    // 4 — Pay Together (sunset orange → marigold)
    from: '#5C1A08',
    via: '#EA580C',
    to: '#F59E0B',
    accent: '#FFE8A3',
    glow: '#FB7185',
    glowAlt: '#FBBF24',
  },
  {
    // 5 — Ready to Explore? (midnight indigo → celebratory violet)
    from: '#120A3C',
    via: '#4338CA',
    to: '#7C3AED',
    accent: '#FFC145',
    glow: '#A78BFA',
    glowAlt: '#22D3EE',
  },
];

const SPARKLES = [
  { top: '13%', left: '9%', size: 5, opacity: 0.9 },
  { top: '22%', left: '84%', size: 7, opacity: 0.7 },
  { top: '44%', left: '5%', size: 4, opacity: 0.6 },
  { top: '9%', left: '62%', size: 6, opacity: 0.8 },
  { top: '72%', left: '88%', size: 5, opacity: 0.65 },
  { top: '84%', left: '14%', size: 4, opacity: 0.5 },
  { top: '60%', left: '95%', size: 4, opacity: 0.55 },
];

interface OnboardingBackdropProps {
  palette: OnboardingPalette;
  index: number;
  active: boolean;
}

/**
 * Full-bleed gradient with soft light blooms, drifting bokeh orbs and
 * twinkling specks. Decoration animates only while its slide is active so a
 * five-page pager never runs five sets of loops at once.
 */
export function OnboardingBackdrop({ palette, index, active }: OnboardingBackdropProps) {
  const drift = useRef(new Animated.Value(0)).current;
  const twinkle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      drift.stopAnimation();
      twinkle.stopAnimation();
      drift.setValue(0);
      twinkle.setValue(0);
      return;
    }

    const driftLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 6200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 6200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const twinkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(twinkle, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );

    driftLoop.start();
    twinkleLoop.start();

    return () => {
      driftLoop.stop();
      twinkleLoop.stop();
    };
  }, [active, drift, twinkle]);

  const orbADrift = {
    transform: [
      { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -22] }) },
      { translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, 12] }) },
    ],
  };
  const orbBDrift = {
    transform: [
      { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) },
      { translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) },
    ],
  };
  const sparklePulse = {
    opacity: twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
    transform: [
      { scale: twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.15] }) },
    ],
  };

  const bgId = `ob-bg-${index}`;
  const glowAId = `ob-glow-a-${index}`;
  const glowBId = `ob-glow-b-${index}`;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={palette.from} />
            <Stop offset="55%" stopColor={palette.via} />
            <Stop offset="100%" stopColor={palette.to} />
          </LinearGradient>
          <RadialGradient id={glowAId} cx="16%" cy="8%" r="68%">
            <Stop offset="0%" stopColor={palette.glow} stopOpacity={0.55} />
            <Stop offset="55%" stopColor={palette.glow} stopOpacity={0.18} />
            <Stop offset="100%" stopColor={palette.glow} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={glowBId} cx="92%" cy="86%" r="58%">
            <Stop offset="0%" stopColor={palette.glowAlt} stopOpacity={0.34} />
            <Stop offset="60%" stopColor={palette.glowAlt} stopOpacity={0.1} />
            <Stop offset="100%" stopColor={palette.glowAlt} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${bgId})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${glowAId})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${glowBId})`} />
      </Svg>

      {/* Bokeh orbs — soft translucent discs that drift slowly */}
      <Animated.View
        style={[
          styles.orb,
          {
            width: 190,
            height: 190,
            borderRadius: 95,
            top: -50,
            left: -70,
            backgroundColor: 'rgba(255,255,255,0.12)',
          },
          orbADrift,
        ]}
      />
      <Animated.View
        style={[
          styles.orb,
          {
            width: 260,
            height: 260,
            borderRadius: 130,
            bottom: -120,
            right: -110,
            backgroundColor: 'rgba(255,255,255,0.08)',
          },
          orbBDrift,
        ]}
      />
      <Animated.View
        style={[
          styles.orb,
          {
            width: 110,
            height: 110,
            borderRadius: 55,
            top: '46%',
            right: -36,
            backgroundColor: palette.accent,
            opacity: 0.14,
          },
          orbADrift,
        ]}
      />

      {/* Twinkling specks */}
      <Animated.View style={[StyleSheet.absoluteFill, sparklePulse]}>
        {SPARKLES.map((sparkle, i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              top: sparkle.top as any,
              left: sparkle.left as any,
              width: sparkle.size,
              height: sparkle.size,
              borderRadius: sparkle.size / 2,
              backgroundColor: i % 2 === 0 ? '#FFFFFF' : palette.accent,
              opacity: sparkle.opacity,
            }}
          />
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  orb: {
    position: 'absolute',
  },
});
