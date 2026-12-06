/**
 * Cá nhân — theo bản Stitch: thẻ người dùng + 3 chỉ số, đơn hàng theo trạng thái, món đang giữ,
 * banner mở shop / Seller Studio, menu Mua sắm & Đấu giá, Tài khoản & Bảo vệ, đăng xuất.
 * Dữ liệu thật: điểm uy tín + lịch sử, đơn mua, phiên đấu giá đã tham gia, yêu thích, món đang giữ.
 * Sửa hồ sơ (tên, SĐT, địa chỉ nhận hàng, giới thiệu) ngay trong app.
 */
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  Check,
  ChevronRight,
  Clock,
  Flag,
  Gavel,
  Heart,
  MapPin,
  MessageSquareText,
  Package,
  PackageCheck,
  Settings,
  Shirt,
  ShieldCheck,
  Star,
  Store,
  Truck,
  UserRound,
  Wallet,
} from 'lucide-react-native';
import { authApi, bidsApi, holdsApi, ordersApi, wishlistApi, type Order, type ProductHoldItem, type ReputationInfo } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { dateTime, errorText, imageUrl, vnd } from '@/utils/rewore';

const REASON_LABELS: Record<string, string> = {
  HOLD_EXPIRED: 'Giữ hàng quá 1 giờ không mua',
  HOLD_CONVERTED: 'Mua sản phẩm đang giữ trong 1 giờ',
  COMPLETED_ORDER: 'Hoàn tất đơn hàng',
  PAID_ON_TIME: 'Thanh toán đúng hạn',
  CANCELLED_UNPAID: 'Huỷ / quá hạn thanh toán đơn',
  UNPAID_ORDER: 'Không thanh toán đơn hàng',
  AUCTION_UNPAID: 'Thắng đấu giá nhưng không thanh toán',
  SELLER_CANCEL_PAID: 'Huỷ đơn đã được thanh toán',
  LATE_SHIPMENT: 'Giao hàng quá hạn',
  SHIP_OVERDUE: 'Giao hàng quá hạn',
  ORDER_COMPLETED: 'Đơn hàng hoàn tất',
  ADMIN_ADJUST: 'Admin điều chỉnh',
};

type ProfileUser = {
  id: string;
  name?: string;
  fullName?: string;
  email: string;
  avatar?: string | null;
  bio?: string | null;
  phone?: string | null;
  address?: string | null;
  reputation?: number;
  isVerified?: boolean;
  role?: string;
  sellerStatus?: string;
  sellerStaffAccess?: unknown;
};

const reputationTier = (score: number) => {
  if (score >= 80) return { label: 'Thành viên uy tín', bg: ed.tertiaryFixed, fg: ed.onTertiaryFixedVariant };
  if (score >= 50) return { label: 'Uy tín khá', bg: ed.secondaryContainer, fg: '#4D463B' };
  return { label: 'Cần cải thiện uy tín', bg: '#FFDAD6', fg: '#93000A' };
};

