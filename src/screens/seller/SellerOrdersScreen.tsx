import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ReceiptText } from 'lucide-react-native';
import { conversationsApi, ordersApi, type Order } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useToastStore } from '@/stores/toastStore';
import { ORDER_STATUS_VI, dateTime, errorText, imageUrl, vnd } from '@/utils/rewore';
import { Btn, Empty, Pill, SellerTabHeader, k } from './kit';
import { orderTodo } from './SellerDashboardScreen';

type Tab = 'ALL' | 'TODO' | 'UNPAID' | 'SHIPPING' | 'DONE' | 'CANCELLED';
const TABS: { id: Tab; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'TODO', label: 'Cần xử lý' },
  { id: 'UNPAID', label: 'Chờ thanh toán' },
  { id: 'SHIPPING', label: 'Đang giao' },
  { id: 'DONE', label: 'Hoàn tất' },
  { id: 'CANCELLED', label: 'Đã huỷ' },
];
const inTab = (o: Order, t: Tab) =>
  t === 'ALL' ||
  (t === 'TODO' && Boolean(orderTodo(o))) ||
  (t === 'UNPAID' && o.status === 'PENDING' && o.paymentStatus !== 'PAID') ||
  (t === 'SHIPPING' && (o.status === 'SHIPPED' || o.status === 'DELIVERED')) ||
  (t === 'DONE' && o.status === 'COMPLETED') ||
  (t === 'CANCELLED' && (o.status === 'CANCELLED' || o.status === 'REFUNDED'));

function hint(o: Order) {
  if (o.status === 'CONFIRMED' && o.paymentStatus === 'PAID' && !o.shippingAddress) return 'Người thắng đã thanh toán qua ví — đang chờ người thắng nhập địa chỉ nhận hàng.';
  if (o.status === 'PENDING' && o.paymentStatus !== 'PAID') {
    if (o.buyerMarkedPaidAt) return 'Người mua báo đã chuyển khoản. Kiểm tra tài khoản ngân hàng rồi bấm "Đã nhận tiền".';
    if (o.auctionId && !o.shippingAddress) return 'Người thắng đấu giá đang nhập địa chỉ nhận hàng và chuẩn bị chuyển khoản.';
    return 'Đang chờ người mua chuyển khoản vào tài khoản của bạn.';
  }
  return null;
}

