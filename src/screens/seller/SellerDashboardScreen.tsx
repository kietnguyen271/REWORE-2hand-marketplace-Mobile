import { useCallback, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BarChart3, ChevronRight, Crown, Gavel, Landmark, Package, PackagePlus, ReceiptText, Wallet } from 'lucide-react-native';
import {
  auctionsApi,
  ordersApi,
  productsApi,
  sellerApi,
  sellerSubscriptionApi,
  type Order,
  type Product,
  type SellerShopProfile,
  type SellerStats,
  type SellerSubscriptionData,
} from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';
import { Card, Notice, PRODUCT_STATUS_UI, Pill, SectionTitle, SellerTabHeader, k, num } from './kit';

/** Đơn cần người bán làm gì đó ngay (giống gợi ý trên trang Đơn hàng web). */
export function orderTodo(o: Order): string | null {
  if (o.status === 'PENDING' && o.paymentStatus !== 'PAID' && o.buyerMarkedPaidAt) return 'Người mua báo đã chuyển khoản — kiểm tra & xác nhận';
  if (o.paymentStatus === 'PAID' && (o.status === 'CONFIRMED' || o.status === 'PAID')) {
    if (o.auctionId && !o.shippingAddress) return 'Chờ người thắng nhập địa chỉ';
    return 'Đã nhận tiền — cần gửi hàng';
  }
  return null;
}

