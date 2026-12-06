/**
 * Chi tiết đơn / Đặt hàng thành công — theo bản Stitch, đủ các phần như trang đơn trên web:
 * mã đơn (sao chép), trạng thái + việc cần làm, tiến trình có mốc giờ, VietQR khi chưa trả tiền,
 * đơn thắng đấu giá chưa có địa chỉ, sản phẩm + shop (nhắn tin), tiền, địa chỉ nhận hàng, nút hành động cố định.
 */
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Image, Linking, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, Check, CheckCheck, Copy, MapPin, MessageCircle, ShieldCheck, Star, Truck, XCircle } from 'lucide-react-native';
import { conversationsApi, ordersApi, sellerDisplayName, type Order, type OrderReview } from '@/api/rewore';
import { OrderPaymentPanel } from '@/components/OrderPaymentPanel';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { ORDER_STATUS_VI, copyText, dateTime, errorText, imageUrl, vnd } from '@/utils/rewore';

// Dòng giải thích bước hiện tại: ai đang cần làm gì (giống web).
const nextHint = (order: Order, isBuyer: boolean) => {
  switch (order.status) {
    case 'PENDING':
      return isBuyer
        ? 'Chuyển khoản theo mã QR bên dưới rồi bấm "Tôi đã chuyển khoản". Người bán kiểm tra và xác nhận đã nhận tiền thì đơn mới chuyển bước.'
        : 'Đang chờ người mua chuyển khoản. Nhận đủ tiền thì bấm "Đã nhận tiền".';
    case 'CONFIRMED':
    case 'PAID':
      return isBuyer ? 'Người bán đã xác nhận nhận tiền. Đang chờ người bán gửi hàng cho bạn.' : 'Bạn đã xác nhận nhận tiền. Hãy chuẩn bị và gửi hàng.';
    case 'SHIPPED':
      return isBuyer ? 'Hàng đang trên đường tới bạn. Nhận được thì bấm "Đã nhận hàng" để hoàn tất.' : 'Đã gửi hàng. Chờ người mua xác nhận đã nhận.';
    case 'DELIVERED':
      return isBuyer ? 'Hàng đã giao. Kiểm tra rồi bấm "Đã nhận hàng" để hoàn tất đơn.' : 'Hàng đã giao. Chờ người mua xác nhận.';
    case 'COMPLETED':
      return 'Đơn đã hoàn tất. Cảm ơn bạn đã mua sắm tại REWORE.';
    case 'CANCELLED':
      return 'Đơn này đã bị huỷ.';
    case 'REFUNDED':
      return 'Đơn này đã được hoàn tiền.';
    default:
      return '';
  }
};

const parseShipping = (value?: string | null) => {
  const lines = (value ?? '').split('\n');
  const pick = (prefix: string) => lines.find((line) => line.startsWith(prefix))?.slice(prefix.length).trim() ?? '';
  const name = pick('Người nhận:');
  const phone = pick('SĐT:');
  const address = pick('Địa chỉ:');
  return name || phone || address ? { name, phone, address } : { name: '', phone: '', address: value ?? '' };
};

type Step = { key: string; label: string; at?: string | null; done: boolean };

const buildSteps = (order: Order): Step[] => {
  const paid = order.paymentStatus === 'PAID' || ['CONFIRMED', 'PAID', 'SHIPPED', 'DELIVERED', 'COMPLETED'].includes(order.status);
  const shipped = Boolean(order.shippedAt) || ['SHIPPED', 'DELIVERED', 'COMPLETED'].includes(order.status);
  const delivered = Boolean(order.deliveredAt) || ['DELIVERED', 'COMPLETED'].includes(order.status);
  const completed = order.status === 'COMPLETED';
  return [
    { key: 'placed', label: 'Đã đặt hàng', at: order.createdAt, done: true },
    { key: 'paid', label: 'Đã thanh toán', at: order.paidAt, done: paid },
    { key: 'shipped', label: 'Người bán đã gửi hàng', at: order.shippedAt, done: shipped },
    { key: 'delivered', label: 'Đã giao tới bạn', at: order.deliveredAt, done: delivered },
    { key: 'completed', label: 'Xác nhận nhận hàng · Hoàn tất', at: completed ? order.updatedAt : null, done: completed },
  ];
};

