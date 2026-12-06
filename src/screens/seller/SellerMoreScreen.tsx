import { useCallback, useState, type ReactNode } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { BarChart3, Bell, ChevronRight, Crown, Gavel, LogOut, ShoppingBag, Store, UserRound, Wallet, Settings, Eye } from 'lucide-react-native';
import { authApi, sellerApi, sellerSubscriptionApi, type ReputationInfo, type SellerShopProfile, type SellerSubscriptionData } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { imageUrl } from '@/utils/rewore';
import { SellerTabHeader, k } from './kit';

export function SellerMoreScreen() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [shop, setShop] = useState<SellerShopProfile | null>(null);
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [rep, setRep] = useState<ReputationInfo | null>(null);

  useFocusEffect(
    useCallback(() => {
      sellerApi.shopProfile().then((r) => setShop(r.data)).catch(() => undefined);
      sellerSubscriptionApi.get().then((r) => setSub(r.data)).catch(() => undefined);
      authApi.reputation().then((r) => setRep(r.data)).catch(() => undefined);
    }, [])
  );

  const premium = sub?.effectivePlan === 'PREMIUM';
  const avatar = imageUrl(user?.avatar);

  const confirmLogout = () =>
    Alert.alert('Đăng xuất', 'Bạn muốn đăng xuất khỏi tài khoản người bán?', [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => void logout() },
    ]);

  return (
    <View style={k.root}>
      <SellerTabHeader kicker="Shop" title="Quản lý shop" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 16, paddingBottom: 32 }}>
        <View style={s.profile}>
          {avatar ? <Image source={{ uri: avatar }} style={s.avatar} /> : <View style={[s.avatar, s.avatarEmpty]}><Store size={26} color={ed.primary} /></View>}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={s.shopName} numberOfLines={1}>{shop?.shopName ?? user?.name}</Text>
            <Text style={k.muted} numberOfLines={1}>{user?.email}</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
              <View style={[s.badge, premium ? { backgroundColor: '#F6E7B8' } : null]}>
                <Text style={[s.badgeText, premium ? { color: '#8A6400' } : null]}>{premium ? 'SELLER PRO' : 'Gói FREE'}</Text>
              </View>
              {rep ? (
                <View style={[s.badge, { backgroundColor: '#E7EFD9' }]}>
                  <Text style={[s.badgeText, { color: '#3D4A22' }]}>Uy tín {rep.score}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <Group title="Bán hàng">
          <Row icon={<Gavel size={19} color={ed.primary} />} label="Đấu giá của shop" sub={premium ? `${sub?.monthlyAuctionsUsed ?? 0}/${sub?.monthlyAuctionLimit ?? 4} phiên tháng này` : 'Cần gói Premium'} onPress={() => router.push('/seller/auctions')} />
          <Row icon={<BarChart3 size={19} color={ed.primary} />} label="Báo cáo doanh thu" onPress={() => router.push('/seller/reports')} />
          <Row icon={<Wallet size={19} color={ed.primary} />} label="Ví của tôi" onPress={() => router.push('/wallet')} />
          <Row icon={<Crown size={19} color={ed.primary} />} label="Gói Seller Premium" sub={premium ? 'Đang dùng PREMIUM' : 'Nâng cấp để mở đấu giá'} onPress={() => router.push('/seller/premium')} last />
        </Group>

        <Group title="Cửa hàng">
          <Row icon={<Settings size={19} color={ed.primary} />} label="Cài đặt shop & ngân hàng" onPress={() => router.push('/seller/settings')} />
          <Row icon={<Eye size={19} color={ed.primary} />} label="Xem trang shop công khai" onPress={() => user && router.push({ pathname: '/shops/[sellerId]', params: { sellerId: user.id } })} />
          <Row icon={<UserRound size={19} color={ed.primary} />} label="Hồ sơ cá nhân" onPress={() => router.push('/account/edit')} last />
        </Group>

        <Group title="Khác">
          <Row icon={<Bell size={19} color={ed.primary} />} label="Thông báo" onPress={() => router.push('/notifications')} />
          <Row icon={<ShoppingBag size={19} color={ed.primary} />} label="Xem sàn REWORE" sub="Duyệt hàng như người mua" onPress={() => router.push('/(tabs)')} last />
        </Group>

        <TouchableOpacity style={s.logout} onPress={confirmLogout}>
          <LogOut size={18} color={ed.error} />
          <Text style={s.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.groupTitle}>{title}</Text>
      <View style={s.group}>{children}</View>
    </View>
  );
}

function Row({ icon, label, sub, onPress, last }: { icon: ReactNode; label: string; sub?: string; onPress: () => void; last?: boolean }) {
  return (
    <TouchableOpacity style={[s.row, !last && s.rowBorder]} onPress={onPress} activeOpacity={0.8}>
      <View style={s.rowIcon}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={s.rowLabel}>{label}</Text>
        {sub ? <Text style={k.muted}>{sub}</Text> : null}
      </View>
      <ChevronRight size={18} color={ed.outline} />
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: ed.card, borderRadius: 20, padding: 16, ...edShadow },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: ed.surfaceVariant },
  avatarEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: ed.primaryFixed },
  shopName: { fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface },
  badge: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: ed.secondaryContainer },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, color: ed.onSurfaceVariant },
  groupTitle: { fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 1.2, color: ed.outline, textTransform: 'uppercase', paddingHorizontal: 4 },
  group: { backgroundColor: ed.card, borderRadius: 18, ...edShadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: ed.surfaceVariant },
  rowIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: ed.surfaceLow, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontFamily: fonts.semi, fontSize: 14.5, color: ed.onSurface },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 99, borderWidth: 1, borderColor: '#E7B2AA' },
  logoutText: { fontFamily: fonts.bold, fontSize: 14.5, color: ed.error },
});
