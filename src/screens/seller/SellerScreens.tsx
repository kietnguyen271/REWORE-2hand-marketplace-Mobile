import { useCallback, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  ApiError,
  auctionsApi,
  conversationsApi,
  ordersApi,
  productsApi,
  sellerApi,
  sellerSubscriptionApi,
  walletApi,
  type Auction,
  type Order,
  type Product,
  type ProductCondition,
  type SellerStats,
  type SellerSubscriptionData,
  type UploadFile,
} from '@/api/rewore';
import { AppButton } from '@/components/AppButton';
import { AppScreen } from '@/components/AppScreen';
import { ImagePickerField } from '@/components/ImagePickerField';
import { Card, Section } from '@/components/Section';
import { EmptyState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { TopupSheet } from '@/components/TopupSheet';
import { colors } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { hasSellerAccess, useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { ORDER_STATUS_VI, dateTime, errorText, imageUrl, vnd } from '@/utils/rewore';

export const CATEGORY_OPTIONS = [
  { value: 'Jackets', label: 'Áo khoác' },
  { value: 'Hoodies', label: 'Áo nỉ & áo len' },
  { value: 'Shirts', label: 'Áo thun & sơ mi' },
  { value: 'Dresses', label: 'Đầm & váy' },
  { value: 'Denim', label: 'Quần' },
  { value: 'Bags', label: 'Túi & balo' },
  { value: 'Accessories', label: 'Giày & phụ kiện' },
];
const CONDITIONS: { value: ProductCondition; label: string }[] = [
  { value: 'NEW', label: 'Mới' },
  { value: 'LIKE_NEW', label: 'Như mới' },
  { value: 'GOOD', label: 'Tốt' },
  { value: 'FAIR', label: 'Khá' },
  { value: 'POOR', label: 'Cũ' },
];
const PRODUCT_STATUS_VI: Record<string, string> = {
  ACTIVE: 'Đang bán',
  PENDING_REVIEW: 'Chờ duyệt',
  REJECTED: 'Bị từ chối',
  SOLD: 'Đã bán',
  AUCTION: 'Đang đấu giá',
  HIDDEN: 'Đã ẩn',
  INACTIVE: 'Tạm ẩn',
  REMOVED: 'Đã xoá',
};
const num = (v: number) => new Intl.NumberFormat('vi-VN').format(v);
const digits = (v: string) => v.replace(/[^\d]/g, '');

function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T | ''; onChange: (v: T) => void }) {
  return (
    <View style={styles.chips}>
      {options.map((opt) => (
        <Pressable key={opt.value} style={[styles.chip, value === opt.value && styles.chipActive]} onPress={() => onChange(opt.value)}>
          <Text style={[styles.chipText, value === opt.value && styles.chipTextActive]}>{opt.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function NeedSeller() {
  return (
    <AppScreen title="Kênh người bán" subtitle="Tài khoản của bạn chưa được cấp quyền người bán. Hãy liên hệ admin để mở shop.">
      <AppButton title="Về trang chủ" onPress={() => router.replace('/')} />
    </AppScreen>
  );
}

/* ───────────────────────── Studio ───────────────────────── */
export function SellerStudioScreen() {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [stats, setStats] = useState<SellerStats | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [plan, setPlan] = useState<SellerSubscriptionData | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!hasSellerAccess(user)) return;
      Promise.allSettled([sellerApi.stats(), walletApi.balance(), sellerSubscriptionApi.get()]).then(([s, w, p]) => {
        if (s.status === 'fulfilled') setStats(s.value.data);
        else show(errorText(s.reason), 'error');
        if (w.status === 'fulfilled') setBalance(w.value.data.balance);
        if (p.status === 'fulfilled') setPlan(p.value.data);
      });
    }, [user, show])
  );

  if (!user) {
    return (
      <AppScreen title="Kênh người bán">
        <AppButton title="Đăng nhập" onPress={() => router.push('/(auth)/login')} />
      </AppScreen>
    );
  }
  if (!hasSellerAccess(user)) return <NeedSeller />;

  const pending = stats?.orders.byStatus.PENDING ?? 0;
  const isPremium = plan?.effectivePlan === 'PREMIUM';
  return (
    <AppScreen title="Kênh người bán" subtitle={(user as { sellerShopName?: string }).sellerShopName ?? user.sellerProfile?.shopName ?? user.name}>
      <View style={styles.statGrid}>
        <Stat label="Đang bán" value={stats?.products.byStatus.ACTIVE ?? 0} />
        <Stat label="Chờ duyệt" value={stats?.products.byStatus.PENDING_REVIEW ?? 0} />
        <Stat label="Đơn chờ xử lý" value={pending} />
        <Stat label="Phiên đang chạy" value={stats?.liveAuctions ?? 0} />
      </View>
      <Card>
        <Text style={styles.muted}>Doanh thu tháng này</Text>
        <Text style={styles.big}>{vnd(stats?.revenue.thisMonth ?? 0)}</Text>
        <Text style={styles.muted}>Tổng: {vnd(stats?.revenue.total ?? 0)}</Text>
      </Card>
      <Pressable onPress={() => router.push('/wallet')}>
        <Card>
          <Text style={styles.muted}>Ví của tôi</Text>
          <Text style={styles.big}>{balance === null ? '…' : vnd(balance)}</Text>
          <Text style={styles.muted}>Dùng để trả phí sàn {stats?.platformFees.rate ?? 5}% khi đăng bán · Bấm để nạp hoặc rút</Text>
        </Card>
      </Pressable>
      <Card>
        <Text style={styles.cardTitle}>Gói {isPremium ? 'PREMIUM' : 'FREE'}</Text>
        <Text style={styles.muted}>
          {isPremium
            ? `Đăng không giới hạn · đấu giá ${plan?.monthlyAuctionsUsed ?? 0}/${plan?.monthlyAuctionLimit ?? 4} phiên tháng này${plan?.subscriptionExpiresAt ? ` · hết hạn ${dateTime(plan.subscriptionExpiresAt)}` : ''}`
            : `Đã đăng ${plan?.monthlyUsedCount ?? 0}/${plan?.monthlyFreeProductLimit ?? 25} món tháng này. Nâng cấp Premium trên web để mở đấu giá.`}
        </Text>
      </Card>
      <AppButton title="Đăng món mới" onPress={() => router.push('/seller/product-form')} />
      <AppButton title={`Đơn hàng${pending ? ` (${pending} chờ xử lý)` : ''}`} variant="secondary" onPress={() => router.push('/seller/orders')} />
      <AppButton title="Sản phẩm của tôi" variant="secondary" onPress={() => router.push('/seller/products')} />
      <AppButton title="Đấu giá" variant="secondary" onPress={() => router.push('/seller/auctions')} />
      <AppButton title="Thông báo" variant="ghost" onPress={() => router.push('/notifications')} />
    </AppScreen>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

/* ───────────────────────── Sản phẩm ───────────────────────── */
export function SellerProductsScreen() {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await productsApi.list({ sellerId: user.id, limit: 100 });
      setItems(res.data);
    } catch (err) {
      show(errorText(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, show]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const remove = (product: Product) =>
    Alert.alert('Xoá sản phẩm', `Xoá "${product.title}"?`, [
      { text: 'Không', style: 'cancel' },
      {
        text: 'Xoá',
        style: 'destructive',
        onPress: async () => {
          try {
            await productsApi.delete(product.id);
            setItems((list) => list.filter((p) => p.id !== product.id));
          } catch (err) {
            show(errorText(err), 'error');
          }
        },
      },
    ]);

  if (!hasSellerAccess(user)) return <NeedSeller />;
  return (
    <AppScreen title="Sản phẩm của tôi" action={<AppButton title="Đăng món" onPress={() => router.push('/seller/product-form')} style={{ minHeight: 38 }} />}>
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="Chưa có sản phẩm" body="Đăng món đầu tiên để bắt đầu bán." />
      ) : (
        items.map((product) => {
          const cover = imageUrl(product.images?.[0]);
          return (
            <View key={product.id} style={styles.listRow}>
              {cover ? <Image source={{ uri: cover }} style={styles.thumb} /> : <View style={styles.thumb} />}
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.itemTitle} numberOfLines={1}>{product.title}</Text>
                <Text style={styles.price}>{vnd(product.price)}</Text>
                <Text style={styles.badgeInline}>{PRODUCT_STATUS_VI[product.status] ?? product.status}</Text>
                {product.status === 'REJECTED' && product.reviewNote ? <Text style={styles.error}>Lý do: {product.reviewNote}</Text> : null}
                <View style={styles.rowGap}>
                  <AppButton title="Sửa" variant="secondary" onPress={() => router.push({ pathname: '/seller/product-form', params: { id: product.id } })} style={styles.smallBtn} />
                  <AppButton title="Xoá" variant="danger" onPress={() => remove(product)} style={styles.smallBtn} />
                </View>
              </View>
            </View>
          );
        })
      )}
    </AppScreen>
  );
}

/* ───────────────────────── Đăng / sửa món ───────────────────────── */
export function SellerProductFormScreen({ id }: { id?: string }) {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [form, setForm] = useState({ title: '', description: '', price: '', category: '', condition: '' as ProductCondition | '', brand: '', size: '', color: '' });
  const [images, setImages] = useState<UploadFile[]>([]);
  const [existing, setExisting] = useState<string[]>([]);
  const [feeRate, setFeeRate] = useState(5);
  const [balance, setBalance] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [topupFor, setTopupFor] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      walletApi.get().then((res) => { setFeeRate(res.data.feePercent); setBalance(res.data.balance); }).catch(() => undefined);
      if (!id) return;
      productsApi
        .get(id)
        .then((res) => {
          const p = res.data;
          setForm({ title: p.title, description: p.description ?? '', price: num(p.price), category: p.category, condition: p.condition, brand: p.brand ?? '', size: p.size ?? '', color: p.color ?? '' });
          setExisting(p.images ?? []);
        })
        .catch((err) => show(errorText(err), 'error'));
    }, [id, show])
  );

  const price = Number(digits(form.price));
  const fee = Math.round((price * feeRate) / 100);

  const submit = async (skipWalletCheck = false) => {
    if (form.title.trim().length < 3) return show('Tên món tối thiểu 3 ký tự.', 'error');
    if (!price) return show('Nhập giá bán.', 'error');
    if (!form.category) return show('Chọn danh mục.', 'error');
    if (!form.condition) return show('Chọn tình trạng.', 'error');
    if (!id && images.length === 0) return show('Thêm ít nhất 1 ảnh thật của món đồ.', 'error');
    if (!id && !skipWalletCheck && balance !== null && fee > balance) return setTopupFor(fee);
    setSubmitting(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      price,
      category: form.category,
      condition: form.condition as ProductCondition,
      brand: form.brand.trim() || undefined,
      size: form.size.trim() || undefined,
      color: form.color.trim() || undefined,
      images: [...existing, ...images],
    };
    try {
      if (id) await productsApi.update(id, payload);
      else await productsApi.create(payload);
      show(id ? 'Đã lưu thay đổi.' : 'Đã đăng món. Món sẽ lên cửa hàng sau khi được duyệt (nếu cần).', 'success');
      router.replace('/seller/products');
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) setTopupFor(fee);
      else show(errorText(err, 'Không đăng được món.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) return <NeedSeller />;
  return (
    <AppScreen title={id ? 'Sửa món' : 'Đăng món mới'}>
      <TextField label="Tên món" value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} placeholder="Ví dụ: Áo khoác bomber nâu" />
      <TextField label="Giá bán (₫)" keyboardType="number-pad" value={form.price} onChangeText={(v) => setForm({ ...form, price: digits(v) ? num(Number(digits(v))) : '' })} />
      {!id && price > 0 ? (
        <View style={styles.feeBox}>
          <Text style={styles.muted}>Phí sàn {feeRate}% = <Text style={styles.bold}>{vnd(fee)}</Text> trừ từ ví khi đăng</Text>
          <Text style={[styles.muted, balance !== null && fee > balance && styles.error]}>Số dư ví: {balance === null ? '…' : vnd(balance)}</Text>
        </View>
      ) : null}
      <Text style={styles.fieldLabel}>Danh mục</Text>
      <Chips options={CATEGORY_OPTIONS} value={form.category} onChange={(v) => setForm({ ...form, category: v })} />
      <Text style={styles.fieldLabel}>Tình trạng</Text>
      <Chips options={CONDITIONS} value={form.condition} onChange={(v) => setForm({ ...form, condition: v })} />
      <TextField label="Mô tả (tuỳ chọn)" value={form.description} onChangeText={(v) => setForm({ ...form, description: v })} multiline />
      <View style={styles.rowGap}>
        <View style={{ flex: 1 }}><TextField label="Thương hiệu" value={form.brand} onChangeText={(v) => setForm({ ...form, brand: v })} /></View>
        <View style={{ flex: 1 }}><TextField label="Size" value={form.size} onChangeText={(v) => setForm({ ...form, size: v })} /></View>
      </View>
      <TextField label="Màu sắc" value={form.color} onChangeText={(v) => setForm({ ...form, color: v })} />
      {existing.length ? (
        <View style={styles.chips}>
          {existing.map((uri) => (
            <Pressable key={uri} onLongPress={() => setExisting((list) => list.filter((u) => u !== uri))}>
              <Image source={{ uri: imageUrl(uri) }} style={styles.existing} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <ImagePickerField label={id ? 'Thêm ảnh' : 'Ảnh sản phẩm'} multiple onChange={(list) => setImages(list as UploadFile[])} />
      <AppButton title={id ? 'Lưu thay đổi' : 'Đăng món'} onPress={() => submit()} loading={submitting} />
      <TopupSheet
        visible={topupFor !== null}
        required={topupFor ?? 0}
        reason="Số dư ví không đủ để trả phí đăng bán."
        action="đăng món"
        onClose={() => setTopupFor(null)}
        onPaid={() => {
          setTopupFor(null);
          void submit(true);
        }}
      />
    </AppScreen>
  );
}

/* ───────────────────────── Đơn hàng ───────────────────────── */
export function SellerOrdersScreen() {
  const show = useToastStore((state) => state.show);
  const user = useAuthStore((state) => state.user);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await ordersApi.list({ role: 'seller', limit: 80 });
      setOrders(res.data);
    } catch (err) {
      show(errorText(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [show]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => void load(), 15000);
      return () => clearInterval(timer);
    }, [load])
  );

  const act = (order: Order, key: string, fn: () => Promise<{ data: Order }>, done: string, confirm?: string) => {
    const go = async () => {
      setBusy(order.id + key);
      try {
        const res = await fn();
        setOrders((list) => list.map((o) => (o.id === order.id ? res.data : o)));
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

  const chat = async (order: Order) => {
    try {
      const res = await conversationsApi.start({ buyerId: order.buyerId, productId: order.productId ?? undefined });
      router.push({ pathname: '/chat/[id]', params: { id: res.data.id } });
    } catch (err) {
      show(errorText(err), 'error');
    }
  };

  if (!hasSellerAccess(user)) return <NeedSeller />;
  return (
    <AppScreen title="Đơn hàng" subtitle="Người mua chuyển tiền thẳng vào tài khoản của bạn. Nhận đủ tiền thì bấm Đã nhận tiền rồi gửi hàng.">
      {loading ? (
        <LoadingState />
      ) : orders.length === 0 ? (
        <EmptyState title="Chưa có đơn hàng" />
      ) : (
        orders.map((order) => {
          const cover = imageUrl(order.product?.images?.[0]);
          const unpaid = order.status === 'PENDING' && order.paymentStatus !== 'PAID';
          const canShip = order.paymentStatus === 'PAID' && (order.status === 'CONFIRMED' || order.status === 'PAID');
          return (
            <Card key={order.id}>
              <View style={styles.listRowPlain}>
                {cover ? <Image source={{ uri: cover }} style={styles.thumb} /> : <View style={styles.thumb} />}
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.itemTitle} numberOfLines={1}>{order.product?.title ?? 'Sản phẩm'}</Text>
                  <Text style={styles.muted}>{order.buyer?.name ?? 'Người mua'} · {dateTime(order.createdAt)}</Text>
                  <Text style={styles.price}>{vnd(order.totalPrice + order.shippingFee)}</Text>
                  <Text style={styles.badgeInline}>{ORDER_STATUS_VI[order.status] ?? order.status}</Text>
                </View>
              </View>
              {unpaid ? (
                <Text style={styles.warn}>{order.buyerMarkedPaidAt ? 'Người mua báo đã chuyển khoản. Kiểm tra ngân hàng rồi bấm Đã nhận tiền.' : 'Đang chờ người mua chuyển khoản.'}</Text>
              ) : null}
              {order.shippingAddress ? <Text style={styles.muted}>{order.shippingAddress}</Text> : null}
              <View style={styles.rowGap}>
                {unpaid ? <AppButton title="Đã nhận tiền" onPress={() => act(order, 'pay', () => ordersApi.confirmPayment(order.id), 'Đã xác nhận nhận tiền.', 'Bạn đã nhận đủ tiền trong tài khoản ngân hàng?')} loading={busy === order.id + 'pay'} style={styles.smallBtn} /> : null}
                {canShip ? <AppButton title="Đã giao hàng" onPress={() => act(order, 'ship', () => ordersApi.updateStatus(order.id, 'SHIPPED'), 'Đã cập nhật giao hàng.')} loading={busy === order.id + 'ship'} style={styles.smallBtn} /> : null}
                <AppButton title="Nhắn" variant="secondary" onPress={() => chat(order)} style={styles.smallBtn} />
                {['PENDING', 'CONFIRMED', 'PAID'].includes(order.status) ? (
                  <AppButton
                    title="Huỷ"
                    variant="danger"
                    onPress={() => act(order, 'cancel', () => ordersApi.updateStatus(order.id, 'CANCELLED'), 'Đã huỷ đơn.', order.paymentStatus === 'PAID' ? 'Đơn đã thanh toán. Huỷ sẽ bị trừ điểm và bạn phải tự hoàn tiền cho người mua.' : 'Huỷ đơn chưa thanh toán này?')}
                    style={styles.smallBtn}
                  />
                ) : null}
              </View>
            </Card>
          );
        })
      )}
    </AppScreen>
  );
}

/* ───────────────────────── Đấu giá ───────────────────────── */
export function SellerAuctionsScreen() {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ productId: '', startPrice: '', minIncrement: '', duration: 2 });
  const now = useNow(1000);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [a, p] = await Promise.all([auctionsApi.list({ limit: 50 }), productsApi.list({ sellerId: user.id, status: 'ACTIVE', limit: 100 })]);
      setAuctions(a.data.filter((x) => x.sellerId === user.id));
      setProducts(p.data.filter((x) => x.availabilityStatus === 'available'));
    } catch (err) {
      show(errorText(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, show]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const create = async () => {
    const startPrice = Number(digits(form.startPrice));
    const minIncrement = Number(digits(form.minIncrement));
    if (!form.productId) return show('Chọn sản phẩm.', 'error');
    if (!startPrice || !minIncrement) return show('Nhập giá khởi điểm và bước giá.', 'error');
    setCreating(true);
    try {
      const start = Date.now() - 5000;
      await auctionsApi.create({ productId: form.productId, startPrice, minIncrement, startTime: new Date(start).toISOString(), endTime: new Date(start + form.duration * 3600000).toISOString() });
      show('Đã mở phiên đấu giá.', 'success');
      setForm({ productId: '', startPrice: '', minIncrement: '', duration: 2 });
      void load();
    } catch (err) {
      show(errorText(err, 'Không tạo được phiên.'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const end = (auction: Auction) => {
    const hasBid = (auction._count?.bids ?? 0) > 0 || auction.currentBid > auction.startPrice;
    Alert.alert('Kết thúc phiên', hasBid ? `Kết thúc ở giá ${vnd(auction.currentBid)}? Người dẫn đầu thắng, tiền vào ví của bạn.` : 'Chưa có ai ra giá. Kết thúc phiên? Món trở lại cửa hàng.', [
      { text: 'Không', style: 'cancel' },
      {
        text: 'Kết thúc',
        style: 'destructive',
        onPress: async () => {
          try {
            await auctionsApi.close(auction.id);
            show('Đã kết thúc phiên.', 'success');
            void load();
          } catch (err) {
            show(errorText(err), 'error');
          }
        },
      },
    ]);
  };

  if (!hasSellerAccess(user)) return <NeedSeller />;
  return (
    <AppScreen title="Đấu giá" subtitle="Cần gói Premium · tối đa 4 phiên/tháng · mỗi phiên 1–3 giờ">
      <Section title="Mở phiên mới">
        <Card>
          <Text style={styles.fieldLabel}>Sản phẩm</Text>
          {products.length === 0 ? (
            <Text style={styles.muted}>Không có món đang bán để đấu giá.</Text>
          ) : (
            <Chips options={products.slice(0, 12).map((p) => ({ value: p.id, label: p.title.slice(0, 22) }))} value={form.productId} onChange={(v) => setForm({ ...form, productId: v })} />
          )}
          <View style={styles.rowGap}>
            <View style={{ flex: 1 }}>
              <TextField label="Giá khởi điểm" keyboardType="number-pad" value={form.startPrice} onChangeText={(v) => setForm({ ...form, startPrice: digits(v) ? num(Number(digits(v))) : '' })} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Bước giá" keyboardType="number-pad" value={form.minIncrement} onChangeText={(v) => setForm({ ...form, minIncrement: digits(v) ? num(Number(digits(v))) : '' })} />
            </View>
          </View>
          <Text style={styles.fieldLabel}>Thời lượng (bắt đầu ngay)</Text>
          <Chips options={[{ value: '1', label: '1 giờ' }, { value: '2', label: '2 giờ' }, { value: '3', label: '3 giờ' }]} value={String(form.duration) as '1' | '2' | '3'} onChange={(v) => setForm({ ...form, duration: Number(v) })} />
          <AppButton title="Mở phiên" onPress={create} loading={creating} />
        </Card>
      </Section>

      <Section title="Phiên của tôi">
        {loading ? (
          <LoadingState />
        ) : auctions.length === 0 ? (
          <EmptyState title="Chưa có phiên nào" />
        ) : (
          auctions.map((auction) => (
            <Card key={auction.id}>
              <Pressable onPress={() => router.push({ pathname: '/auctions/[id]', params: { id: auction.id } })}>
                <Text style={styles.itemTitle}>{auction.product?.title ?? 'Phiên đấu giá'}</Text>
                <Text style={styles.price}>{vnd(auction.currentBid || auction.startPrice)}</Text>
                <Text style={styles.muted}>
                  {auction.status === 'LIVE' ? `Còn ${formatCountdown(auction.endTime, now)}` : auction.status === 'UPCOMING' ? 'Sắp diễn ra' : auction.status === 'ENDED' ? 'Đã kết thúc' : 'Đã huỷ'} · {auction._count?.bids ?? 0} lượt ra giá
                </Text>
              </Pressable>
              {auction.status === 'LIVE' ? <AppButton title="Kết thúc phiên" variant="secondary" onPress={() => end(auction)} /> : null}
            </Card>
          ))
        )}
      </Section>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { width: '48%', backgroundColor: colors.card, borderRadius: 20, padding: 16, gap: 2, shadowColor: '#3B2A20', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  statValue: { fontSize: 24, fontWeight: '900', color: colors.ink },
  big: { fontSize: 26, fontWeight: '900', color: colors.terracottaDark },
  cardTitle: { color: colors.ink, fontWeight: '800', fontSize: 16 },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  bold: { fontWeight: '800', color: colors.ink },
  error: { color: colors.danger },
  warn: { color: '#8B4C09', fontSize: 12, lineHeight: 18 },
  listRow: { flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: 20, padding: 12, shadowColor: '#3B2A20', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  listRowPlain: { flexDirection: 'row', gap: 12 },
  thumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: colors.ivory },
  existing: { width: 64, height: 64, borderRadius: 10 },
  itemTitle: { color: colors.ink, fontWeight: '800' },
  price: { color: colors.terracottaDark, fontWeight: '900' },
  badgeInline: { alignSelf: 'flex-start', backgroundColor: '#F2DFD1', color: colors.ink, fontSize: 11, fontWeight: '700', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  rowGap: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  smallBtn: { minHeight: 36, paddingHorizontal: 12 },
  feeBox: { backgroundColor: '#FFF1E8', borderRadius: 12, padding: 10, gap: 2 },
  fieldLabel: { color: colors.ink, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: colors.paper },
  chipActive: { backgroundColor: colors.terracotta, borderColor: colors.terracotta },
  chipText: { color: colors.ink, fontSize: 13 },
  chipTextActive: { color: '#fff', fontWeight: '700' },
});

