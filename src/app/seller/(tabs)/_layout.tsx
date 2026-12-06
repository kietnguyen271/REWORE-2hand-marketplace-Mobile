import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LayoutDashboard, MessageCircle, Package, ReceiptText, Store } from 'lucide-react-native';
import { fonts } from '@/components/theme';

// Thanh tab riêng của người bán (tách khỏi giao diện người mua), giống menu Seller bên web.
export default function SellerTabsLayout() {
  const insets = useSafeAreaInsets();
  const icon = (Icon: typeof Package) =>
    function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
      return <Icon color={color as string} strokeWidth={focused ? 2.4 : 1.9} size={22} />;
    };
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#974226',
        tabBarInactiveTintColor: '#55433D',
        tabBarActiveBackgroundColor: '#EDE1D2',
        tabBarStyle: {
          backgroundColor: '#FFF1E8',
          borderTopWidth: 0,
          height: 74 + insets.bottom,
          paddingTop: 8,
          paddingBottom: 8 + insets.bottom,
          paddingHorizontal: 4,
          shadowColor: '#231A11',
          shadowOpacity: 0.06,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -4 },
          elevation: 8,
        },
        tabBarItemStyle: { borderRadius: 16, marginHorizontal: 1, paddingVertical: 4 },
        tabBarLabelStyle: { fontFamily: fonts.semi, fontSize: 11, lineHeight: 15, marginTop: 2 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Tổng quan', tabBarIcon: icon(LayoutDashboard) }} />
      <Tabs.Screen name="products" options={{ title: 'Kho hàng', tabBarIcon: icon(Package) }} />
      <Tabs.Screen name="orders" options={{ title: 'Đơn hàng', tabBarIcon: icon(ReceiptText) }} />
      <Tabs.Screen name="messages" options={{ title: 'Tin nhắn', tabBarIcon: icon(MessageCircle) }} />
      <Tabs.Screen name="more" options={{ title: 'Shop', tabBarIcon: icon(Store) }} />
    </Tabs>
  );
}
