import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Platform,
  useWindowDimensions,
  ActivityIndicator,
  NativeSyntheticEvent,
  NativeScrollEvent,
  ListRenderItemInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Path } from 'react-native-svg';
import { ArrowRight } from '../lib/icons';
import { useAuth } from '../contexts/AuthContext';
import {
  DISPLAY_FONT,
  BODY_FONT,
  SkylineIllustration,
  NigeriaMapIllustration,
  CategoriesGridIllustration,
  SplitBillIllustration,
  ReadyIllustration,
} from '../components/onboarding/OnboardingIllustrations';
import {
  OnboardingBackdrop,
  ONBOARDING_PALETTES,
} from '../components/onboarding/OnboardingBackdrop';

export const ONBOARDING_SEEN_KEY = '@citivas/has_seen_onboarding';

interface OnboardingSlide {
  id: string;
  headline: string;
  /** Part of the headline painted in the slide's accent colour */
  accentWord: string;
  subtext: string;
  isFinal?: boolean;
}

const SLIDES: OnboardingSlide[] = [
  {
    id: 'unlock',
    headline: 'Your City. Unlocked.',
    accentWord: 'Unlocked.',
    subtext:
      'Discover the best hotels, restaurants, events and more — wherever you are in Nigeria.',
  },
  {
    id: 'cities',
    headline: 'One App. Every City.',
    accentWord: 'Every City.',
    subtext:
      "Land in Lagos today, Abuja tomorrow — Citivas adapts automatically to show you what's best right where you are.",
  },
  {
    id: 'all-in-one',
    headline: 'Everything You Need, In One Place',
    accentWord: 'In One Place',
    subtext:
      'Book hotels and short-lets, find the best restaurants, grab event tickets, and shop the marketplace — all verified, all in Citivas.',
  },
  {
    id: 'split-pay',
    headline: 'Pay Together, Hassle\u2011Free',
    accentWord: 'Hassle\u2011Free',
    subtext:
      'Split any bill with a friend and pay securely with your Citivas Wallet — no more chasing people for their half.',
  },
  {
    id: 'ready',
    headline: 'Ready to Explore?',
    accentWord: 'Explore?',
    subtext: 'Create your account and start discovering Citivas today.',
    isFinal: true,
  },
];

function FlatGoogleMark() {
  return (
    <View style={styles.googleBadge}>
      <Svg width={18} height={18} viewBox="0 0 24 24">
        <Path
          d="M21.8 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.49a4.69 4.69 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.48z"
          fill="#4285F4"
        />
        <Path
          d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.97-3.45.97-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A10 10 0 0 0 12 22z"
          fill="#34A853"
        />
        <Path
          d="M6.3 13.74A5.99 5.99 0 0 1 5.98 12c0-.6.11-1.19.32-1.74V7.62H2.89A10 10 0 0 0 2 12c0 1.61.39 3.14 1.09 4.49l3.21-2.75z"
          fill="#FBBC05"
        />
        <Path
          d="M12 6.06c1.5 0 2.84.51 3.9 1.52l2.92-2.92C17.05 3.01 14.74 2 12 2A10 10 0 0 0 2.89 7.62l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2z"
          fill="#EA4335"
        />
      </Svg>
    </View>
  );
}

function Headline({
  text,
  accentWord,
  accentColor,
  style,
}: {
  text: string;
  accentWord: string;
  accentColor: string;
  style: any;
}) {
  const at = accentWord ? text.indexOf(accentWord) : -1;
  if (at < 0) {
    return <Text style={style}>{text}</Text>;
  }
  return (
    <Text style={style}>
      {text.slice(0, at)}
      <Text style={{ color: accentColor }}>{accentWord}</Text>
      {text.slice(at + accentWord.length)}
    </Text>
  );
}

