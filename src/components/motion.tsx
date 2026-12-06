import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '@/components/theme';

/** Nút/thẻ bấm có hiệu ứng co lại + rung nhẹ (cảm giác "bấm thật"). */
export function PressableScale({
  children,
  style,
  scaleTo = 0.96,
  haptic = true,
  onPress,
  ...rest
}: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle>; scaleTo?: number; haptic?: boolean }) {
  const scale = useState(() => new Animated.Value(1))[0];
  const animate = (to: number) => Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        animate(scaleTo);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        animate(1);
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) void Haptics.selectionAsync().catch(() => undefined);
        onPress?.(e);
      }}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Hiện dần + trượt lên khi xuất hiện; truyền index để các thẻ trong danh sách hiện nối tiếp nhau. */
export function FadeInUp({ children, index = 0, style, distance = 14 }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle>; distance?: number }) {
  const progress = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 380,
      delay: Math.min(index, 10) * 55,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress, index]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Khung chờ tải có ánh sáng lướt qua. */
export function Shimmer({ style }: { style?: StyleProp<ViewStyle> }) {
  const x = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [x]);
  return (
    <View style={[styles.shimmerBase, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-220, 220] }) }] }]}>
        <LinearGradient colors={['transparent', 'rgba(255,255,255,0.55)', 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

/** Danh sách thẻ chờ tải (thay cho vòng quay đơn điệu). */
export function ListSkeleton({ rows = 4, height = 96 }: { rows?: number; height?: number }) {
  return (
    <View style={{ gap: 12 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[styles.skeletonCard, { height }]}>
          <Shimmer style={styles.skeletonThumb} />
          <View style={{ flex: 1, gap: 8 }}>
            <Shimmer style={styles.skeletonLine} />
            <Shimmer style={[styles.skeletonLine, { width: '55%' }]} />
            <Shimmer style={[styles.skeletonLine, { width: '35%' }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Chấm đỏ nhấp nháy (LIVE). */
export function PulseDot({ color = '#E0412F', size = 8 }: { color?: string; size?: number }) {
  const pulse = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={{ width: size * 2.4, height: size * 2.4, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: size * 2.4,
          height: size * 2.4,
          borderRadius: size * 1.2,
          backgroundColor: color,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
        }}
      />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </View>
  );
}

/** Nền gradient thương hiệu cho các khối nổi bật (số dư ví, phiên đấu giá...). */
export function BrandGradient({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient colors={['#3B2A20', '#5A3826', colors.terracotta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={style}>
      {children}
    </LinearGradient>
  );
}

export const haptic = {
  success: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined),
  error: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined),
  light: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined),
};

/** Bóng đổ mềm thống nhất cho thẻ. */
export const softShadow = {
  shadowColor: '#3B2A20',
  shadowOpacity: 0.08,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
} as const;

const styles = StyleSheet.create({
  shimmerBase: { overflow: 'hidden', backgroundColor: '#EFE5DA', borderRadius: 10 },
  skeletonCard: { flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: colors.line },
  skeletonThumb: { width: 72, height: 72, borderRadius: 14 },
  skeletonLine: { height: 12, width: '80%' },
});
