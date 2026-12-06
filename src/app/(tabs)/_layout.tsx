import { useState } from 'react';
import { Tabs, router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GateModal } from '@/components/GateModal';
import { colors, fonts } from '@/components/theme';
import { hasSellerAccess, useAuthStore } from '@/stores/authStore';
import { Home, CalendarDays, Gavel, MessageCircle, Store, User as UserIcon } from 'lucide-react-native';

/** Small terracotta lock dot for tabs that require login */
function LockDot() {
  return (
    <View
      style={{
        position: 'absolute',
        top: -3,
        right: -6,
        width: 11,
        height: 11,
        borderRadius: 6,
        backgroundColor: colors.terracotta,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: colors.paper,
      }}
    />
  );
}

export default function TabsLayout() {
  const user = useAuthStore((state) => state.user);
  const isGuest = !user;
  const insets = useSafeAreaInsets();

  const [gateVisible, setGateVisible] = useState(false);
  const [gateFeature, setGateFeature] = useState<string | undefined>();

  const showGate = (feature: string) => {
    setGateFeature(feature);
    setGateVisible(true);
  };

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          // Thanh tab theo bản thiết kế: nền kem ấm, tab đang chọn là viên bo tròn màu be.
          tabBarActiveTintColor: '#974226',
          tabBarInactiveTintColor: '#55433D',
          tabBarActiveBackgroundColor: '#EDE1D2',
          tabBarStyle: {
            backgroundColor: '#FFF1E8',
            borderTopWidth: 0,
            height: 74 + insets.bottom,
            paddingTop: 8,
            paddingBottom: 8 + insets.bottom,
            paddingHorizontal: 8,
            shadowColor: '#231A11',
            shadowOpacity: 0.06,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: -4 },
            elevation: 8,
          },
          tabBarItemStyle: {
            borderRadius: 16,
            marginHorizontal: 4,
            paddingVertical: 4,
          },
          tabBarLabelStyle: {
            fontFamily: fonts.semi,
            fontSize: 11.5,
            lineHeight: 15,
            marginTop: 2,
          },
        }}
      >
        {/* 1 - Home (accessible by guests) */}
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, focused }) => <Home color={color} strokeWidth={focused ? 2.4 : 1.9} size={22} />,
          }}
        />

        {/* 2 - Lịch Drop (accessible by guests – view only) */}
        <Tabs.Screen
          name="drops"
          options={{
            title: 'Lịch Drop',
            tabBarIcon: ({ color, focused }) => <CalendarDays color={color} strokeWidth={focused ? 2.4 : 1.9} size={22} />,
          }}
        />

        {/* 3 - Đấu giá (requires auth) */}
        <Tabs.Screen
          name="auctions"
          options={{
            title: 'Đấu giá',
            tabBarIcon: ({ color, focused }) => (
              <View>
                <Gavel color={color} strokeWidth={focused ? 2.4 : 1.9} size={22} />
                {isGuest && <LockDot />}
              </View>
            ),
          }}
          listeners={{
            tabPress: (e) => {
              if (isGuest) {
                e.preventDefault();
                showGate('Đấu giá');
              }
            },
          }}
        />

        {/* 4 - Tin nhắn (requires auth) */}
        <Tabs.Screen
          name="cart"
          options={{
            title: 'Tin nhắn',
            tabBarIcon: ({ color, focused }) => (
              <View>
                <MessageCircle color={color} strokeWidth={focused ? 2.4 : 1.9} size={22} />
                {isGuest && <LockDot />}
              </View>
            ),
          }}
          listeners={{
            tabPress: (e) => {
              if (isGuest) {
                e.preventDefault();
                showGate('Tin nhắn');
              }
            },
          }}
        />

        {/* 5 - Cá nhân (requires auth) */}
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Cá nhân',
            tabBarIcon: ({ color, focused }) => (
              <View>
                <UserIcon color={color} strokeWidth={focused ? 2.4 : 1.9} size={22} />
                {isGuest && <LockDot />}
              </View>
            ),
          }}
          listeners={{
            tabPress: (e) => {
              if (isGuest) {
                e.preventDefault();
                showGate('Trang cá nhân');
              }
            },
          }}
        />

        {/* Hidden tabs */}
        <Tabs.Screen name="wishlist" options={{ href: null }} />
        <Tabs.Screen
          name="seller-studio"
          options={{
            title: 'Kênh bán',
            href: hasSellerAccess(user) ? '/(tabs)/seller-studio' : null,
            tabBarIcon: ({ color, focused }) => <Store color={color} strokeWidth={focused ? 2.4 : 1.9} size={22} />,
          }}
          listeners={{
            // Người bán có giao diện riêng: bấm tab này là chuyển sang kênh người bán.
            tabPress: (e) => {
              e.preventDefault();
              router.replace('/seller' as never);
            },
          }}
        />
      </Tabs>

      {/* Gate Modal – shown when guest taps a locked tab */}
      <GateModal
        visible={gateVisible}
        featureName={gateFeature}
        onClose={() => setGateVisible(false)}
      />
    </>
  );
}