function StampProgressDots({
  total,
  activeIndex,
  accentColor,
  onSelect,
}: {
  total: number;
  activeIndex: number;
  accentColor: string;
  onSelect: (index: number) => void;
}) {
  return (
    <View style={styles.dotsRow} accessibilityRole="tablist">
      {Array.from({ length: total }).map((_, idx) => {
        const isActive = idx === activeIndex;
        return (
          <TouchableOpacity
            key={idx}
            onPress={() => onSelect(idx)}
            activeOpacity={0.7}
            style={[
              styles.dotTouchTarget,
              isActive && { transform: [{ rotate: '-8deg' }] },
            ]}
            accessibilityLabel={`Step ${idx + 1} of ${total}`}
            accessibilityState={{ selected: isActive }}
          >
            <Svg width={isActive ? 22 : 16} height={isActive ? 22 : 16} viewBox="0 0 24 24">
              <Circle
                cx={12}
                cy={12}
                r={9.5}
                fill={isActive ? '#FFFFFF' : 'transparent'}
                stroke={isActive ? '#FFFFFF' : 'rgba(255,255,255,0.55)'}
                strokeWidth={2}
                strokeDasharray="3.8 2.8"
              />
              {isActive && <Circle cx={12} cy={12} r={3.4} fill={accentColor} />}
            </Svg>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

interface SlideViewProps {
  item: OnboardingSlide;
  index: number;
  width: number;
  height: number;
  isActive: boolean;
  isCompactHeight: boolean;
  illustrationSize: number;
  contentMaxWidth: number;
  googleLoading: boolean;
  authError: string | null;
  onGoogle: () => void;
  onSignUpEmail: () => void;
  onSignIn: () => void;
}

function SlideView({
  item,
  index,
  width,
  height,
  isActive,
  isCompactHeight,
  illustrationSize,
  contentMaxWidth,
  googleLoading,
  authError,
  onGoogle,
  onSignUpEmail,
  onSignIn,
}: SlideViewProps) {
  const palette = ONBOARDING_PALETTES[index] ?? ONBOARDING_PALETTES[0];
  const enter = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isActive) {
      enter.setValue(0);
      halo.stopAnimation();
      halo.setValue(0);
      return;
    }

    Animated.timing(enter, {
      toValue: 1,
      duration: 620,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, {
          toValue: 1,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(halo, {
          toValue: 0,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    haloLoop.start();

    return () => haloLoop.stop();
  }, [isActive, enter, halo]);

  const motion = {
    opacity: enter,
    transform: [
      { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
      { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
    ],
  };

  const baseSize = illustrationSize;
  const cardSize =
    (item.isFinal ? Math.round(baseSize * 0.82) : baseSize) +
    (isCompactHeight ? 18 : 24);
  const drawSize = item.isFinal ? Math.round(cardSize * 1.4) : baseSize;

  const renderIllustration = () => {
    switch (item.id) {
      case 'unlock':
        return <SkylineIllustration size={drawSize} />;
      case 'cities':
        return <NigeriaMapIllustration size={drawSize} />;
      case 'all-in-one':
        return <CategoriesGridIllustration size={drawSize} />;
      case 'split-pay':
        return <SplitBillIllustration size={drawSize} />;
      case 'ready':
      default:
        return <ReadyIllustration size={drawSize} />;
    }
  };

  return (
    <View
      style={[styles.slidePage, { width, height }]}
      accessibilityElementsHidden={!isActive}
      importantForAccessibility={isActive ? 'auto' : 'no-hide-descendants'}
    >
      <OnboardingBackdrop palette={palette} index={index} active={isActive} />

      <Animated.View
        style={[
          styles.slideInner,
          { maxWidth: contentMaxWidth },
          motion,
        ]}
      >
        <View
          style={[
            styles.illustrationZone,
            isCompactHeight && styles.illustrationZoneCompact,
          ]}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              styles.haloRing,
              {
                width: cardSize + 34,
                height: cardSize + 34,
                borderRadius: (cardSize + 34) / 2,
                borderColor: palette.accent,
                opacity: halo.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.18, 0.42],
                }),
                transform: [
                  {
                    scale: halo.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.97, 1.05],
                    }),
                  },
                ],
              },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.haloRingOuter,
              {
                width: cardSize + 66,
                height: cardSize + 66,
                borderRadius: (cardSize + 66) / 2,
                borderColor: 'rgba(255,255,255,0.35)',
                transform: [
                  {
                    scale: halo.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1.03, 0.97],
                    }),
                  },
                ],
              },
            ]}
          />

          <View
            style={[
              styles.illustrationCard,
              {
                width: cardSize,
                height: cardSize,
                borderRadius: cardSize * 0.26,
                transform: [
                  {
                    translateY: halo.interpolate({
                      inputRange: [0, 1],
                      outputRange: [4, -5],
                    }),
                  },
                ],
              },
            ]}
          >
            {renderIllustration()}
          </View>
        </View>

        <View style={styles.copyZone}>
          <Headline
            text={item.headline}
            accentWord={item.accentWord}
            accentColor={palette.accent}
            style={[styles.headline, isCompactHeight && styles.headlineCompact]}
          />
          <Text style={[styles.subtext, isCompactHeight && styles.subtextCompact]}>
            {item.subtext}
          </Text>
        </View>

        {item.isFinal && (
          <View style={styles.finalActions}>
            {authError ? <Text style={styles.errorText}>{authError}</Text> : null}

            <TouchableOpacity
              style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
              onPress={onGoogle}
              disabled={googleLoading}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
            >
              {googleLoading ? (
                <ActivityIndicator color="#0F172A" size="small" />
              ) : (
                <>
                  <FlatGoogleMark />
                  <Text style={styles.googleButtonText}>Continue with Google</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.emailButton}
              onPress={onSignUpEmail}
              disabled={googleLoading}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Sign Up with Email"
            >
              <Text style={styles.emailButtonText}>Sign Up with Email</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.signInLinkRow}
              onPress={onSignIn}
              disabled={googleLoading}
              activeOpacity={0.7}
              accessibilityRole="link"
            >
              <Text style={styles.signInMuted}>
                Already have an account?{' '}
                <Text style={[styles.signInAction, { color: palette.accent }]}>
                  Sign In.
                </Text>
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

export default function OnboardingScreen() {
  const { width, height } = useWindowDimensions();
  const navigation = useNavigation<any>();
  const { loginWithGoogle } = useAuth();

  const flatListRef = useRef<FlatList<OnboardingSlide>>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isCompactHeight = height < 720;
  const illustrationSize = Math.min(
    Math.round(width * (isCompactHeight ? 0.6 : 0.68)),
    isCompactHeight ? 208 : 286
  );
  const contentMaxWidth = Math.min(width, 460);
  const isLastSlide = activeIndex === SLIDES.length - 1;
  const activePalette = ONBOARDING_PALETTES[activeIndex] ?? ONBOARDING_PALETTES[0];

  const markOnboardingSeen = useCallback(async () => {
    try {
      await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, 'true');
    } catch (_) {}
  }, []);

  const goToSlide = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(SLIDES.length - 1, index));
      setActiveIndex(clamped);
      setAuthError(null);
      flatListRef.current?.scrollToOffset({
        offset: clamped * width,
        // RN Web animates this over several seconds; jump instantly there.
        animated: Platform.OS !== 'web',
      });
      // Reaching the last slide counts as "seen", so a first-time viewer
      // never gets the tour again even if they close the app right there.
      if (clamped === SLIDES.length - 1) {
        markOnboardingSeen();
      }
    },
    [width, markOnboardingSeen]
  );

  const handleSkip = useCallback(() => {
    goToSlide(SLIDES.length - 1);
  }, [goToSlide]);

  const handleNext = useCallback(() => {
    if (activeIndex < SLIDES.length - 1) {
      goToSlide(activeIndex + 1);
    }
  }, [activeIndex, goToSlide]);

  const handleMomentumScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = e.nativeEvent.contentOffset.x;
      const nextIdx = Math.round(x / Math.max(width, 1));
      if (nextIdx >= 0 && nextIdx < SLIDES.length && nextIdx !== activeIndex) {
        setActiveIndex(nextIdx);
        setAuthError(null);
        if (nextIdx === SLIDES.length - 1) {
          markOnboardingSeen();
        }
      }
    },
    [width, activeIndex, markOnboardingSeen]
  );

  const handleContinueWithGoogle = useCallback(async () => {
    setAuthError(null);
    setGoogleLoading(true);
    try {
      await markOnboardingSeen();
      await loginWithGoogle();
    } catch (error: any) {
      if (error?.message === 'Google sign-in was cancelled') {
        setAuthError(null);
      } else if (error?.code === 'auth/unauthorized-domain') {
        setAuthError('Domain not authorized in Firebase Console.');
      } else {
        setAuthError('Could not complete Google sign-in. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  }, [loginWithGoogle, markOnboardingSeen]);

  const handleSignUpEmail = useCallback(async () => {
    await markOnboardingSeen();
    navigation.navigate('Login', { initialMode: 'signup' });
  }, [markOnboardingSeen, navigation]);

  const handleSignInLink = useCallback(async () => {
    await markOnboardingSeen();
    navigation.navigate('Login', { initialMode: 'signin' });
  }, [markOnboardingSeen, navigation]);

  const renderSlide = ({ item, index }: ListRenderItemInfo<OnboardingSlide>) => (
    <SlideView
      item={item}
      index={index}
      width={width}
      height={height}
      isActive={index === activeIndex}
      isCompactHeight={isCompactHeight}
      illustrationSize={illustrationSize}
      contentMaxWidth={contentMaxWidth}
      googleLoading={googleLoading}
      authError={authError}
      onGoogle={handleContinueWithGoogle}
      onSignUpEmail={handleSignUpEmail}
      onSignIn={handleSignInLink}
    />
  );

  return (
    <View style={[styles.container, { backgroundColor: activePalette.from }]}>
      <StatusBar style="light" />

      {/* Full-bleed swipeable pages — each carries its own gradient */}
      <FlatList
        ref={flatListRef}
        data={SLIDES}
        keyExtractor={(item) => item.id}
        renderItem={renderSlide}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        scrollEventThrottle={16}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        style={StyleSheet.absoluteFill}
      />

      <SafeAreaView
        edges={['top', 'bottom']}
        style={[StyleSheet.absoluteFill, styles.overlay]}
      >
        {/* Top bar: wordmark + Skip */}
        <View style={[styles.topBar, { maxWidth: contentMaxWidth }]}>
          <View style={styles.brandChip}>
            <View style={[styles.brandDot, { backgroundColor: activePalette.accent }]} />
            <Text style={styles.brandText}>CITIVAS</Text>
          </View>

          {!isLastSlide ? (
            <TouchableOpacity
              onPress={handleSkip}
              style={styles.skipButton}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Skip onboarding"
            >
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.skipPlaceholder} />
          )}
        </View>

        <View style={styles.flexSpacer} pointerEvents="none" />

        {/* Bottom bar: stamp dots + glow Next button */}
        <View
          style={[
            styles.bottomBar,
            { maxWidth: contentMaxWidth },
            isLastSlide && styles.bottomBarCentered,
          ]}
        >
          <StampProgressDots
            total={SLIDES.length}
            activeIndex={activeIndex}
            accentColor={activePalette.accent}
            onSelect={goToSlide}
          />

          {!isLastSlide && (
            <TouchableOpacity
              style={styles.nextCircleBtn}
              onPress={handleNext}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Next screen"
            >
              <ArrowRight size={24} color="#0F172A" strokeWidth={2.4} />
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlay: {
    paddingHorizontal: 0,
    pointerEvents: 'box-none',
  },
  flexSpacer: {
    flex: 1,
  },
  topBar: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 6,
    minHeight: 48,
  },
  brandChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  brandText: {
    fontFamily: DISPLAY_FONT,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 2.4,
    color: '#FFFFFF',
  },
  skipButton: {
    minWidth: 64,
    minHeight: 40,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
  },
  skipPlaceholder: {
    minHeight: 40,
    minWidth: 64,
  },
  skipText: {
    fontFamily: BODY_FONT,
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  slidePage: {
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 108,
  },
  slideInner: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustrationZone: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 30,
  },
  illustrationZoneCompact: {
    marginBottom: 18,
  },
  haloRing: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  haloRingOuter: {
    position: 'absolute',
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  illustrationCard: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 16 },
    elevation: 14,
  },
  copyZone: {
    alignItems: 'center',
    paddingHorizontal: 4,
    maxWidth: 360,
  },
  headline: {
    fontFamily: DISPLAY_FONT,
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 37,
    letterSpacing: -0.7,
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 12,
    textShadowColor: 'rgba(8,16,40,0.28)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  headlineCompact: {
    fontSize: 26,
    lineHeight: 32,
    marginBottom: 8,
  },
  subtext: {
    fontFamily: BODY_FONT,
    fontSize: 15.5,
    fontWeight: '500',
    lineHeight: 23,
    color: 'rgba(255,255,255,0.86)',
    textAlign: 'center',
  },
  subtextCompact: {
    fontSize: 14.5,
    lineHeight: 21,
  },
  finalActions: {
    width: '100%',
    maxWidth: 350,
    marginTop: 24,
    gap: 10,
    alignItems: 'center',
  },
  errorText: {
    fontFamily: BODY_FONT,
    fontSize: 13,
    color: '#FECACA',
    textAlign: 'center',
    marginBottom: 2,
  },
  googleButton: {
    width: '100%',
    height: 54,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  buttonDisabled: {
    opacity: 0.75,
  },
  googleBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleButtonText: {
    fontFamily: DISPLAY_FONT,
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  emailButton: {
    width: '100%',
    height: 54,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  emailButtonText: {
    fontFamily: DISPLAY_FONT,
    fontSize: 15.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  signInLinkRow: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginTop: 2,
  },
  signInMuted: {
    fontFamily: BODY_FONT,
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
  },
  signInAction: {
    fontFamily: DISPLAY_FONT,
    fontWeight: '800',
  },
  bottomBar: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 14,
    minHeight: 74,
  },
  bottomBarCentered: {
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dotTouchTarget: {
    width: 28,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextCircleBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
});