export function SellerOrdersScreen() {
  const show = useToastStore((s) => s.show);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState<Tab>('ALL');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await ordersApi.list({ role: 'seller', limit: 80 });
      setOrders(res.data);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Không tải được đơn hàng.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => void load(), 15000);
      return () => clearInterval(t);
    }, [load])
  );

  const act = (o: Order, key: string, fn: () => Promise<{ data: Order }>, done: string, confirm?: string) => {
    const go = async () => {
      setBusy(o.id + key);
      try {
        const res = await fn();
        setOrders((list) => list.map((x) => (x.id === o.id ? { ...x, ...res.data } : x)));
        show(done, 'success');
      } catch (err) {
        show(errorText(err), 'error');
      } finally {
        setBusy('');
      }
    };
    if (!confirm) return void go();
    Alert.alert('Xác nhận', confirm, [{ text: 'Không', style: 'cancel' }, { text: 'Đồng ý', onPress: () => void go() }]);
  };

  const chat = async (o: Order) => {
    setBusy(o.id + 'chat');
    try {
      const res = await conversationsApi.start({ buyerId: o.buyerId, productId: o.productId ?? undefined });
      router.push({ pathname: '/chat/[id]', params: { id: res.data.id } });
    } catch (err) {
      show(errorText(err), 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <View style={k.root}>
      <SellerTabHeader kicker="Đơn hàng" title="Đơn của shop" sub="Người mua chuyển tiền thẳng vào tài khoản của bạn. Nhận đủ tiền thì bấm Đã nhận tiền rồi gửi hàng." />
      <FlatList
        horizontal
        data={TABS}
        keyExtractor={(t) => t.id}
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 0, minHeight: 50 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 6, alignItems: 'center' }}
        renderItem={({ item: t }) => {
          const on = tab === t.id;
          const c = orders.filter((o) => inTab(o, t.id)).length;
          return (
            <TouchableOpacity style={[k.chip, on && k.chipOn]} onPress={() => setTab(t.id)}>
              <Text style={[k.chipText, on && k.chipTextOn]}>{t.label}{c ? ` (${c})` : ''}</Text>
            </TouchableOpacity>
          );
        }}
      />
      {loading ? (
        <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={orders.filter((o) => inTab(o, tab))}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 32, gap: 12 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={ed.primary} />}
          ListEmptyComponent={<Empty icon={<ReceiptText size={40} color={ed.outlineVariant} strokeWidth={1.5} />} title={error || 'Chưa có đơn hàng'} body={error ? undefined : 'Đơn mới sẽ xuất hiện sau khi người mua đặt hàng.'} />}
          renderItem={({ item: o }) => {
            const unpaid = o.status === 'PENDING' && o.paymentStatus !== 'PAID';
            const canShip = o.paymentStatus === 'PAID' && (o.status === 'CONFIRMED' || o.status === 'PAID') && Boolean(o.shippingAddress);
            const lines = (o.shippingAddress ?? '').split('\n').filter(Boolean);
            const h = hint(o);
            const paid = o.paymentStatus === 'PAID';
            return (
              <View style={s.card}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {o.product?.images?.[0] ? <Image source={{ uri: imageUrl(o.product.images[0]) }} style={k.thumb} /> : <View style={k.thumb} />}
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.title} numberOfLines={2}>{o.product?.title ?? 'Sản phẩm'}</Text>
                    <Text style={k.muted}>Người mua: {o.buyer?.name ?? 'Người mua'} · {dateTime(o.createdAt)}</Text>
                    <Text style={k.price}>{vnd(o.totalPrice + o.shippingFee)}</Text>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      <Pill label={ORDER_STATUS_VI[o.status] ?? o.status} bg={ed.secondaryContainer} fg={ed.onSurface} />
                      <Pill label={paid ? 'Đã nhận tiền' : o.paymentStatus === 'REFUNDED' ? 'Đã hoàn tiền' : 'Chưa thanh toán'} bg={paid ? '#E7EFD9' : '#FFF1E0'} fg={paid ? '#3D4A22' : '#7B4A10'} />
                      {o.auctionId ? <Pill label="Thắng đấu giá" bg={ed.primaryFixed} fg={ed.onPrimaryFixedVariant} /> : null}
                    </View>
                  </View>
                </View>
                {lines.length ? (
                  <View style={s.addr}>
                    {lines.map((l) => <Text key={l} style={s.addrText}>{l}</Text>)}
                    {o.note ? <Text style={k.muted}>Ghi chú: {o.note}</Text> : null}
                  </View>
                ) : null}
                {h ? <Text style={s.hint}>{h}</Text> : null}
                <View style={s.actions}>
                  <Btn small variant="secondary" title="Nhắn người mua" loading={busy === o.id + 'chat'} onPress={() => chat(o)} />
                  {unpaid ? (
                    <Btn small title="Đã nhận tiền" loading={busy === o.id + 'pay'} onPress={() => act(o, 'pay', () => ordersApi.confirmPayment(o.id), 'Đã xác nhận nhận tiền.', 'Bạn đã nhận đủ tiền chuyển khoản của người mua trong tài khoản ngân hàng?')} />
                  ) : null}
                  {canShip ? <Btn small title="Đã giao hàng" loading={busy === o.id + 'ship'} onPress={() => act(o, 'ship', () => ordersApi.updateStatus(o.id, 'SHIPPED'), 'Đã cập nhật giao hàng.')} /> : null}
                  {['PENDING', 'CONFIRMED', 'PAID'].includes(o.status) ? (
                    <Btn
                      small
                      variant="danger"
                      title="Huỷ đơn"
                      loading={busy === o.id + 'cancel'}
                      onPress={() =>
                        act(o, 'cancel', () => ordersApi.updateStatus(o.id, 'CANCELLED'), 'Đã huỷ đơn.', paid ? 'Đơn đã thanh toán. Huỷ sẽ bị trừ điểm uy tín và bạn phải tự hoàn tiền cho người mua. Vẫn huỷ?' : 'Huỷ đơn chưa thanh toán này?')
                      }
                    />
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: ed.card, borderRadius: 18, padding: 12, gap: 10, ...edShadow },
  title: { fontFamily: fonts.semi, fontSize: 14.5, color: ed.onSurface, lineHeight: 19 },
  addr: { backgroundColor: ed.surface, borderWidth: 1, borderColor: ed.surfaceVariant, borderRadius: 12, padding: 10, gap: 2 },
  addrText: { fontFamily: fonts.body, fontSize: 12.5, color: ed.onSurfaceVariant },
  hint: { fontFamily: fonts.medium, fontSize: 12.5, color: '#8B4C09', lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
