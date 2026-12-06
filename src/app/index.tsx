import { Redirect } from 'expo-router';
import { hasSellerAccess, useAuthStore } from '@/stores/authStore';

// Người bán (admin cấp tài khoản) vào thẳng kênh người bán; còn lại vào giao diện mua sắm.
// Tab Home hỗ trợ khách (chưa đăng nhập); các tab cần đăng nhập tự chặn bằng tabPress.
export default function IndexRoute() {
  const user = useAuthStore((s) => s.user);
  return <Redirect href={(hasSellerAccess(user) ? '/seller' : '/(tabs)') as never} />;
}
