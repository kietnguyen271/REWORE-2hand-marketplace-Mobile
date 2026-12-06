import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ordersApi, type Order } from '@/api/rewore';
import { AppButton } from '@/components/AppButton';
import { AppScreen } from '@/components/AppScreen';
import { OrderPaymentPanel } from '@/components/OrderPaymentPanel';
import { Card, Section } from '@/components/Section';
import { LoadingState } from '@/components/StateViews';
import { colors } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { ORDER_STATUS_VI, dateTime, errorText, imageUrl, vnd } from '@/utils/rewore';

const STEPS = [
  { key: 'PLACED', label: 'Đã đặt hàng' },
  { key: 'PAID', label: 'Đã thanh toán' },
  { key: 'SHIPPED', label: 'Người bán đã gửi hàng' },
  { key: 'DELIVERED', label: 'Đã giao tới bạn' },
  { key: 'COMPLETED', label: 'Hoàn tất' },
];

const stepIndex = (order: Order) => {
  if (order.status === 'COMPLETED') return 4;
  if (order.status === 'DELIVERED') return 3;
  if (order.status === 'SHIPPED') return 2;
  if (order.paymentStatus === 'PAID' || order.status === 'CONFIRMED' || order.status === 'PAID') return 1;
  return 0;
};

const hint = (order: Order, isBuyer: boolean) => {
  switch (order.status) {
    case 'PENDING':
      return isBuyer ? 'Chuyển khoản theo mã QR bên dưới rồi bấm "Tôi đã chuyển khoản". Người bán xác nhận đã nhận tiền thì đơn mới chuyển bước.' : 'Đang chờ người mua chuyển khoản.';
    case 'CONFIRMED':
    case 'PAID':
      return isBuyer ? 'Người bán đã nhận tiền. Đang chờ gửi hàng cho bạn.' : 'Đã nhận tiền. Hãy chuẩn bị và gửi hàng.';
    case 'SHIPPED':
      return isBuyer ? 'Hàng đang trên đường tới bạn. Nhận được thì bấm "Đã nhận hàng".' : 'Đã gửi hàng. Chờ người mua xác nhận.';
    case 'DELIVERED':
      return isBuyer ? 'Hàng đã giao. Kiểm tra rồi bấm "Đã nhận hàng" để hoàn tất.' : 'Hàng đã giao. Chờ người mua xác nhận.';
    case 'COMPLETED':
      return 'Đơn đã hoàn tất. Cảm ơn bạn đã mua sắm tại REWORE.';
    case 'CANCELLED':
      return 'Đơn này đã bị huỷ.';
    default:
      return '';
  }
};

export function OrderDetailScreen({ id }: { id: string }) {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      ordersApi
        .get(id)
        .then((res) => setOrder(res.data))
        .catch((err) => show(errorText(err, 'Không tải được đơn hàng.'), 'error'))
        .finally(() => setLoading(false)),
    [id, show]
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Đơn chờ thanh toán: tự làm mới để thấy khi người bán xác nhận.
  useEffect(() => {
    if (order?.status !== 'PENDING') return;
    const timer = setInterval(() => void load(), 8000);
    return () => clearInterval(timer);
  }, [order?.status, load]);

  if (loading) {
    return (
      <AppScreen>
        <LoadingState />
      </AppScreen>
    );
  }
  if (!order) {
    return (
      <AppScreen title="Không tìm thấy đơn">
        <AppButton title="Quay lại" onPress={() => router.back()} />
      </AppScreen>
    );
  }

  const isBuyer = order.buyerId === user?.id;
  const current = stepIndex(order);
  const cover = imageUrl(order.product?.images?.[0]);

  const update = (status: 'COMPLETED' | 'CANCELLED', confirmText: string) =>
    Alert.alert('Xác nhận', confirmText, [
      { text: 'Không', style: 'cancel' },
      {
        text: 'Đồng ý',
        onPress: async () => {
          setBusy(true);
          try {
            const res = await ordersApi.updateStatus(order.id, status);
            setOrder(res.data);
            show(status === 'COMPLETED' ? 'Đã hoàn tất đơn.' : 'Đã huỷ đơn.', 'success');
          } catch (err) {
            show(errorText(err), 'error');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <AppScreen title="Chi tiết đơn hàng" subtitle={`#${order.id.slice(-8).toUpperCase()} · ${dateTime(order.createdAt)}`}>
      <View style={styles.hint}>
        <Text style={styles.hintStatus}>{ORDER_STATUS_VI[order.status] ?? order.status}</Text>
        <Text style={styles.hintText}>{hint(order, isBuyer)}</Text>
      </View>

      {order.status !== 'CANCELLED' && (
        <Card>
          {STEPS.map((step, index) => (
            <View key={step.key} style={styles.step}>
              <View style={[styles.dot, index <= current && styles.dotDone]}>
                <Text style={[styles.dotText, index <= current && styles.dotTextDone]}>{index < current || (index === current && index === 4) ? '✓' : index + 1}</Text>
              </View>
              <Text style={[styles.stepLabel, index <= current && styles.stepLabelDone]}>{step.label}</Text>
            </View>
          ))}
        </Card>
      )}

      {isBuyer && order.status === 'PENDING' && (order.paymentStatus ?? 'UNPAID') === 'UNPAID' && (
        <Section title="Thanh toán">
          <Card>
            <OrderPaymentPanel order={order} onChanged={setOrder} />
          </Card>
        </Section>
      )}

      <Section title="Sản phẩm">
        <Card>
          <View style={styles.item}>
            {cover ? <Image source={{ uri: cover }} style={styles.thumb} /> : <View style={styles.thumb} />}
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.itemTitle}>{order.product?.title ?? 'Sản phẩm'}</Text>
              <Text style={styles.muted}>{order.seller?.sellerProfile?.shopName ?? order.seller?.name}</Text>
              <Text style={styles.price}>{vnd(order.totalPrice + order.shippingFee)}</Text>
            </View>
          </View>
          {order.shippingAddress ? <Text style={styles.address}>{order.shippingAddress}</Text> : null}
        </Card>
      </Section>

      {isBuyer && (order.status === 'SHIPPED' || order.status === 'DELIVERED') && (
        <AppButton title="Đã nhận hàng, hoàn tất" onPress={() => update('COMPLETED', 'Bạn đã nhận được hàng và muốn hoàn tất đơn?')} loading={busy} />
      )}
      {isBuyer && order.status === 'PENDING' && (order.paymentStatus ?? 'UNPAID') === 'UNPAID' && (
        <AppButton title="Huỷ đơn" variant="secondary" onPress={() => update('CANCELLED', 'Huỷ đơn này? Sản phẩm sẽ được mở lại cho người khác.')} loading={busy} />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  hint: { backgroundColor: '#FFF1E8', borderRadius: 14, padding: 14, gap: 4 },
  hintStatus: { color: colors.terracottaDark, fontWeight: '900', fontSize: 16 },
  hintText: { color: colors.ink, lineHeight: 20 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.sage, borderColor: colors.sage },
  dotText: { color: colors.muted, fontWeight: '800', fontSize: 12 },
  dotTextDone: { color: '#fff' },
  stepLabel: { color: colors.muted },
  stepLabelDone: { color: colors.ink, fontWeight: '700' },
  item: { flexDirection: 'row', gap: 12 },
  thumb: { width: 80, height: 80, borderRadius: 12, backgroundColor: colors.ivory },
  itemTitle: { color: colors.ink, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 13 },
  price: { color: colors.terracottaDark, fontWeight: '900' },
  address: { color: colors.ink, fontSize: 13, lineHeight: 19 },
});
