import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Gavel, Plus } from 'lucide-react-native';
import { auctionsApi, productsApi, sellerSubscriptionApi, type Auction, type Product, type SellerSubscriptionData } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';
import { Btn, Card, Chips, Empty, Field, Notice, Pill, SellerStackHeader, digits, k, moneyInput, num } from './kit';

const STATUS_UI: Record<string, { label: string; bg: string; fg: string }> = {
  LIVE: { label: 'Đang live', bg: '#FFDAD6', fg: '#93000A' },
  UPCOMING: { label: 'Sắp diễn ra', bg: '#FFF1E0', fg: '#7B4A10' },
  ENDED: { label: 'Đã kết thúc', bg: '#E7EFD9', fg: '#3D4A22' },
  CANCELLED: { label: 'Đã huỷ', bg: ed.surfaceVariant, fg: ed.onSurfaceVariant },
};

function orderBadge(o?: Auction['order']) {
  if (!o) return null;
  const green = { bg: '#E7EFD9', fg: '#3D4A22' };
  const orange = { bg: '#FFF1E0', fg: '#7B4A10' };
  const grey = { bg: ed.surfaceVariant, fg: ed.onSurfaceVariant };
  if (o.status === 'CANCELLED') return { label: 'Đơn đã huỷ', ...grey };
  if (o.status === 'REFUNDED') return { label: 'Đã hoàn tiền', ...grey };
  if (o.status === 'COMPLETED') return { label: 'Đơn hoàn tất', ...green };
  if (o.status === 'SHIPPED' || o.status === 'DELIVERED') return { label: 'Đang giao hàng', ...green };
  if (o.paymentStatus === 'PAID') return o.shippingAddress ? { label: 'Đã nhận tiền · Cần gửi hàng', ...green } : { label: 'Đã thanh toán ví · Chờ nhập địa chỉ', ...orange };
  return { label: o.shippingAddress ? 'Chờ người thắng chuyển khoản' : 'Chờ người thắng nhập địa chỉ & thanh toán', ...orange };
}

const shortDate = (iso: string) => new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

