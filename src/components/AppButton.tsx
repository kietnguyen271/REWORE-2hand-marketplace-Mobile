import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '@/components/theme';

type Props = {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  style?: ViewStyle;
};

/** Nút dùng chung: co lại khi bấm, rung nhẹ, nút chính có nền gradient. */
export function AppButton({ title, onPress, variant = 'primary', disabled, loading, icon, style }: Props) {
  const scale = useState(() => new Animated.Value(1))[0];
  const spring = (to: number) => Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 7 }).start();
  const isPrimary = variant === 'primary';
  const content = (
    <>
      {loading ? <ActivityIndicator color={isPrimary ? colors.paper : colors.terracotta} /> : icon}
      <Text style={[styles.text, !isPrimary && styles.secondaryText, variant === 'danger' && styles.dangerText]}>{title}</Text>
    </>
  );

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPressIn={() => spring(0.96)}
      onPressOut={() => spring(1)}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        onPress?.();
      }}
      style={style}
    >
      <Animated.View style={[styles.shell, isPrimary && styles.primaryShadow, (disabled || loading) && styles.disabled, { transform: [{ scale }] }]}>
        {isPrimary ? (
          <LinearGradient colors={[colors.terracotta, colors.terracottaDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.base}>
            {content}
          </LinearGradient>
        ) : (
          <Animated.View style={[styles.base, styles[variant]]}>{content}</Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shell: { borderRadius: 999 },
  base: {
    minHeight: 48,
    borderRadius: 999,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryShadow: {
    shadowColor: colors.terracottaDark,
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  primary: {},
  secondary: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  danger: {
    backgroundColor: '#F7E7E2',
    borderWidth: 1,
    borderColor: '#E5BDB4',
  },
  text: {
    color: colors.paper,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  secondaryText: {
    color: colors.terracotta,
  },
  dangerText: {
    color: colors.danger,
  },
  disabled: {
    opacity: 0.45,
  },
});
