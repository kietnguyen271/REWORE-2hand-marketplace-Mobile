import { Redirect, Stack } from 'expo-router';
import { colors } from '@/components/theme';
import { hasSellerAccess, useAuthStore } from '@/stores/authStore';

// Kênh người bán: chỉ tài khoản SELLER đã được admin duyệt mới vào được.
export default function SellerLayout() {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Redirect href="/(auth)/login" />;
  if (!hasSellerAccess(user)) return <Redirect href="/(tabs)/profile" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ivory } }} />;
}