export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user) as ProfileUser | null;
  const logout = useAuthStore((s) => s.logout);
  const show = useToastStore((s) => s.show);
  const [reputation, setReputation] = useState<ReputationInfo | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [holds, setHolds] = useState<ProductHoldItem[]>([]);
  const [auctionsJoined, setAuctionsJoined] = useState(0);
  const [wishCount, setWishCount] = useState(0);
  const [sheet, setSheet] = useState<'reputation' | null>(null);
  const now = useNow(1000, holds.length > 0);

  const load = useCallback(() => {
    if (!user) return;
    authApi.reputation().then((res) => setReputation(res.data)).catch(() => undefined);
    ordersApi.list({ role: 'buyer', limit: 50 }).then((res) => setOrders(res.data)).catch(() => undefined);
    holdsApi.mine().then((res) => setHolds(res.data.filter((h) => !h.orderId))).catch(() => undefined);
    wishlistApi.list({ limit: 1 }).then((res) => setWishCount(res.meta?.total ?? res.data.length)).catch(() => undefined);
    bidsApi
      .myBids({ limit: 50 })
      .then((res) => setAuctionsJoined(new Set(res.data.map((b) => b.auctionId)).size))
      .catch(() => undefined);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (!user) {
    return (
      <View style={[sty.root, { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 }]}>
        <Text style={sty.headerTitle}>Bạn chưa đăng nhập</Text>
        <TouchableOpacity style={sty.primaryBtn} onPress={() => router.push('/(auth)/login')} activeOpacity={0.9}>
          <Text style={sty.primaryBtnText}>Đăng nhập</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const name = user.name || user.fullName || user.email;
  const handle = `@${user.email.split('@')[0]}`;
  const score = reputation?.score ?? user.reputation ?? 100;
  const tier = reputationTier(score);
  const isSeller = user.role === 'SELLER' || user.sellerStatus === 'APPROVED' || Boolean(user.sellerStaffAccess);

  const count = (statuses: string[]) => orders.filter((o) => statuses.includes(o.status)).length;
  const orderTiles = [
    { key: 'pending', label: 'Chờ thanh toán', icon: Package, n: count(['PENDING']) },
    { key: 'shipping', label: 'Đang giao', icon: Truck, n: count(['SHIPPED', 'DELIVERED']) },
    { key: 'completed', label: 'Hoàn tất', icon: PackageCheck, n: 0 },
    { key: 'completed', label: 'Chờ đánh giá', icon: MessageSquareText, n: orders.filter((o) => o.status === 'COMPLETED' && !o.reviewed).length },
  ];

  const releaseHold = (hold: ProductHoldItem) =>
    Alert.alert('Huỷ giữ hàng', `Huỷ giữ "${hold.product?.title ?? 'sản phẩm'}"?`, [
      { text: 'Thôi', style: 'cancel' },
      {
        text: 'Huỷ giữ',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await holdsApi.release(hold.id);
            show(res.message, 'success');
            load();
          } catch (err) {
            show(errorText(err, 'Không huỷ được.'), 'error');
          }
        },
      },
    ]);

  const confirmLogout = () =>
    Alert.alert('Đăng xuất', 'Bạn muốn đăng xuất khỏi REWORE?', [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => void logout() },
    ]);

  const openShopInfo = () =>
    Alert.alert(
      'Bán hàng trên REWORE',
      'Tài khoản người bán do admin REWORE cấp riêng. Liên hệ đội ngũ REWORE để được cấp tài khoản shop, sau đó đăng nhập bằng tài khoản đó để dùng Seller Studio.'
    );

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />
      {/* 1. Thanh trên */}
      <View style={[sty.header, { paddingTop: insets.top + 10 }]}>
        <Text style={sty.headerTitle}>Cá nhân</Text>
        <TouchableOpacity style={sty.iconBtn} onPress={() => router.push('/account/edit')} accessibilityLabel="Cài đặt hồ sơ">
          <Settings size={22} color={ed.onSurfaceVariant} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 18 }} showsVerticalScrollIndicator={false}>
        {/* 2. Thẻ người dùng */}
        <View style={sty.card}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1, minWidth: 0 }}>
              <View>
                {user.avatar ? (
                  <Image source={{ uri: imageUrl(user.avatar) }} style={sty.avatar} />
                ) : (
                  <View style={[sty.avatar, { alignItems: 'center', justifyContent: 'center', backgroundColor: ed.primaryFixed }]}>
                    <Text style={sty.avatarInitial}>{name.charAt(0).toUpperCase()}</Text>
                  </View>
                )}
                {user.isVerified ? (
                  <View style={sty.verifiedDot}>
                    <Check size={12} color="#fff" strokeWidth={3} />
                  </View>
                ) : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={sty.name} numberOfLines={1}>{name}</Text>
                <Text style={sty.handle} numberOfLines={1}>{handle}</Text>
                <View style={[sty.tierChip, { backgroundColor: tier.bg }]}>
                  <ShieldCheck size={13} color={tier.fg} strokeWidth={2.2} />
                  <Text style={[sty.tierText, { color: tier.fg }]}>{tier.label}</Text>
                </View>
              </View>
            </View>
            <TouchableOpacity style={sty.editBtn} onPress={() => router.push('/account/edit')} activeOpacity={0.85}>
              <Text style={sty.editBtnText}>Chỉnh sửa</Text>
            </TouchableOpacity>
          </View>

          <View style={sty.statsRow}>
            <TouchableOpacity style={sty.stat} onPress={() => setSheet('reputation')}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <ShieldCheck size={16} color={ed.tertiary} strokeWidth={2.2} />
                <Text style={sty.statValue}>{score}/100</Text>
              </View>
              <Text style={sty.statLabel}>Điểm uy tín</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[sty.stat, sty.statMid]} onPress={() => router.push('/account/bids')}>
              <Text style={sty.statValue}>{auctionsJoined}</Text>
              <Text style={sty.statLabel}>Phiên đã đấu</Text>
            </TouchableOpacity>
            <TouchableOpacity style={sty.stat} onPress={() => router.push('/(tabs)/wishlist')}>
              <Text style={sty.statValue}>{wishCount}</Text>
              <Text style={sty.statLabel}>Đã thích</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 3. Đơn hàng */}
        <View style={sty.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <Text style={sty.sectionTitle}>Đơn hàng của tôi</Text>
            <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center' }} onPress={() => router.push('/orders')} hitSlop={8}>
              <Text style={sty.link}>Xem tất cả</Text>
              <ChevronRight size={16} color={ed.primary} strokeWidth={2.2} />
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {orderTiles.map((t) => {
              const Icon = t.icon;
              return (
                <TouchableOpacity key={t.label} style={sty.orderTile} onPress={() => router.push({ pathname: '/orders', params: { filter: t.key } })} activeOpacity={0.8}>
                  <View>
                    <Icon size={24} color={ed.onSurface} strokeWidth={1.8} />
                    {t.n > 0 ? (
                      <View style={sty.tileBadge}>
                        <Text style={sty.tileBadgeText}>{t.n > 9 ? '9+' : t.n}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={sty.tileLabel}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Món đang giữ */}
        {holds.length > 0 ? (
          <View style={sty.holdBox}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Clock size={15} color="#8B4C09" strokeWidth={2.2} />
              <Text style={sty.holdHeading}>Đang giữ hàng · thanh toán trong 1 giờ</Text>
            </View>
            {holds.map((h) => (
              <View key={h.id} style={sty.holdRow}>
                {imageUrl(h.product?.images?.[0]) ? <Image source={{ uri: imageUrl(h.product?.images?.[0]) }} style={sty.holdThumb} /> : <View style={[sty.holdThumb, { backgroundColor: ed.surfaceContainer }]} />}
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={sty.holdTitle} numberOfLines={1}>{h.product?.title}</Text>
                  <Text style={sty.holdPrice}>{vnd(h.product?.price)}</Text>
                  <Text style={sty.holdTimer}>Còn {formatCountdown(h.expiresAt, now)}</Text>
                </View>
                <View style={{ gap: 6 }}>
                  <TouchableOpacity style={[sty.smallBtn, { backgroundColor: ed.primary }]} onPress={() => router.push({ pathname: '/checkout', params: { productId: h.productId } })}>
                    <Text style={[sty.smallBtnText, { color: '#fff' }]}>Thanh toán</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[sty.smallBtn, { borderWidth: 1, borderColor: ed.outlineVariant }]} onPress={() => releaseHold(h)}>
                    <Text style={sty.smallBtnText}>Huỷ giữ</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {/* 4. Banner người bán */}
        <View style={sty.sellerBanner}>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Shirt size={17} color={ed.primary} strokeWidth={2} />
              <Text style={sty.sellerKicker}>REWORE Seller</Text>
            </View>
            <Text style={sty.sellerTitle}>{isSeller ? 'Quản lý shop của bạn' : 'Bạn muốn thanh lý tủ đồ?'}</Text>
            <Text style={sty.sellerBody}>{isSeller ? 'Đăng món, mở đấu giá và xử lý đơn trong Seller Studio.' : 'Đăng bán dễ dàng, nhận tiền trực tiếp qua VietQR.'}</Text>
          </View>
          <TouchableOpacity style={sty.sellerBtn} onPress={isSeller ? () => router.push('/(tabs)/seller-studio') : openShopInfo} activeOpacity={0.9}>
            <Text style={sty.sellerBtnText}>{isSeller ? 'Seller Studio' : 'Tìm hiểu'}</Text>
          </TouchableOpacity>
        </View>

        {/* 5. Menu */}
        <MenuGroup title="Mua sắm & Đấu giá">
          <MenuRow icon={Gavel} label="Phiên đấu giá của tôi" value={auctionsJoined ? String(auctionsJoined) : undefined} onPress={() => router.push('/account/bids')} />
          <MenuRow icon={Heart} label="Sản phẩm đã lưu" onPress={() => router.push('/(tabs)/wishlist')} />
          <MenuRow icon={Wallet} label="Ví REWORE" onPress={() => router.push('/wallet')} />
          <MenuRow icon={Bell} label="Thông báo" onPress={() => router.push('/notifications')} last />
        </MenuGroup>

        <MenuGroup title="Tài khoản & Bảo vệ">
          <MenuRow icon={ShieldCheck} label="Điểm uy tín & lịch sử" onPress={() => setSheet('reputation')} />
          <MenuRow icon={MapPin} label="Địa chỉ nhận hàng" value={user.address ? undefined : 'Chưa có'} onPress={() => router.push('/account/edit')} />
          <MenuRow icon={UserRound} label="Thông tin cá nhân" onPress={() => router.push('/account/edit')} />
          <MenuRow icon={Flag} label="Khiếu nại của tôi" onPress={() => router.push('/account/reports')} />
          {isSeller ? <MenuRow icon={Store} label="Trang shop của tôi" onPress={() => router.push({ pathname: '/shops/[sellerId]', params: { sellerId: user.id } })} last /> : <MenuRow icon={Star} label="Đơn chờ đánh giá" onPress={() => router.push({ pathname: '/orders', params: { filter: 'completed' } })} last />}
        </MenuGroup>

        <TouchableOpacity style={sty.logoutBtn} onPress={confirmLogout} activeOpacity={0.85}>
          <Text style={sty.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </ScrollView>

      <ReputationSheet visible={sheet === 'reputation'} info={reputation} score={score} onClose={() => setSheet(null)} />
    </View>
  );
}

function MenuGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={[sty.card, { padding: 0, overflow: 'hidden' }]}>
      <Text style={sty.groupTitle}>{title}</Text>
      {children}
    </View>
  );
}

function MenuRow({ icon: Icon, label, value, onPress, last }: { icon: typeof Gavel; label: string; value?: string; onPress: () => void; last?: boolean }) {
  return (
    <TouchableOpacity style={[sty.menuRow, !last && sty.menuRowBorder]} onPress={onPress} activeOpacity={0.7}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 }}>
        <Icon size={21} color={ed.onSurfaceVariant} strokeWidth={1.8} />
        <Text style={sty.menuLabel}>{label}</Text>
      </View>
      {value ? <Text style={sty.menuValue}>{value}</Text> : null}
      <ChevronRight size={20} color={ed.outline} strokeWidth={1.8} />
    </TouchableOpacity>
  );
}

function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={sty.backdrop} onPress={onClose} />
        <View style={[sty.sheet, { paddingBottom: insets.bottom + 18 }]}>
          <View style={sty.grabber} />
          <Text style={sty.sheetTitle}>{title}</Text>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ReputationSheet({ visible, info, score, onClose }: { visible: boolean; info: ReputationInfo | null; score: number; onClose: () => void }) {
  return (
    <Sheet visible={visible} title="Điểm uy tín" onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 }}>
        <Text style={sty.bigScore}>{score}</Text>
        <Text style={[sty.statLabel, { flex: 1, lineHeight: 18 }]}>
          Trên 100 điểm. {info ? `Cần từ ${info.minToBuy} điểm để mua, ${info.minToSell} điểm để bán.` : ''} Hoàn tất đơn và trả tiền đúng hạn để tăng điểm.
        </Text>
      </View>
      <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 2 }}>
        {!info ? (
          <ActivityIndicator color={ed.primary} />
        ) : info.events.length === 0 ? (
          <Text style={sty.statLabel}>Chưa có thay đổi điểm nào.</Text>
        ) : (
          info.events.map((e) => (
            <View key={e.id} style={sty.eventRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={sty.eventLabel}>{REASON_LABELS[e.reason] ?? e.reason}</Text>
                <Text style={sty.statLabel}>{dateTime(e.createdAt)}</Text>
              </View>
              <Text style={[sty.eventDelta, { color: e.delta >= 0 ? ed.tertiary : ed.error }]}>{e.delta >= 0 ? `+${e.delta}` : e.delta}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </Sheet>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12, backgroundColor: 'rgba(255,248,245,0.97)' },
  headerTitle: { fontFamily: fonts.serif, fontSize: 24, color: ed.onSurface },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },

  card: { backgroundColor: ed.card, borderRadius: 14, padding: 20, ...edShadow },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: ed.surfaceContainer },
  avatarInitial: { fontFamily: fonts.serif, fontSize: 26, color: ed.primary },
  verifiedDot: { position: 'absolute', right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: ed.tertiary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: ed.card },
  name: { fontFamily: fonts.serifSemi, fontSize: 22, lineHeight: 28, color: ed.onSurface },
  handle: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant, marginTop: 1 },
  tierChip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, marginTop: 8 },
  tierText: { fontFamily: fonts.semi, fontSize: 12 },
  editBtn: { borderWidth: 1, borderColor: ed.outlineVariant, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  editBtnText: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurface },
  statsRow: { flexDirection: 'row', marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: ed.surfaceVariant },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  statMid: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: ed.surfaceVariant },
  statValue: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface, letterSpacing: 0.4 },
  statLabel: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant },

  sectionTitle: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface, letterSpacing: 0.5 },
  link: { fontFamily: fonts.medium, fontSize: 12, color: ed.primary },
  orderTile: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 6 },
  tileBadge: { position: 'absolute', top: -6, right: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: ed.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  tileBadgeText: { fontFamily: fonts.semi, fontSize: 11, color: '#fff' },
  tileLabel: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant, textAlign: 'center', lineHeight: 15 },

  holdBox: { backgroundColor: '#FFF8F0', borderRadius: 14, borderWidth: 1, borderColor: '#F3CCA0', padding: 14, gap: 12 },
  holdHeading: { fontFamily: fonts.bold, fontSize: 12, color: '#8B4C09', textTransform: 'uppercase', letterSpacing: 0.4 },
  holdRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: ed.card, borderRadius: 12, padding: 10 },
  holdThumb: { width: 56, height: 56, borderRadius: 10 },
  holdTitle: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
  holdPrice: { fontFamily: fonts.serifSemi, fontSize: 15, color: ed.primary },
  holdTimer: { fontFamily: fonts.bold, fontSize: 12, color: '#8B4C09', fontVariant: ['tabular-nums'] },
  smallBtn: { minHeight: 30, borderRadius: 10, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  smallBtnText: { fontFamily: fonts.semi, fontSize: 12, color: ed.onSurface },

  sellerBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: ed.surfaceLow, borderWidth: 1, borderColor: ed.primaryFixedDim, borderRadius: 14, padding: 16 },
  sellerKicker: { fontFamily: fonts.semi, fontSize: 12, color: ed.primary },
  sellerTitle: { fontFamily: fonts.semi, fontSize: 15.5, color: ed.onSurface },
  sellerBody: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: ed.onSurfaceVariant },
  sellerBtn: { backgroundColor: ed.primaryContainer, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11 },
  sellerBtnText: { fontFamily: fonts.semi, fontSize: 12.5, color: '#fff' },

  groupTitle: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant, letterSpacing: 0.8, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 14 },
  menuRowBorder: { borderBottomWidth: 1, borderBottomColor: ed.surfaceVariant },
  menuLabel: { fontFamily: fonts.body, fontSize: 15.5, color: ed.onSurface },
  menuValue: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.outline },

  logoutBtn: { backgroundColor: ed.card, borderRadius: 14, paddingVertical: 15, alignItems: 'center', ...edShadow },
  logoutText: { fontFamily: fonts.semi, fontSize: 14, color: ed.primary, letterSpacing: 0.5 },

  primaryBtn: { minHeight: 48, borderRadius: 99, backgroundColor: ed.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  primaryBtnText: { fontFamily: fonts.semi, fontSize: 15, color: '#fff' },

  backdrop: { flex: 1, backgroundColor: 'rgba(35,26,17,0.35)' },
  sheet: { backgroundColor: ed.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: ed.outlineVariant, marginBottom: 12 },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 22, color: ed.onSurface, marginBottom: 14 },
  fieldLabel: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: ed.outlineVariant, paddingHorizontal: 14, fontFamily: fonts.body, fontSize: 15, color: ed.onSurface, backgroundColor: ed.card },
  bigScore: { fontFamily: fonts.serif, fontSize: 44, color: ed.tertiary },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: ed.surfaceVariant },
  eventLabel: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
  eventDelta: { fontFamily: fonts.bold, fontSize: 15 },
});
