import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { holdsApi, ordersApi, type Order, type ProductHoldItem } from '@/api/rewore';
import { AppButton } from '@/components/AppButton';
import { EmptyState, LoadingState } from '@/components/StateViews';
import { colors, typography } from '@/components/theme';
import { FadeInUp, PressableScale, softShadow } from '@/components/motion';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useToastStore } from '@/stores/toastStore';
import { ORDER_STATUS_VI, dateTime, errorText, imageUrl, vnd } from '@/utils/rewore';

/** Đơn mua của tôi: món đang giữ (phải thanh toán trong 1 giờ) + các đơn đã đặt. */
export function OrdersScreen() {
  const show = useToastStore((state) => state.show);
  const [orders, setOrders] = useState<Order[]>([]);
  const [holds, setHolds] = useState<ProductHoldItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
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

  const pendingHolds = holds.filter((hold) => !hold.orderId);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.terracotta} />}
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.back}>‹</Text>
          </Pressable>
          <Text style={styles.title}>Đơn mua của tôi</Text>
        </View>

        {loading ? (
          <LoadingState />
        ) : (
          <>
            {pendingHolds.length > 0 && (
              <View style={styles.holdBox}>
                <Text style={styles.holdHeading}>Đang giữ hàng · cần thanh toán</Text>
                {pendingHolds.map((hold) => {
                  const cover = imageUrl(hold.product?.images?.[0]);
                  return (
                    <View key={hold.id} style={styles.holdCard}>
                      {cover ? <Image source={{ uri: cover }} style={styles.thumb} /> : <View style={styles.thumb} />}
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={styles.itemTitle} numberOfLines={1}>
                          {hold.product?.title}
                        </Text>
                        <Text style={styles.muted}>{hold.product?.shopName}</Text>
                        <Text style={styles.price}>{vnd(hold.product?.price)}</Text>
                        <Text style={styles.holdTimer}>Thanh toán trong {formatCountdown(hold.expiresAt, now)}</Text>
                        <View style={styles.row}>
                          <AppButton title="Thanh toán" onPress={() => router.push({ pathname: '/checkout', params: { productId: hold.productId } })} style={styles.smallBtn} />
                          <AppButton title="Huỷ giữ" variant="secondary" onPress={() => release(hold)} loading={busy === hold.id} style={styles.smallBtn} />
                        </View>
                      </View>
                    </View>
                  );
                })}
                <Text style={styles.mutedSmall}>Quá hạn: món mở lại cho người khác và bạn bị trừ 5 điểm uy tín.</Text>
              </View>
            )}

            {orders.length === 0 && pendingHolds.length === 0 ? (
              <EmptyState title="Chưa có đơn hàng" body="Khám phá cửa hàng và đặt món đầu tiên của bạn." />
            ) : (
              orders.map((order, i) => {
                const cover = imageUrl(order.product?.images?.[0]);
                const hold = holds.find((item) => item.productId === order.productId);
                const unpaid = order.status === 'PENDING' && (order.paymentStatus ?? 'UNPAID') === 'UNPAID';
                return (
                  <FadeInUp key={order.id} index={i}>
                  <PressableScale style={styles.card} onPress={() => router.push({ pathname: '/orders/[id]', params: { id: order.id } })}>
                    {cover ? <Image source={{ uri: cover }} style={styles.thumb} /> : <View style={styles.thumb} />}
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        {order.product?.title ?? 'Sản phẩm'}
                      </Text>
                      <Text style={styles.muted}>{dateTime(order.createdAt)}</Text>
                      <Text style={styles.price}>{vnd(order.totalPrice + order.shippingFee)}</Text>
                      {unpaid && hold && !hold.buyerMarkedPaid ? (
                        <Text style={styles.holdTimer}>Hết hạn giữ sau {formatCountdown(hold.expiresAt, now)}</Text>
                      ) : null}
                    </View>
                    <View style={[styles.badge, order.status === 'CANCELLED' && styles.badgeMuted]}>
                      <Text style={styles.badgeText}>{ORDER_STATUS_VI[order.status] ?? order.status}</Text>
                    </View>
                  </PressableScale>
                  </FadeInUp>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: 18, gap: 12, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { fontSize: 34, color: colors.ink, lineHeight: 36 },
  title: { fontFamily: typography.heading, fontSize: 28, color: colors.ink },
  holdBox: { backgroundColor: '#FFF8F0', borderRadius: 16, borderWidth: 1, borderColor: '#F3CCA0', padding: 12, gap: 10 },
  holdHeading: { color: '#8B4C09', fontWeight: '800', fontSize: 12, textTransform: 'uppercase' },
  holdCard: { flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: 18, padding: 12, ...softShadow },
  holdTimer: { color: '#8B4C09', fontWeight: '700', fontSize: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 20, padding: 12, ...softShadow },
  thumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: colors.ivory },
  itemTitle: { color: colors.ink, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 12 },
  mutedSmall: { color: colors.muted, fontSize: 11 },
  price: { color: colors.terracottaDark, fontWeight: '900' },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
  smallBtn: { minHeight: 36, paddingHorizontal: 12, flex: 1 },
  badge: { backgroundColor: '#F2DFD1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeMuted: { backgroundColor: '#EEE7E1' },
  badgeText: { color: colors.ink, fontSize: 11, fontWeight: '700' },
});
