import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { haptic } from '@/components/motion';
import { colors } from '@/components/theme';
import { useToastStore } from '@/stores/toastStore';

/** Thông báo nổi trượt lên từ dưới, kèm rung nhẹ theo loại. */
export function ToastHost() {
  const { message, type, clear } = useToastStore();
  const anim = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    if (!message) return;
    if (type === 'success') haptic.success();
    else if (type === 'error') haptic.error();
    anim.setValue(0);
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 8 }).start();
    const timer = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => clear());
    }, 3000);
    return () => clearTimeout(timer);
  }, [anim, clear, message, type]);

  if (!message) return null;

  return (
    <SafeAreaView pointerEvents="none" style={styles.host}>
      <Animated.View
        style={[
          styles.toast,
          type === 'error' && styles.error,
          type === 'success' && styles.success,
          { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] },
        ]}
      >
        <Text style={styles.text}>{message}</Text>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 16, right: 16, bottom: 20 },
  toast: {
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 16,
    backgroundColor: colors.ink,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  text: { color: colors.paper, fontWeight: '700', textAlign: 'center' },
  error: { backgroundColor: colors.danger },
  success: { backgroundColor: colors.sage },
});