export function OrderDetailScreen({ id, placed = false }: { id: string; placed?: boolean }) {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  // undefined = chưa tải; null = chưa đánh giá.
  const [review, setReview] = useState<OrderReview | null | undefined>(undefined);
  const pop = useState(() => new Animated.Value(0.85))[0];
  const pulse = useState(() => new Animated.Value(1))[0];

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

  const completed = order?.status === 'COMPLETED';
  // Tải lại mỗi lần quay về màn này (vừa gửi đánh giá xong thì cập nhật ngay).
  useFocusEffect(
    useCallback(() => {
      if (!completed) return;
      ordersApi
        .review(id)
        .then((res) => setReview(res.data))
        .catch(() => setReview(null));
    }, [completed, id])
  );

  const finished = order?.status === 'COMPLETED' || order?.status === 'CANCELLED' || order?.status === 'REFUNDED';

  // Đơn chưa kết thúc thì tự tải lại mỗi 6 giây để thấy tiến độ mới (giống web).
  useEffect(() => {
    if (!order || finished) return;
    const timer = setInterval(() => void load(), 6000);
    return () => clearInterval(timer);
  }, [order, finished, load]);

  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.35, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pop, pulse]);

  if (loading || !order) {
    return (
      <View style={[sty.root, { alignItems: 'center', justifyContent: 'center', gap: 14 }]}>
        {loading ? (
          <ActivityIndicator color={ed.primary} />
        ) : (
          <>
            <Text style={sty.labelMd}>Không tìm thấy đơn hàng</Text>
            <TouchableOpacity style={sty.outlineBtn} onPress={() => router.back()}>
              <Text style={sty.outlineBtnText}>Quay lại</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  const isBuyer = order.buyerId === user?.id;
  const memo = `RW-${order.id.slice(-8).toUpperCase()}`;
  const total = order.totalPrice + order.shippingFee;
  const shipping = parseShipping(order.shippingAddress);
  const hasShipping = Boolean(order.shippingAddress?.trim());
  const cover = imageUrl(order.product?.images?.[0]);
  const shopName = sellerDisplayName(order.seller, 'Shop');
  const steps = buildSteps(order);
  const lastDone = steps.reduce((acc, step, index) => (step.done ? index : acc), 0);
  const stopped = order.status === 'CANCELLED' || order.status === 'REFUNDED';
  const unpaid = order.status === 'PENDING' && (order.paymentStatus ?? 'UNPAID') === 'UNPAID';
  // Đơn thắng đấu giá: tạo sẵn, chưa có địa chỉ (đã trả qua ví, hoặc chưa trả).
  const needsAddress = isBuyer && !hasShipping && (unpaid || (order.paymentStatus === 'PAID' && order.status === 'CONFIRMED'));
  const canComplete = isBuyer && (order.status === 'SHIPPED' || order.status === 'DELIVERED');
  const spec = [order.product?.size && `Size ${order.product.size}`].filter(Boolean).join(' · ');

  const changeStatus = (status: 'COMPLETED' | 'CANCELLED', confirmText: string) =>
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
            show(errorText(err, 'Không thể cập nhật đơn hàng.'), 'error');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  const chatWithSeller = async () => {
    try {
      const res = await conversationsApi.start({ sellerId: order.sellerId, productId: order.productId ?? undefined });
      router.push({ pathname: '/chat/[id]', params: { id: res.data.id } });
    } catch (err) {
      show(errorText(err, 'Không thể mở cuộc trò chuyện.'), 'error');
    }
  };

  const goAddress = () => router.push({ pathname: '/checkout', params: { orderId: order.id } });
  const statusTone = stopped ? sty.toneBad : order.status === 'PENDING' ? sty.toneWait : sty.toneGood;
  const statusToneText = stopped ? ed.error : order.status === 'PENDING' ? '#8B4C09' : ed.onTertiaryFixedVariant;

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />

      {/* Thanh trên */}
      <View style={[sty.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity style={sty.iconBtn} onPress={() => (placed ? router.replace('/orders') : router.back())} accessibilityLabel="Quay lại">
          <ArrowLeft size={20} color={ed.onSurface} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={sty.headerTitle}>{placed ? 'Đơn hàng' : 'Chi tiết đơn'}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 170 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* 1. Xác nhận */}
        <View style={{ alignItems: 'center', paddingTop: 6 }}>
          {placed ? (
            <>
              <Animated.View style={[sty.heroRing, { transform: [{ scale: pop }] }]}>
                <View style={sty.heroDot}>
                  <Check size={30} color="#fff" strokeWidth={3} />
                </View>
              </Animated.View>
              <Text style={sty.heroTitle}>Đặt hàng thành công!</Text>
              <Text style={sty.heroSub}>Cảm ơn bạn đã chọn thời trang bền vững cùng REWORE.</Text>
            </>
          ) : (
            <Text style={[sty.heroTitle, { fontSize: 28 }]}>Đơn {memo}</Text>
          )}
          <View style={sty.codePill}>
            <Text style={sty.codeText}>
              Mã đơn: <Text style={{ fontFamily: fonts.extra, color: ed.primary }}>#{memo}</Text>
            </Text>
            <TouchableOpacity style={sty.copyBtn} onPress={() => copyText(memo, 'Đã sao chép mã đơn hàng')} accessibilityLabel="Sao chép mã đơn hàng">
              <Copy size={14} color={ed.onSurfaceVariant} strokeWidth={2} />
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <View style={[sty.statusChip, statusTone]}>
              <Text style={[sty.statusChipText, { color: statusToneText }]}>{ORDER_STATUS_VI[order.status] ?? order.status}</Text>
            </View>
            <Text style={sty.labelSm}>Đặt lúc {dateTime(order.createdAt)}</Text>
          </View>
        </View>

        {/* 2. Việc cần làm tiếp */}
        <View style={[sty.hintBox, stopped && { backgroundColor: 'rgba(255,218,214,0.6)', borderColor: 'rgba(186,26,26,0.15)' }]}>
          <View style={[sty.hintIcon, stopped && { backgroundColor: 'rgba(186,26,26,0.12)' }]}>
            {stopped ? <XCircle size={22} color={ed.error} strokeWidth={2.2} /> : <ShieldCheck size={22} color={ed.tertiary} strokeWidth={2.2} />}
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[sty.hintTitle, stopped && { color: ed.error }]}>{ORDER_STATUS_VI[order.status] ?? order.status}</Text>
            <Text style={[sty.hintText, stopped && { color: '#93000A' }]}>{nextHint(order, isBuyer)}</Text>
          </View>
        </View>

        {/* 3. Đơn thắng đấu giá chưa có địa chỉ */}
        {needsAddress ? (
          <View style={sty.warnBox}>
            <Text style={sty.warnText}>
              {order.paymentStatus === 'PAID'
                ? 'Đơn thắng đấu giá đã được thanh toán qua ví. Vui lòng nhập địa chỉ nhận hàng để người bán gửi hàng.'
                : 'Đơn thắng đấu giá chưa có địa chỉ nhận hàng. Hoàn tất thông tin nhận hàng để thanh toán giống khi mua hàng.'}
            </Text>
            <TouchableOpacity style={sty.primaryBtn} onPress={goAddress} activeOpacity={0.9}>
              <Text style={sty.primaryBtnText}>{order.paymentStatus === 'PAID' ? 'Nhập địa chỉ nhận hàng' : 'Nhập địa chỉ & Thanh toán'}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* 4. Thanh toán VietQR */}
        {isBuyer && unpaid && hasShipping ? (
          <View style={sty.card}>
            <Text style={[sty.cardTitle, { marginBottom: 12 }]}>Thanh toán</Text>
            <OrderPaymentPanel order={order} onChanged={setOrder} />
            <Text style={[sty.labelSm, { textAlign: 'center', marginTop: 12, color: ed.outline }]}>Đơn chưa thanh toán sau 24 giờ sẽ tự huỷ và bị trừ điểm uy tín.</Text>
          </View>
        ) : null}

        {/* 5. Tiến trình */}
        {!stopped ? (
          <View style={sty.card}>
            <Text style={[sty.cardTitle, { marginBottom: 16 }]}>Tiến trình đơn hàng</Text>
            {steps.map((step, index) => {
              const current = index === lastDone + 1 && !finished;
              const last = index === steps.length - 1;
              return (
                <View key={step.key} style={{ flexDirection: 'row', gap: 14 }}>
                  <View style={{ alignItems: 'center', width: 24 }}>
                    {step.done ? (
                      <View style={[sty.stepDot, { backgroundColor: ed.tertiary }]}>
                        <Check size={13} color="#fff" strokeWidth={3} />
                      </View>
                    ) : current ? (
                      <View style={[sty.stepDot, { backgroundColor: ed.primaryFixed, borderWidth: 2, borderColor: ed.primaryContainer }]}>
                        <Animated.View style={[sty.pulseDot, { opacity: pulse }]} />
                      </View>
                    ) : (
                      <View style={[sty.stepDot, { backgroundColor: ed.surfaceLow, borderWidth: 1, borderColor: ed.outlineVariant }]}>
                        {step.key === 'shipped' ? <Truck size={12} color={ed.onSurfaceVariant} strokeWidth={2} /> : step.key === 'completed' ? <CheckCheck size={12} color={ed.onSurfaceVariant} strokeWidth={2} /> : <Text style={sty.stepNum}>{index + 1}</Text>}
                      </View>
                    )}
                    {!last ? <View style={[sty.stepLine, { backgroundColor: step.done ? 'rgba(85,97,56,0.35)' : 'rgba(219,193,185,0.6)' }]} /> : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: last ? 0 : 18, flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[sty.stepLabel, current && { color: ed.primary, fontFamily: fonts.bold }, !step.done && !current && { color: ed.onSurfaceVariant, fontFamily: fonts.medium }]}>{step.label}</Text>
                      <Text style={[sty.stepSub, step.done ? { color: ed.tertiary } : current ? { color: ed.primaryContainer } : null]}>
                        {step.done ? 'Hoàn tất' : current ? 'Đang chờ bước này' : ''}
                      </Text>
                    </View>
                    {step.done && step.at ? <Text style={sty.stepAt}>{dateTime(step.at)}</Text> : null}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {/* Đánh giá của bạn */}
        {isBuyer && order.status === 'COMPLETED' && review !== undefined ? (
          <TouchableOpacity style={[sty.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]} onPress={() => router.push({ pathname: '/review/[orderId]', params: { orderId: order.id } })} activeOpacity={0.9}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={sty.cardTitle}>{review ? 'Đánh giá của bạn' : 'Đánh giá đơn hàng'}</Text>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} size={18} color={review && n <= review.rating ? ed.primaryContainer : ed.outlineVariant} fill={review && n <= review.rating ? ed.primaryContainer : 'transparent'} strokeWidth={1.6} />
                ))}
              </View>
              <Text style={sty.labelSm}>{review ? 'Bấm để xem lại đánh giá đã gửi.' : 'Chấm sao và chia sẻ cảm nhận để giúp người mua khác.'}</Text>
            </View>
            <ArrowRight size={18} color={ed.primary} strokeWidth={2.2} />
          </TouchableOpacity>
        ) : null}

        {/* 6. Sản phẩm + shop + tiền */}
        <View style={sty.card}>
          <View style={sty.shopRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
              {order.seller?.avatar ? (
                <Image source={{ uri: imageUrl(order.seller.avatar) }} style={sty.shopAvatar} />
              ) : (
                <View style={sty.shopAvatar}>
                  <Text style={sty.shopInitial}>{shopName.charAt(0).toUpperCase()}</Text>
                </View>
              )}
              <Text style={sty.shopName} numberOfLines={1}>{shopName}</Text>
            </View>
            {isBuyer ? (
              <TouchableOpacity style={sty.chatBtn} onPress={chatWithSeller} activeOpacity={0.85}>
                <MessageCircle size={14} color={ed.onSurface} strokeWidth={2} />
                <Text style={sty.chatBtnText}>Nhắn tin</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            style={{ flexDirection: 'row', gap: 14 }}
            disabled={!order.product}
            onPress={() => order.product && router.push({ pathname: '/products/[id]', params: { id: order.product.id } })}
            activeOpacity={0.85}
          >
            {cover ? <Image source={{ uri: cover }} style={sty.thumb} /> : <View style={[sty.thumb, { backgroundColor: ed.surfaceLow }]} />}
            <View style={{ flex: 1, justifyContent: 'space-between', paddingVertical: 2 }}>
              <View>
                {order.product?.brand ? <Text style={sty.brand}>{order.product.brand.toUpperCase()}</Text> : null}
                <Text style={sty.itemTitle} numberOfLines={2}>{order.product?.title ?? 'Sản phẩm'}</Text>
                {spec ? <Text style={[sty.labelSm, { marginTop: 4 }]}>{spec}</Text> : null}
              </View>
              <Text style={sty.itemPrice}>{vnd(order.totalPrice)}</Text>
            </View>
          </TouchableOpacity>

          <View style={sty.divider} />
          <View style={{ gap: 9 }}>
            <View style={sty.sumRow}>
              <Text style={sty.bodyMuted}>Giá sản phẩm</Text>
              <Text style={sty.bodyStrong}>{vnd(order.totalPrice)}</Text>
            </View>
            <View style={sty.sumRow}>
              <Text style={sty.bodyMuted}>Phí vận chuyển</Text>
              <Text style={[sty.bodyStrong, order.shippingFee > 0 ? null : { color: ed.tertiary }]}>{order.shippingFee > 0 ? vnd(order.shippingFee) : 'Miễn phí'}</Text>
            </View>
          </View>
          <View style={[sty.divider, { marginBottom: 12 }]} />
          <View style={sty.sumRow}>
            <View>
              <Text style={sty.labelMd}>{order.paymentStatus === 'PAID' ? 'Tổng đã thanh toán' : 'Tổng cộng'}</Text>
              <Text style={[sty.labelSm, { marginTop: 2 }]}>
                {order.paymentStatus === 'PAID'
                  ? `Đã thanh toán ${dateTime(order.paidAt)}`
                  : order.paymentStatus === 'REFUNDED'
                    ? 'Đã hoàn tiền'
                    : 'Chuyển khoản VietQR · Chưa thanh toán'}
              </Text>
            </View>
            <Text style={sty.totalPrice}>{vnd(total)}</Text>
          </View>
          {order.qrCodeRef ? (
            <TouchableOpacity style={{ marginTop: 10 }} onPress={() => Linking.openURL(imageUrl(order.qrCodeRef) ?? '')}>
              <Text style={sty.linkText}>Xem ảnh minh chứng chuyển khoản</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* 7. Địa chỉ nhận hàng */}
        <View style={sty.card}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={sty.pinWrap}>
              <MapPin size={19} color={ed.primary} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={sty.labelSm}>Địa chỉ nhận hàng</Text>
              {shipping.name || shipping.phone ? <Text style={sty.labelMd}>{[shipping.name, shipping.phone].filter(Boolean).join(' · ')}</Text> : null}
              <Text style={sty.addrText}>{shipping.address || 'Chưa có'}</Text>
              {order.note ? <Text style={[sty.labelSm, { marginTop: 4 }]}>Ghi chú: {order.note}</Text> : null}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* 8. Nút hành động */}
      <View style={[sty.bottomBar, { paddingBottom: insets.bottom + 14 }]}>
        {canComplete ? (
          <TouchableOpacity
            style={[sty.primaryBtn, { backgroundColor: ed.tertiary }, busy && { opacity: 0.7 }]}
            disabled={busy}
            onPress={() => changeStatus('COMPLETED', 'Xác nhận bạn đã nhận được hàng? Đơn sẽ được hoàn tất.')}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={sty.primaryBtnText}>Đã nhận hàng, hoàn tất</Text>}
          </TouchableOpacity>
        ) : isBuyer && order.status === 'COMPLETED' && review === null ? (
          <TouchableOpacity style={sty.primaryBtn} onPress={() => router.push({ pathname: '/review/[orderId]', params: { orderId: order.id } })} activeOpacity={0.9}>
            <Star size={18} color="#fff" strokeWidth={2.2} />
            <Text style={sty.primaryBtnText}>Đánh giá đơn hàng</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={sty.primaryBtn} onPress={() => router.replace('/orders')} activeOpacity={0.9}>
            <Text style={sty.primaryBtnText}>Đơn hàng của tôi</Text>
            <ArrowRight size={18} color="#fff" strokeWidth={2.2} />
          </TouchableOpacity>
        )}
        {isBuyer && unpaid ? (
          <TouchableOpacity
            style={[sty.outlineBtn, busy && { opacity: 0.7 }]}
            disabled={busy}
            onPress={() => changeStatus('CANCELLED', 'Huỷ đơn hàng này? Sản phẩm sẽ được mở lại cho người khác mua.')}
          >
            <Text style={[sty.outlineBtnText, { color: ed.onSurfaceVariant }]}>Huỷ đơn</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={sty.outlineBtn} onPress={() => router.replace('/')} activeOpacity={0.85}>
            <Text style={sty.outlineBtnText}>Tiếp tục khám phá</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: 'rgba(255,248,245,0.97)',
    zIndex: 10,
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: ed.surfaceLow, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: fonts.serif, fontSize: 20, color: ed.onSurface },

  heroRing: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(218,233,181,0.6)', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  heroDot: { width: 56, height: 56, borderRadius: 28, backgroundColor: ed.tertiary, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontFamily: fonts.serif, fontSize: 32, lineHeight: 40, color: ed.onSurface, textAlign: 'center' },
  heroSub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: ed.onSurfaceVariant, textAlign: 'center', maxWidth: 300, marginTop: 6 },
  codePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ed.card,
    borderRadius: 99,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(219,193,185,0.4)',
    ...edShadow,
  },
  codeText: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
  copyBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: ed.surfaceLow, alignItems: 'center', justifyContent: 'center' },
  statusChip: { borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3 },
  statusChipText: { fontFamily: fonts.semi, fontSize: 12 },
  toneGood: { backgroundColor: 'rgba(218,233,181,0.7)' },
  toneWait: { backgroundColor: '#FFF2DE' },
  toneBad: { backgroundColor: '#FFDAD6' },

  hintBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, backgroundColor: 'rgba(218,233,181,0.4)', borderRadius: 22, padding: 18, borderWidth: 1, borderColor: 'rgba(85,97,56,0.15)' },
  hintIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(85,97,56,0.15)', alignItems: 'center', justifyContent: 'center' },
  hintTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: ed.onTertiaryFixedVariant },
  hintText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: ed.onTertiaryFixedVariant },

  warnBox: { backgroundColor: '#FFF2DE', borderRadius: 22, padding: 18, gap: 12, borderWidth: 1, borderColor: '#F3CCA0' },
  warnText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 21, color: '#8B4C09', textAlign: 'center' },

  card: { backgroundColor: ed.card, borderRadius: 22, padding: 18, ...edShadow },
  cardTitle: { fontFamily: fonts.serifSemi, fontSize: 18, color: ed.onSurface },

  stepDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  pulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ed.primaryContainer },
  stepNum: { fontFamily: fonts.bold, fontSize: 11, color: ed.onSurfaceVariant },
  stepLine: { width: 2, flex: 1, marginTop: 2 },
  stepLabel: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
  stepSub: { fontFamily: fonts.medium, fontSize: 12, color: ed.outline, marginTop: 2 },
  stepAt: { fontFamily: fonts.medium, fontSize: 11.5, color: ed.onSurfaceVariant, marginTop: 1 },

  shopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 14, marginBottom: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(219,193,185,0.4)' },
  shopAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: ed.secondaryContainer, alignItems: 'center', justifyContent: 'center' },
  shopInitial: { fontFamily: fonts.serif, fontSize: 13, color: ed.onSecondaryContainer },
  shopName: { fontFamily: fonts.bold, fontSize: 14, color: ed.onSurface, flexShrink: 1 },
  chatBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: ed.surfaceLow, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  chatBtnText: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.onSurface },
  thumb: { width: 80, height: 96, borderRadius: 12 },
  brand: { fontFamily: fonts.semi, fontSize: 11, letterSpacing: 1, color: ed.onSurfaceVariant },
  itemTitle: { fontFamily: fonts.semi, fontSize: 14.5, lineHeight: 20, color: ed.onSurface, marginTop: 2 },
  itemPrice: { fontFamily: fonts.serifSemi, fontSize: 16, color: ed.onSurface, marginTop: 6 },
  divider: { height: 1, backgroundColor: 'rgba(219,193,185,0.4)', marginTop: 14, marginBottom: 12 },
  sumRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  totalPrice: { fontFamily: fonts.serif, fontSize: 21, color: ed.primary },

  pinWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: ed.surfaceLow, alignItems: 'center', justifyContent: 'center' },
  addrText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: ed.onSurfaceVariant },

  labelMd: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
  labelSm: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant },
  linkText: { fontFamily: fonts.semi, fontSize: 13, color: ed.primary },
  bodyMuted: { fontFamily: fonts.body, fontSize: 14.5, color: ed.onSurfaceVariant },
  bodyStrong: { fontFamily: fonts.semi, fontSize: 14.5, color: ed.onSurface },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: 'rgba(255,248,245,0.97)',
    shadowColor: '#231A11',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -6 },
    elevation: 12,
  },
  primaryBtn: { minHeight: 48, borderRadius: 99, backgroundColor: ed.primaryContainer, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20 },
  primaryBtnText: { fontFamily: fonts.semi, fontSize: 15, color: '#fff' },
  outlineBtn: { minHeight: 48, borderRadius: 99, borderWidth: 1, borderColor: ed.primaryContainer, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  outlineBtnText: { fontFamily: fonts.semi, fontSize: 15, color: ed.primaryContainer },
});