export function SellerDashboardScreen() {
  const user = useAuthStore((s) => s.user);
  const [stats, setStats] = useState<SellerStats | null>(null);
  const [shop, setShop] = useState<SellerShopProfile | null>(null);
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [liveAuctions, setLiveAuctions] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user) return;
    const [st, sh, sb, od, pr, au] = await Promise.allSettled([
      sellerApi.stats(),
      sellerApi.shopProfile(),
      sellerSubscriptionApi.get(),
      ordersApi.list({ role: 'seller', limit: 30 }),
      productsApi.list({ sellerId: user.id, limit: 6, sortBy: 'newest' }),
      auctionsApi.list({ limit: 50 }),
    ]);
    if (st.status === 'fulfilled') setStats(st.value.data);
    else setError(errorText(st.reason, 'Không tải được số liệu shop.'));
    if (sh.status === 'fulfilled') setShop(sh.value.data);
    if (sb.status === 'fulfilled') setSub(sb.value.data);
    if (od.status === 'fulfilled') setOrders(od.value.data);
    if (pr.status === 'fulfilled') setProducts(pr.value.data);
    if (au.status === 'fulfilled') setLiveAuctions(au.value.data.filter((a) => a.sellerId === user.id && a.status === 'LIVE').length);
    if (st.status === 'fulfilled') setError('');
    setRefreshing(false);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const bankMissing = shop ? !shop.bankName || !shop.bankAccountNumber : false;
  const premium = sub?.effectivePlan === 'PREMIUM';
  const todos = orders.map((o) => ({ o, todo: orderTodo(o) })).filter((x) => x.todo);
  const feeRate = stats?.platformFees.rate ?? 0;
  const activeCount = stats?.products.byStatus?.ACTIVE ?? 0;

  return (
    <View style={k.root}>
      <SellerTabHeader kicker="Kênh người bán" title={shop?.shopName || user?.name || 'Shop của bạn'} sub={`Xin chào ${user?.name ?? ''} — đây là tình hình shop hôm nay.`} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 32, gap: 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={ed.primary} />}
      >
        {error ? <Notice tone="error">{error}</Notice> : null}
        {bankMissing ? (
          <Notice action="Cập nhật ngay" onAction={() => router.push('/seller/settings')}>
            Bạn chưa nhập tài khoản ngân hàng nhận tiền. Người mua cần thông tin này để chuyển khoản khi đặt hàng.
          </Notice>
        ) : null}

        {/* Doanh thu */}
        <LinearGradient colors={['#974226', '#B65A3C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
          <Text style={s.heroLabel}>Doanh thu thực nhận</Text>
          <Text style={s.heroValue}>{vnd(stats?.payout.net ?? 0)}</Text>
          <View style={s.heroRow}>
            <HeroStat label="Tháng này" value={vnd(stats?.revenue.thisMonth ?? 0)} />
            <HeroStat label="Chờ sàn chuyển" value={vnd(stats?.payout.pending ?? 0)} />
            <HeroStat label="Phí sàn" value={vnd(stats?.platformFees.total ?? 0)} />
          </View>
          <Text style={s.heroNote}>Sàn trừ {feeRate}% giá hàng của mỗi đơn hoàn tất, phần còn lại chuyển về tài khoản của bạn.</Text>
        </LinearGradient>

        {/* Gói */}
        <TouchableOpacity style={s.plan} activeOpacity={0.9} onPress={() => router.push('/seller/premium')}>
          <View style={[s.planIcon, premium && { backgroundColor: '#F6E7B8' }]}>
            <Crown size={20} color={premium ? '#8A6400' : ed.primary} strokeWidth={2} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.planTitle}>{premium ? 'Gói PREMIUM' : 'Gói FREE'}</Text>
            <Text style={k.muted} numberOfLines={2}>
              {premium
                ? `Đấu giá ${sub?.monthlyAuctionsUsed ?? 0}/${sub?.monthlyAuctionLimit ?? 4} phiên tháng này${sub?.expiresAt ? ` · hết hạn ${new Date(sub.expiresAt).toLocaleDateString('vi-VN')}` : ''}`
                : `Đã đăng ${sub?.monthlyUsedCount ?? 0}/${sub?.monthlyFreeProductLimit ?? 25} món tháng này · nâng cấp để mở đấu giá`}
            </Text>
          </View>
          <ChevronRight size={18} color={ed.outline} />
        </TouchableOpacity>

        {/* Số liệu */}
        <View style={s.grid}>
          <Stat icon={<Package size={18} color={ed.primary} />} label="Tin đăng" value={num(stats?.products.total ?? 0)} onPress={() => router.push('/seller/products')} />
          <Stat icon={<Package size={18} color={ed.tertiary} />} label="Đang bán" value={num(activeCount)} onPress={() => router.push('/seller/products')} />
          <Stat icon={<ReceiptText size={18} color={ed.primary} />} label="Đơn hàng" value={num(stats?.orders.total ?? 0)} onPress={() => router.push('/seller/orders')} />
          <Stat icon={<Gavel size={18} color={ed.error} />} label="Phiên đang live" value={num(stats?.liveAuctions ?? liveAuctions)} onPress={() => router.push('/seller/auctions')} />
        </View>

        {/* Lối tắt */}
        <View style={s.quickRow}>
          <Quick icon={<PackagePlus size={20} color="#fff" />} label="Đăng món" primary onPress={() => router.push('/seller/product-form')} />
          <Quick icon={<Gavel size={20} color={ed.primary} />} label="Tạo đấu giá" onPress={() => router.push('/seller/auction-new')} />
          <Quick icon={<BarChart3 size={20} color={ed.primary} />} label="Báo cáo" onPress={() => router.push('/seller/reports')} />
          <Quick icon={<Wallet size={20} color={ed.primary} />} label="Ví" onPress={() => router.push('/wallet')} />
        </View>

        <SectionTitle action={todos.length ? 'Tất cả đơn' : undefined} onAction={() => router.push('/seller/orders')}>Việc cần làm</SectionTitle>
        {todos.length === 0 ? (
          <Card>
            <Text style={k.body}>Không có đơn nào đang chờ bạn xử lý. 🎉</Text>
          </Card>
        ) : (
          todos.slice(0, 4).map(({ o, todo }) => (
            <TouchableOpacity key={o.id} activeOpacity={0.9} onPress={() => router.push('/seller/orders')}>
              <Card style={s.todo}>
                {o.product?.images?.[0] ? <Image source={{ uri: imageUrl(o.product.images[0]) }} style={s.todoThumb} /> : <View style={s.todoThumb} />}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.itemTitle} numberOfLines={1}>{o.product?.title ?? 'Đơn hàng'}</Text>
                  <Text style={s.todoText}>{todo}</Text>
                  <Text style={k.muted}>{o.buyer?.name ?? 'Người mua'} · {vnd(o.totalPrice + o.shippingFee)}</Text>
                </View>
                <ChevronRight size={18} color={ed.outline} />
              </Card>
            </TouchableOpacity>
          ))
        )}

        <SectionTitle action="Kho hàng" onAction={() => router.push('/seller/products')}>Món mới đăng</SectionTitle>
        {products.length === 0 ? (
          <Card>
            <Text style={k.body}>Shop chưa có món nào. Đăng món đầu tiên để bắt đầu bán.</Text>
          </Card>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 8 }}>
            {products.map((p) => {
              const st = PRODUCT_STATUS_UI[p.status] ?? PRODUCT_STATUS_UI.ACTIVE;
              return (
                <TouchableOpacity key={p.id} style={s.prod} activeOpacity={0.9} onPress={() => router.push({ pathname: '/seller/product-form', params: { id: p.id } })}>
                  {p.images?.[0] ? <Image source={{ uri: imageUrl(p.images[0]) }} style={s.prodImg} /> : <View style={s.prodImg} />}
                  <View style={{ padding: 10, gap: 4 }}>
                    <Text style={s.itemTitle} numberOfLines={1}>{p.title}</Text>
                    <Text style={k.price}>{vnd(p.price)}</Text>
                    <Pill label={st.label} bg={st.bg} fg={st.fg} />
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {bankMissing ? null : shop ? (
          <TouchableOpacity style={s.bank} onPress={() => router.push('/seller/settings')}>
            <Landmark size={16} color={ed.outline} />
            <Text style={[k.muted, { flex: 1 }]} numberOfLines={1}>
              Nhận tiền: {shop.bankName} · {shop.bankAccountNumber}
            </Text>
            <Text style={k.sectionAction}>Sửa</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={s.heroSmallLabel}>{label}</Text>
      <Text style={s.heroSmallValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

function Stat({ icon, label, value, onPress }: { icon: React.ReactNode; label: string; value: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={s.stat} activeOpacity={0.9} onPress={onPress}>
      {icon}
      <Text style={s.statValue}>{value}</Text>
      <Text style={k.muted}>{label}</Text>
    </TouchableOpacity>
  );
}

function Quick({ icon, label, onPress, primary }: { icon: React.ReactNode; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <TouchableOpacity style={s.quick} onPress={onPress} activeOpacity={0.85}>
      <View style={[s.quickIcon, primary && { backgroundColor: ed.primary }]}>{icon}</View>
      <Text style={s.quickLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, gap: 8 },
  heroLabel: { fontFamily: fonts.semi, fontSize: 12.5, color: 'rgba(255,255,255,0.8)', textTransform: 'uppercase', letterSpacing: 1 },
  heroValue: { fontFamily: fonts.extra, fontSize: 32, color: '#fff' },
  heroRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  heroSmallLabel: { fontFamily: fonts.medium, fontSize: 11.5, color: 'rgba(255,255,255,0.75)' },
  heroSmallValue: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
  heroNote: { fontFamily: fonts.body, fontSize: 11.5, color: 'rgba(255,255,255,0.8)', lineHeight: 16, marginTop: 4 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: ed.card, borderRadius: 18, padding: 14, ...edShadow },
  planIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: ed.primaryFixed, alignItems: 'center', justifyContent: 'center' },
  planTitle: { fontFamily: fonts.bold, fontSize: 15, color: ed.onSurface },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { width: '48%', flexGrow: 1, backgroundColor: ed.card, borderRadius: 18, padding: 14, gap: 4, ...edShadow },
  statValue: { fontFamily: fonts.serifSemi, fontSize: 26, color: ed.onSurface },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between' },
  quick: { alignItems: 'center', gap: 6, flex: 1 },
  quickIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: ed.secondaryContainer, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontFamily: fonts.semi, fontSize: 12, color: ed.onSurface },
  todo: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  todoThumb: { width: 54, height: 54, borderRadius: 12, backgroundColor: ed.surfaceVariant },
  todoText: { fontFamily: fonts.semi, fontSize: 12.5, color: '#7B4A10' },
  itemTitle: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
  prod: { width: 150, backgroundColor: ed.card, borderRadius: 16, overflow: 'hidden', ...edShadow },
  prodImg: { width: 150, height: 150, backgroundColor: ed.surfaceVariant },
  bank: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingVertical: 6 },
});
