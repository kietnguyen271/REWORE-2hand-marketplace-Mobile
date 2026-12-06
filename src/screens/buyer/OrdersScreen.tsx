/**
 * Đơn hàng của tôi — theo bản Stitch: tab lọc trạng thái, tìm đơn, thẻ đơn theo shop.
 * Đủ chức năng như web: món đang giữ (thanh toán trong 1 giờ / huỷ giữ), huỷ đơn chưa trả, đã nhận hàng, khiếu nại.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Clock, Flag, Receipt, Search, X } from 'lucide-react-native';
import { holdsApi, ordersApi, reportsApi, sellerDisplayName, type Order, type ProductHoldItem } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useToastStore } from '@/stores/toastStore';
import { ORDER_STATUS_VI, dateTime, errorText, imageUrl, vnd } from '@/utils/rewore';

const FILTERS = [
  { key: 'all', label: 'Tất cả', statuses: [] as string[] },
  { key: 'pending', label: 'Chờ thanh toán', statuses: ['PENDING'] },
  { key: 'paid', label: 'Chờ gửi hàng', statuses: ['CONFIRMED', 'PAID'] },
  { key: 'shipping', label: 'Đang giao', statuses: ['SHIPPED', 'DELIVERED'] },
  { key: 'completed', label: 'Hoàn tất', statuses: ['COMPLETED'] },
  { key: 'cancelled', label: 'Đã huỷ', statuses: ['CANCELLED', 'REFUNDED'] },
];

const chipTone = (status: string) => {
  if (status === 'PENDING') return { bg: '#FFF2DE', fg: '#8B4C09' };
  if (status === 'CONFIRMED' || status === 'PAID') return { bg: ed.primaryFixed, fg: ed.onPrimaryFixedVariant };
  if (status === 'SHIPPED' || status === 'DELIVERED') return { bg: ed.secondaryContainer, fg: '#4D463B' };
  if (status === 'COMPLETED') return { bg: ed.tertiaryFixed, fg: ed.onTertiaryFixedVariant };
  return { bg: '#FFDAD6', fg: '#93000A' };
};

export function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const show = useToastStore((state) => state.show);
  const [orders, setOrders] = useState<Order[]>([]);
  const [holds, setHolds] = useState<ProductHoldItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
  // Mở từ trang Cá nhân có thể kèm ?filter=pending|shipping|completed.
  const params = useLocalSearchParams<{ filter?: string }>();
  const [filter, setFilter] = useState(() => (FILTERS.some((f) => f.key === params.filter) ? String(params.filter) : 'all'));
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const now = useNow(1000, holds.length > 0);

  const load = useCallback(async () => {
    try {
      const [ordersRes, holdsRes] = await Promise.all([ordersApi.list({ role: 'buyer', limit: 50 }), holdsApi.mine()]);
      setOrders(ordersRes.data);
      setHolds(holdsRes.data);
    } catch (err) {
      show(errorText(err, 'Không tải được đơn hàng.'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [show]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  // Có đơn chờ thanh toán hoặc món đang giữ thì tự làm mới.
  const hasPending = holds.length > 0 || orders.some((o) => o.status === 'PENDING');
  useEffect(() => {
    if (!hasPending) return;
    const timer = setInterval(() => void load(), 10000);
    return () => clearInterval(timer);
  }, [hasPending, load]);

  const release = async (hold: ProductHoldItem) => {
    setBusy(hold.id);
    try {
      const res = await holdsApi.release(hold.id);
      show(res.message, 'success');
      setHolds((items) => items.filter((item) => item.id !== hold.id));
    } catch (err) {
      show(errorText(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const changeStatus = (order: Order, status: 'COMPLETED' | 'CANCELLED', confirmText: string) =>
    Alert.alert('Xác nhận', confirmText, [
      { text: 'Không', style: 'cancel' },
      {
        text: 'Đồng ý',
        onPress: async () => {
          setBusy(order.id);
          try {
            const res = await ordersApi.updateStatus(order.id, status);
            setOrders((prev) => prev.map((item) => (item.id === order.id ? res.data : item)));
            show(status === 'COMPLETED' ? 'Đã hoàn tất đơn.' : 'Đã huỷ đơn.', 'success');
          } catch (err) {
            show(errorText(err, 'Không thể cập nhật đơn hàng.'), 'error');
          } finally {
            setBusy('');
          }
        },
      },
    ]);

  const report = (order: Order) =>
    Alert.alert('Khiếu nại đơn hàng', 'Gửi khiếu nại đơn này tới đội ngũ REWORE?', [
      { text: 'Không', style: 'cancel' },
      {
        text: 'Gửi',
        onPress: async () => {
          setBusy(order.id);
          try {
            const res = await reportsApi.create({
              targetType: 'ORDER',
              targetId: order.id,
              reason: `Khiếu nại đơn hàng ${order.id}`,
              description: `Sản phẩm: ${order.product?.title ?? 'Order item'}`,
            });
            show(res.message, 'success');
          } catch (err) {
            show(errorText(err, 'Không thể gửi khiếu nại.'), 'error');
          } finally {
            setBusy('');
          }
        },
      },
    ]);

  const pendingHolds = holds.filter((hold) => !hold.orderId);
  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const f of FILTERS) map[f.key] = f.statuses.length ? orders.filter((o) => f.statuses.includes(o.status)).length : orders.length;
    return map;
  }, [orders]);

  const visible = useMemo(() => {
    const statuses = FILTERS.find((f) => f.key === filter)?.statuses ?? [];
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statuses.length && !statuses.includes(o.status)) return false;
      if (!q) return true;
      const code = `rw-${o.id.slice(-8)}`.toLowerCase();
      return [o.product?.title, o.product?.brand, sellerDisplayName(o.seller, ''), code].some((v) => v?.toLowerCase().includes(q));
    });
  }, [orders, filter, query]);

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />

      {/* Thanh trên */}
      <View style={[sty.header, { paddingTop: insets.top + 8 }]}>
        <View style={sty.headerRow}>
          <TouchableOpacity style={sty.iconBtn} onPress={() => router.back()} accessibilityLabel="Quay lại">
            <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
          </TouchableOpacity>
          <Text style={sty.headerTitle}>Đơn hàng của tôi</Text>
          <TouchableOpacity
            style={sty.iconBtn}
            onPress={() => {
              setSearching((v) => !v);
              setQuery('');
            }}
            accessibilityLabel="Tìm kiếm đơn hàng"
          >
            {searching ? <X size={22} color={ed.onSurface} strokeWidth={2} /> : <Search size={22} color={ed.onSurface} strokeWidth={2} />}
          </TouchableOpacity>
        </View>
        {searching ? (
          <View style={sty.searchBox}>
            <Search size={17} color={ed.outline} strokeWidth={2} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              autoFocus
              placeholder="Tên món, shop hoặc mã đơn RW-..."
              placeholderTextColor={ed.outline}
              style={sty.searchInput}
              returnKeyType="search"
            />
          </View>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={ed.primary}
          />
        }
      >
        {/* Tab lọc */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 14 }}>
          {FILTERS.map((f) => {
            const active = f.key === filter;
            return (
              <TouchableOpacity key={f.key} style={[sty.pill, active && sty.pillActive]} onPress={() => setFilter(f.key)} activeOpacity={0.85}>
                <Text style={[sty.pillText, active && sty.pillTextActive]}>
                  {f.label}
                  {counts[f.key] ? ` (${counts[f.key]})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          {loading ? (
            <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} />
          ) : (
            <>
              {/* Món đang giữ */}
              {pendingHolds.length > 0 && (filter === 'all' || filter === 'pending') ? (
                <View style={sty.holdBox}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Clock size={15} color="#8B4C09" strokeWidth={2.2} />
                    <Text style={sty.holdHeading}>Đang giữ hàng · cần thanh toán</Text>
                  </View>
                  {pendingHolds.map((hold) => {
                    const cover = imageUrl(hold.product?.images?.[0]);
                    return (
                      <View key={hold.id} style={sty.holdCard}>
                        {cover ? <Image source={{ uri: cover }} style={sty.thumb} /> : <View style={[sty.thumb, { backgroundColor: ed.surfaceContainer }]} />}
                        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                          <Text style={sty.itemTitle} numberOfLines={2}>{hold.product?.title}</Text>
                          {hold.product?.shopName ? <Text style={sty.labelSm}>{hold.product.shopName}</Text> : null}
                          <Text style={sty.itemPrice}>{vnd(hold.product?.price)}</Text>
                          <Text style={sty.holdTimer}>Thanh toán trong {formatCountdown(hold.expiresAt, now)}</Text>
                        </View>
                        <View style={{ gap: 8, justifyContent: 'center' }}>
                          <TouchableOpacity style={[sty.btnSm, sty.btnPrimary]} onPress={() => router.push({ pathname: '/checkout', params: { productId: hold.productId } })}>
                            <Text style={[sty.btnText, { color: '#fff' }]}>Thanh toán</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[sty.btnSm, sty.btnOutline]} onPress={() => release(hold)} disabled={busy === hold.id}>
                            {busy === hold.id ? <ActivityIndicator color={ed.primary} size="small" /> : <Text style={sty.btnText}>Huỷ giữ</Text>}
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                  <Text style={sty.holdNote}>Quá hạn: món mở lại cho người khác và bạn bị trừ 5 điểm uy tín.</Text>
                </View>
              ) : null}

              {visible.length === 0 && !(pendingHolds.length > 0 && (filter === 'all' || filter === 'pending')) ? (
                <View style={sty.empty}>
                  <View style={sty.emptyIcon}>
                    <Receipt size={28} color={ed.onSurfaceVariant} strokeWidth={1.8} />
                  </View>
                  <Text style={sty.emptyTitle}>{query ? 'Không tìm thấy đơn phù hợp' : 'Chưa có đơn hàng nào'}</Text>
                  <Text style={sty.emptyBody}>
                    {orders.length === 0 ? 'Khám phá cửa hàng và đặt món đầu tiên của bạn.' : 'Các đơn hàng thuộc trạng thái này sẽ được hiển thị tại đây.'}
                  </Text>
                  {orders.length === 0 ? (
                    <TouchableOpacity style={[sty.btn, sty.btnPrimary, { paddingHorizontal: 24, marginTop: 6 }]} onPress={() => router.replace('/')}>
                      <Text style={[sty.btnText, { color: '#fff' }]}>Khám phá ngay</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : (
                visible.map((order) => {
                  const cover = imageUrl(order.product?.images?.[0]);
                  const hold = holds.find((item) => item.productId === order.productId);
                  const unpaid = order.status === 'PENDING' && (order.paymentStatus ?? 'UNPAID') === 'UNPAID';
                  const shipping = order.status === 'SHIPPED' || order.status === 'DELIVERED';
                  const active = !['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(order.status);
                  const tone = chipTone(order.status);
                  const meta = [order.product?.brand, order.product?.size && `Size ${order.product.size}`].filter(Boolean).join(' · ');
                  const open = () => router.push({ pathname: '/orders/[id]', params: { id: order.id } });
                  return (
                    <TouchableOpacity key={order.id} style={sty.card} onPress={open} activeOpacity={0.92}>
                      <View style={sty.cardTop}>
                        <Text style={sty.shopName} numberOfLines={1}>{sellerDisplayName(order.seller, 'Shop')}</Text>
                        <View style={[sty.chip, { backgroundColor: tone.bg }]}>
                          <Text style={[sty.chipText, { color: tone.fg }]}>{ORDER_STATUS_VI[order.status] ?? order.status}</Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
                        {cover ? <Image source={{ uri: cover }} style={sty.thumb} /> : <View style={[sty.thumb, { backgroundColor: ed.surfaceContainer }]} />}
                        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                          <Text style={sty.itemTitle} numberOfLines={2}>{order.product?.title ?? 'Sản phẩm'}</Text>
                          {meta ? <Text style={sty.labelSm}>{meta}</Text> : null}
                          <Text style={sty.labelSm}>#RW-{order.id.slice(-8).toUpperCase()} · {dateTime(order.createdAt)}</Text>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 2 }}>
                            <Text style={sty.labelSm}>x1</Text>
                            <Text style={sty.itemPrice}>{vnd(order.totalPrice)}</Text>
                          </View>
                        </View>
                      </View>

                      {unpaid && hold && !hold.buyerMarkedPaid ? (
                        <View style={sty.notice}>
                          <Clock size={14} color="#8B4C09" strokeWidth={2.2} />
                          <Text style={[sty.noticeText, { color: '#8B4C09' }]}>Hết hạn giữ sau {formatCountdown(hold.expiresAt, now)}</Text>
                        </View>
                      ) : unpaid && order.buyerMarkedPaidAt ? (
                        <View style={[sty.notice, { backgroundColor: 'rgba(218,233,181,0.5)' }]}>
                          <Text style={[sty.noticeText, { color: ed.onTertiaryFixedVariant }]}>Đã báo chuyển khoản · chờ shop xác nhận</Text>
                        </View>
                      ) : null}

                      <View style={sty.totalRow}>
                        <Text style={sty.labelSm}>Tổng thanh toán:</Text>
                        <Text style={sty.total}>{vnd(order.totalPrice + order.shippingFee)}</Text>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        {unpaid ? (
                          <TouchableOpacity
                            style={[sty.btn, sty.btnOutline, { flex: 1 }]}
                            disabled={busy === order.id}
                            onPress={() => changeStatus(order, 'CANCELLED', 'Huỷ đơn hàng này? Sản phẩm sẽ được mở lại cho người khác mua.')}
                          >
                            <Text style={sty.btnText}>Huỷ đơn</Text>
                          </TouchableOpacity>
                        ) : active ? (
                          <TouchableOpacity style={[sty.btn, sty.btnOutline, { flex: 1, flexDirection: 'row', gap: 6 }]} disabled={busy === order.id} onPress={() => report(order)}>
                            <Flag size={14} color={ed.onSurface} strokeWidth={2} />
                            <Text style={sty.btnText}>Khiếu nại</Text>
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            style={[sty.btn, sty.btnOutline, { flex: 1 }]}
                            disabled={!order.product}
                            onPress={() => order.product && router.push({ pathname: '/products/[id]', params: { id: order.product.id } })}
                          >
                            <Text style={sty.btnText}>Xem sản phẩm</Text>
                          </TouchableOpacity>
                        )}
                        {shipping ? (
                          <TouchableOpacity
                            style={[sty.btn, { flex: 1, backgroundColor: ed.tertiary }]}
                            disabled={busy === order.id}
                            onPress={() => changeStatus(order, 'COMPLETED', 'Xác nhận bạn đã nhận được hàng? Đơn sẽ được hoàn tất.')}
                          >
                            {busy === order.id ? <ActivityIndicator color="#fff" size="small" /> : <Text style={[sty.btnText, { color: '#fff' }]}>Đã nhận hàng</Text>}
                          </TouchableOpacity>
                        ) : order.status === 'COMPLETED' ? (
                          <TouchableOpacity
                            style={[sty.btn, order.reviewed ? sty.btnOutline : sty.btnPrimary, { flex: 1 }]}
                            onPress={() => router.push({ pathname: '/review/[orderId]', params: { orderId: order.id } })}
                          >
                            <Text style={[sty.btnText, !order.reviewed && { color: '#fff' }]}>{order.reviewed ? 'Đã đánh giá' : 'Đánh giá'}</Text>
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity style={[sty.btn, sty.btnPrimary, { flex: 1 }]} onPress={open}>
                            <Text style={[sty.btnText, { color: '#fff' }]}>{unpaid ? 'Thanh toán' : active ? 'Theo dõi đơn' : 'Xem chi tiết'}</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: {
    backgroundColor: ed.surfaceLow,
    paddingHorizontal: 12,
    paddingBottom: 10,
    shadowColor: '#231A11',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 10,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: fonts.serif, fontSize: 22, color: ed.onSurface },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 8, marginTop: 8, backgroundColor: ed.card, borderRadius: 99, paddingHorizontal: 14, borderWidth: 1, borderColor: ed.outlineVariant },
  searchInput: { flex: 1, minHeight: 42, fontFamily: fonts.body, fontSize: 14.5, color: ed.onSurface },

  pill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99, backgroundColor: ed.card },
  pillActive: { backgroundColor: ed.primary, ...edShadow },
  pillText: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant },
  pillTextActive: { fontFamily: fonts.semi, color: '#fff' },

  holdBox: { backgroundColor: '#FFF8F0', borderRadius: 20, borderWidth: 1, borderColor: '#F3CCA0', padding: 14, gap: 12 },
  holdHeading: { fontFamily: fonts.bold, fontSize: 12, color: '#8B4C09', letterSpacing: 0.5, textTransform: 'uppercase' },
  holdCard: { flexDirection: 'row', gap: 12, backgroundColor: ed.card, borderRadius: 16, padding: 12, ...edShadow },
  holdTimer: { fontFamily: fonts.bold, fontSize: 12, color: '#8B4C09', fontVariant: ['tabular-nums'] },
  holdNote: { fontFamily: fonts.medium, fontSize: 11.5, color: ed.outline },

  card: { backgroundColor: ed.card, borderRadius: 20, padding: 16, gap: 14, ...edShadow },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  shopName: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface, letterSpacing: 0.3, flexShrink: 1 },
  chip: { borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontFamily: fonts.semi, fontSize: 12 },
  thumb: { width: 80, height: 80, borderRadius: 12 },
  itemTitle: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: ed.onSurface },
  itemPrice: { fontFamily: fonts.serifSemi, fontSize: 17, color: ed.onSurface },
  labelSm: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant },
  notice: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, backgroundColor: '#FFF2DE', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  noticeText: { fontFamily: fonts.semi, fontSize: 12, fontVariant: ['tabular-nums'] },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: 'rgba(219,193,185,0.6)', paddingTop: 12 },
  total: { fontFamily: fonts.serif, fontSize: 19, color: ed.primary },

  btn: { minHeight: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  btnSm: { minHeight: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  btnPrimary: { backgroundColor: ed.primary },
  btnOutline: { borderWidth: 1, borderColor: ed.outlineVariant },
  btnText: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.onSurface },

  empty: { alignItems: 'center', paddingVertical: 56, gap: 10 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: ed.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: fonts.serifSemi, fontSize: 18, color: ed.onSurface },
  emptyBody: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant, textAlign: 'center', maxWidth: 240, lineHeight: 18 },
});