/* ───────────── Danh sách phiên ───────────── */
export function SellerAuctionsScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const show = useToastStore((s) => s.show);
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const now = useNow(1000);

  const load = useCallback(async () => {
    if (!user) return;
    const [a, sb] = await Promise.allSettled([auctionsApi.list({ limit: 50 }), sellerSubscriptionApi.get()]);
    if (a.status === 'fulfilled') {
      setAuctions(a.value.data.filter((x) => x.sellerId === user.id));
      setError('');
    } else setError(errorText(a.reason, 'Không tải được dữ liệu đấu giá.'));
    if (sb.status === 'fulfilled') setSub(sb.value.data);
    setLoading(false);
    setRefreshing(false);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => void load(), 5000);
      return () => clearInterval(t);
    }, [load])
  );

  const premium = sub?.effectivePlan === 'PREMIUM';
  const live = auctions.filter((a) => a.status === 'LIVE').length;

  const run = (a: Auction, key: string, fn: () => Promise<unknown>, done: string, text: string, destructive?: boolean) =>
    Alert.alert('Xác nhận', text, [
      { text: 'Không', style: 'cancel' },
      {
        text: 'Đồng ý',
        style: destructive ? 'destructive' : 'default',
        onPress: async () => {
          setBusy(a.id + key);
          try {
            await fn();
            show(done, 'success');
            void load();
          } catch (err) {
            show(errorText(err, key === 'cancel' ? 'Không thể hủy phiên đấu giá.' : 'Không thể chốt phiên đấu giá.'), 'error');
          } finally {
            setBusy('');
          }
        },
      },
    ]);

  return (
    <View style={k.root}>
      <SellerStackHeader title="Đấu giá của shop" fallback="/seller/more" />
      <FlatList
        data={loading ? [] : auctions}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12, paddingBottom: insets.bottom + 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={ed.primary} />}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Text style={k.muted}>Theo dõi phiên đấu giá đã tạo. Chọn một sản phẩm đã đăng để mở phiên đấu giá.</Text>
            {sub ? (
              premium ? (
                <Notice tone={(sub.monthlyAuctionsUsed ?? 0) >= (sub.monthlyAuctionLimit ?? 4) ? 'error' : 'ok'}>
                  {`Hạn mức gói PREMIUM tháng này: ${sub.monthlyAuctionsUsed ?? 0}/${sub.monthlyAuctionLimit ?? 4} phiên.`}
                </Notice>
              ) : (
                <Notice action="Nâng cấp Premium" onAction={() => router.push('/seller/premium')}>
                  Tạo phiên đấu giá mới yêu cầu gói PREMIUM (gói hiện tại: FREE).
                </Notice>
              )
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={s.stat}><Text style={s.statValue}>{num(auctions.length)}</Text><Text style={k.muted}>Tổng đấu giá</Text></View>
              <View style={s.stat}><Text style={[s.statValue, { color: ed.error }]}>{num(live)}</Text><Text style={k.muted}>Đang live</Text></View>
            </View>
            {loading ? <ActivityIndicator color={ed.primary} style={{ marginTop: 30 }} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? null : (
            <Empty
              icon={<Gavel size={40} color={ed.outlineVariant} strokeWidth={1.5} />}
              title={error || 'Chưa có đấu giá'}
              body={error ? undefined : 'Tạo phiên đấu giá đầu tiên từ một sản phẩm đã đăng.'}
              action={error ? undefined : 'Tạo phiên đấu giá'}
              onAction={() => router.push('/seller/auction-new')}
            />
          )
        }
        renderItem={({ item: a }) => {
          const st = STATUS_UI[a.status] ?? STATUS_UI.ENDED;
          const ob = a.status === 'ENDED' ? orderBadge(a.order) : null;
          const bids = a._count?.bids ?? 0;
          return (
            <View style={s.card}>
              <TouchableOpacity style={{ flexDirection: 'row', gap: 12 }} activeOpacity={0.9} onPress={() => router.push({ pathname: '/auctions/[id]', params: { id: a.id } })}>
                {a.product?.images?.[0] ? <Image source={{ uri: imageUrl(a.product.images[0]) }} style={k.thumb} /> : <View style={k.thumb} />}
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.title} numberOfLines={2}>{a.product?.title ?? 'Phiên đấu giá'}</Text>
                  <Text style={k.muted}>{shortDate(a.startTime)} – {shortDate(a.endTime)}</Text>
                  <Text style={k.price}>{vnd(a.currentBid || a.startPrice)}</Text>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    <Pill label={st.label} bg={st.bg} fg={st.fg} />
                    {ob ? <Pill label={ob.label} bg={ob.bg} fg={ob.fg} /> : null}
                  </View>
                </View>
              </TouchableOpacity>
              <Text style={k.muted}>
                Khởi điểm {vnd(a.startPrice)} · Bước giá {vnd(a.minIncrement)} · {bids} lượt ra giá
                {a.status === 'LIVE' ? ` · còn ${formatCountdown(a.endTime, now)}` : a.status === 'UPCOMING' ? ` · bắt đầu sau ${formatCountdown(a.startTime, now)}` : ''}
              </Text>
              <View style={s.actions}>
                <Btn small variant="secondary" title="Xem phiên" onPress={() => router.push({ pathname: '/auctions/[id]', params: { id: a.id } })} />
                {a.status === 'ENDED' && a.order?.id ? <Btn small title="Quản lý đơn hàng" onPress={() => router.push('/seller/orders')} /> : null}
                {a.status === 'LIVE' ? (
                  <Btn
                    small
                    title="Kết thúc phiên"
                    loading={busy === a.id + 'close'}
                    style={{ backgroundColor: ed.tertiary }}
                    onPress={() => {
                      const hasBid = bids > 0 || a.currentBid > a.startPrice;
                      run(
                        a,
                        'close',
                        () => auctionsApi.close(a.id),
                        'Đã kết thúc phiên.',
                        hasBid ? `Kết thúc phiên ở giá ${vnd(a.currentBid)}? Người đang dẫn đầu sẽ thắng, tiền được chuyển vào ví của bạn.` : 'Chưa có ai ra giá. Kết thúc phiên ngay? Món sẽ trở lại cửa hàng.'
                      );
                    }}
                  />
                ) : null}
                {a.status === 'LIVE' || a.status === 'UPCOMING' ? (
                  <Btn small variant="danger" title="Hủy phiên" loading={busy === a.id + 'cancel'} onPress={() => run(a, 'cancel', () => auctionsApi.cancel(a.id), 'Đã huỷ phiên.', 'Hủy phiên đấu giá này? Sản phẩm sẽ quay lại trạng thái bán thường.', true)} />
                ) : null}
              </View>
            </View>
          );
        }}
      />
      <TouchableOpacity style={[s.fab, { bottom: insets.bottom + 18 }]} onPress={() => router.push('/seller/auction-new')} activeOpacity={0.9}>
        <Plus size={20} color="#fff" strokeWidth={2.4} />
        <Text style={s.fabText}>Tạo phiên</Text>
      </TouchableOpacity>
    </View>
  );
}

/* ───────────── Tạo phiên mới ───────────── */
const DURATIONS = [
  { value: '60', label: '1 giờ' },
  { value: '120', label: '2 giờ (khuyên dùng)' },
  { value: '180', label: '3 giờ' },
  { value: 'custom', label: 'Tuỳ chọn' },
] as const;
type Duration = (typeof DURATIONS)[number]['value'];
const QUICK_CUSTOM = [30, 45, 90, 150];
// Không có bộ chọn giờ native trong app nên "Hẹn giờ" dùng các mốc nhanh.
const START_OFFSETS = [
  { value: '15', label: 'Sau 15 phút' },
  { value: '30', label: 'Sau 30 phút' },
  { value: '60', label: 'Sau 1 giờ' },
  { value: '180', label: 'Sau 3 giờ' },
  { value: 'tonight', label: 'Tối nay 20:00' },
  { value: 'tomorrow', label: 'Mai 20:00' },
];
function startFromOffset(v: string, now: number) {
  if (v === 'tonight' || v === 'tomorrow') {
    const d = new Date(now);
    d.setHours(20, 0, 0, 0);
    if (v === 'tomorrow') d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  return now + Number(v) * 60000;
}

export function SellerAuctionNewScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const show = useToastStore((s) => s.show);
  const [products, setProducts] = useState<Product[]>([]);
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [productId, setProductId] = useState('');
  const [startPrice, setStartPrice] = useState('');
  const [minIncrement, setMinIncrement] = useState('');
  const [startMode, setStartMode] = useState<'now' | 'later'>('now');
  const [startOffset, setStartOffset] = useState('30');
  const [duration, setDuration] = useState<Duration>('120');
  const [customMinutes, setCustomMinutes] = useState('30');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const now = useNow(30000);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      Promise.allSettled([productsApi.list({ sellerId: user.id, limit: 80, sortBy: 'newest' }), sellerSubscriptionApi.get()])
        .then(([p, sb]) => {
          if (p.status === 'fulfilled') setProducts(p.value.data);
          else setSubmitError(errorText(p.reason, 'Không tải được sản phẩm của shop.'));
          if (sb.status === 'fulfilled') setSub(sb.value.data);
        })
        .finally(() => setLoading(false));
    }, [user])
  );

  const selectable = useMemo(() => products.filter((p) => p.status === 'ACTIVE' && p.availabilityStatus === 'available'), [products]);
  const premium = sub ? sub.effectivePlan === 'PREMIUM' : false;
  const limit = sub?.monthlyAuctionLimit ?? 4;
  const used = sub?.monthlyAuctionsUsed ?? 0;
  const limitReached = premium && limit > 0 && used >= limit;
  const minutes = duration === 'custom' ? Number(digits(customMinutes)) || 0 : Number(duration);
  const startMs = startMode === 'now' ? now : startFromOffset(startOffset, now);
  const endMs = startMs + minutes * 60000;

  const pick = (p: Product) => {
    setProductId(p.id);
    if (!startPrice) setStartPrice(num(p.price));
    if (!minIncrement) setMinIncrement(num(Math.max(10000, Math.round((p.price * 0.05) / 10000) * 10000)));
    setErrors((e) => ({ ...e, productId: '' }));
  };

  const submit = async () => {
    setSubmitError('');
    const next: Record<string, string> = {};
    const sp = Number(digits(startPrice));
    const mi = Number(digits(minIncrement));
    if (!productId) next.productId = 'Chọn sản phẩm để tạo đấu giá.';
    if (sp <= 0) next.startPrice = 'Giá khởi điểm phải lớn hơn 0.';
    if (mi <= 0) next.minIncrement = 'Bước giá phải lớn hơn 0.';
    if (minutes < 30) next.duration = 'Thời lượng tối thiểu là 30 phút.';
    else if (minutes > 180) next.duration = 'Thời lượng tối đa là 3 giờ.';
    if (startMode === 'later' && startFromOffset(startOffset, Date.now()) < Date.now()) next.start = 'Giờ bắt đầu phải ở tương lai.';
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSubmitting(true);
    try {
      // Bắt đầu ngay: lùi vài giây để server coi là đang diễn ra, thời lượng tính đủ từ lúc tạo (giống web).
      const t = Date.now();
      const start = startMode === 'now' ? t - 5000 : startFromOffset(startOffset, t);
      const end = (startMode === 'now' ? t : start) + minutes * 60000;
      await auctionsApi.create({ productId, startPrice: sp, minIncrement: mi, startTime: new Date(start).toISOString(), endTime: new Date(end).toISOString() });
      show('Đã tạo phiên đấu giá.', 'success');
      router.replace('/seller/auctions');
    } catch (err) {
      setSubmitError(errorText(err, 'Không thể tạo đấu giá.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={k.root}>
      <SellerStackHeader title="Tạo đấu giá" fallback="/seller/auctions" />
      {loading ? (
        <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} />
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 110 }} keyboardShouldPersistTaps="handled">
            <Text style={k.muted}>Chọn sản phẩm đã đăng, đặt giá khởi điểm, bước giá và thời gian chạy phiên đấu giá.</Text>
            {!premium ? (
              <Notice action="Nâng cấp Premium" onAction={() => router.push('/seller/premium')}>
                Shop đang ở gói FREE nên chưa thể mở đấu giá. Vui lòng nâng cấp PREMIUM (tối đa 4 phiên/tháng) trước khi tạo.
              </Notice>
            ) : (
              <Notice tone={limitReached ? 'error' : 'ok'}>
                {`Hạn mức đấu giá gói PREMIUM tháng này: ${used}/${limit} phiên${limitReached ? ' — Bạn đã dùng hết lượt đấu giá tháng này.' : ` (còn lại ${Math.max(0, limit - used)} phiên).`}`}
              </Notice>
            )}

            <Card>
              <Text style={k.sectionTitle}>1. Sản phẩm</Text>
              {selectable.length === 0 ? (
                <Text style={k.body}>Chưa có món nào đang bán ngay để đấu giá. Món phải ở trạng thái Đang bán (không phải lịch Drop).</Text>
              ) : (
                selectable.map((p) => {
                  const on = p.id === productId;
                  return (
                    <TouchableOpacity key={p.id} style={[s.pick, on && s.pickOn]} onPress={() => pick(p)} activeOpacity={0.85}>
                      {p.images?.[0] ? <Image source={{ uri: imageUrl(p.images[0]) }} style={s.pickImg} /> : <View style={s.pickImg} />}
                      <View style={{ flex: 1 }}>
                        <Text style={s.title} numberOfLines={1}>{p.title}</Text>
                        <Text style={k.muted}>{vnd(p.price)}</Text>
                      </View>
                      {on ? <CheckCircle2 size={20} color={ed.primary} /> : null}
                    </TouchableOpacity>
                  );
                })
              )}
              {errors.productId ? <Text style={k.error}>{errors.productId}</Text> : null}
            </Card>

            <Card>
              <Text style={k.sectionTitle}>2. Giá</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Giá khởi điểm (₫)" value={startPrice} onChangeText={(v) => setStartPrice(moneyInput(v))} keyboardType="number-pad" error={errors.startPrice} />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Bước giá (₫)" value={minIncrement} onChangeText={(v) => setMinIncrement(moneyInput(v))} keyboardType="number-pad" error={errors.minIncrement} />
                </View>
              </View>
            </Card>

            <Card>
              <Text style={k.sectionTitle}>3. Thời gian</Text>
              <Text style={k.label}>Bắt đầu</Text>
              <Chips options={[{ value: 'now' as const, label: 'Bắt đầu ngay' }, { value: 'later' as const, label: 'Hẹn giờ' }]} value={startMode} onChange={setStartMode} />
              {startMode === 'later' ? <Chips options={START_OFFSETS} value={startOffset} onChange={setStartOffset} /> : null}
              {errors.start ? <Text style={k.error}>{errors.start}</Text> : null}
              <Text style={k.label}>Thời lượng</Text>
              <Chips options={[...DURATIONS]} value={duration} onChange={setDuration} />
              {duration === 'custom' ? (
                <>
                  <Chips options={QUICK_CUSTOM.map((m) => ({ value: String(m), label: `${m} phút` }))} value={digits(customMinutes)} onChange={setCustomMinutes} />
                  <Field label="Số phút (30 – 180)" value={customMinutes} onChangeText={(v) => setCustomMinutes(digits(v).slice(0, 3))} keyboardType="number-pad" />
                </>
              ) : null}
              {errors.duration ? <Text style={k.error}>{errors.duration}</Text> : null}
              <View style={s.timeline}>
                <Text style={k.muted}>Bắt đầu: <Text style={k.strong}>{shortDate(new Date(startMs).toISOString())}</Text></Text>
                <Text style={k.muted}>Kết thúc: <Text style={k.strong}>{minutes >= 30 && minutes <= 180 ? shortDate(new Date(endMs).toISOString()) : '—'}</Text></Text>
              </View>
            </Card>
            {submitError ? <Notice tone="error">{submitError}</Notice> : null}
          </ScrollView>
          <View style={{ padding: 16, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: ed.surfaceVariant, backgroundColor: ed.surface }}>
            <Btn title="Tạo phiên đấu giá" onPress={submit} loading={submitting} disabled={!premium || limitReached || selectable.length === 0} />
          </View>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  stat: { flex: 1, backgroundColor: ed.card, borderRadius: 16, padding: 14, ...edShadow },
  statValue: { fontFamily: fonts.serifSemi, fontSize: 26, color: ed.onSurface },
  card: { backgroundColor: ed.card, borderRadius: 18, padding: 12, gap: 8, ...edShadow },
  title: { fontFamily: fonts.semi, fontSize: 14.5, color: ed.onSurface, lineHeight: 19 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fab: { position: 'absolute', right: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: ed.primary, borderRadius: 99, paddingHorizontal: 18, paddingVertical: 13, ...edShadow, shadowOpacity: 0.2 },
  fabText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, borderWidth: 1, borderColor: ed.surfaceVariant },
  pickOn: { borderColor: ed.primary, backgroundColor: ed.surfaceLow },
  pickImg: { width: 48, height: 48, borderRadius: 10, backgroundColor: ed.surfaceVariant },
  timeline: { backgroundColor: ed.surfaceLow, borderRadius: 12, padding: 10, gap: 2 },
});
