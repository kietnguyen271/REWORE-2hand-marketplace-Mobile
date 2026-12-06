/**
 * Thanh toán — thiết kế theo bản Stitch: đếm ngược giữ hàng, thẻ món theo shop, địa chỉ nhận hàng (xem / sửa),
 * vận chuyển, phương thức thanh toán, chi tiết tiền, thanh "Thanh toán ngay" cố định.
 * Đúng luồng thật: tạo đơn rồi sang trang đơn để quét VietQR chuyển khoản thẳng cho shop; phí ship hiện miễn phí.
 */
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, BadgeCheck, CheckCircle2, MapPin, QrCode, ShieldCheck, Store, Truck } from 'lucide-react-native';
import { ordersApi, productsApi, sellerDisplayName, type Order, type Product } from '@/api/rewore';
import { CONDITION_VI, ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

export function CheckoutScreen({ productId, orderId }: { productId: string; orderId?: string }) {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [product, setProduct] = useState<Product | null>(null);
  // Đơn thắng đấu giá có sẵn: chỉ cần bổ sung địa chỉ nhận hàng (giống web /checkout?orderId=).
  const [existingOrder, setExistingOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    receiverName: user?.name ?? '',
    receiverPhone: (user as { phone?: string } | null)?.phone ?? '',
    shippingAddress: (user as { address?: string } | null)?.address ?? '',
    note: '',
  });
  // Chưa có đủ thông tin người nhận thì mở sẵn ô nhập.
  const [editing, setEditing] = useState(() => !(form.receiverName.trim() && form.receiverPhone.trim() && form.shippingAddress.trim()));
  const now = useNow(1000, Boolean(product?.hold?.heldByMe));

  useEffect(() => {
    if (orderId) {
      ordersApi
        .get(orderId)
        .then((res) => {
          const order = res.data;
          // Đã có địa chỉ thì không cần ở đây nữa: về trang đơn.
          if (order.shippingAddress?.trim()) {
            router.replace({ pathname: '/orders/[id]', params: { id: order.id } });
            return;
          }
          setExistingOrder(order);
          if (order.product) {
            setProduct({
              ...(order.product as unknown as Product),
              price: order.totalPrice,
              condition: '' as Product['condition'],
              brand: order.product.brand ?? null,
              size: order.product.size ?? null,
              sellerId: order.sellerId,
              seller: order.seller,
              hold: null,
            } as Product);
          }
        })
        .catch((err) => show(errorText(err, 'Không tải được đơn hàng.'), 'error'))
        .finally(() => setLoading(false));
      return;
    }
    productsApi
      .get(productId)
      .then((res) => setProduct(res.data))
      .catch((err) => show(errorText(err, 'Không tải được sản phẩm.'), 'error'))
      .finally(() => setLoading(false));
  }, [orderId, productId, show]);

  const validate = () => {
    if (form.receiverName.trim().length < 2) return 'Nhập tên người nhận.';
    if (form.receiverPhone.trim().length < 8) return 'Nhập số điện thoại hợp lệ.';
    if (!form.shippingAddress.trim()) return 'Nhập địa chỉ nhận hàng.';
    return '';
  };

  const submit = async () => {
    const problem = validate();
    if (problem) {
      setEditing(true);
      return show(problem, 'error');
    }
    setSubmitting(true);
    try {
      const shipping = {
        receiverName: form.receiverName.trim(),
        receiverPhone: form.receiverPhone.trim(),
        shippingAddress: form.shippingAddress.trim(),
        note: form.note.trim() || undefined,
      };
      if (existingOrder) {
        const res = await ordersApi.updateShipping(existingOrder.id, shipping);
        show(res.data.paymentStatus === 'PAID' ? 'Đã lưu địa chỉ. Người bán sẽ gửi hàng cho bạn.' : 'Đã lưu địa chỉ. Hãy chuyển khoản cho người bán.', 'success');
        router.replace({ pathname: '/orders/[id]', params: { id: res.data.id } });
        return;
      }
      const res = await ordersApi.create({ productId, ...shipping });
      show('Đã tạo đơn. Hãy chuyển khoản cho người bán.', 'success');
      router.replace({ pathname: '/orders/[id]', params: { id: res.data.id, placed: '1' } });
    } catch (err) {
      show(errorText(err, 'Không thể tạo đơn hàng.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !product) {
    return (
      <View style={[sty.root, { alignItems: 'center', justifyContent: 'center', gap: 14 }]}>
        {loading ? (
          <ActivityIndicator color={ed.primary} />
        ) : (
          <>
            <Text style={sty.labelMd}>Không tìm thấy sản phẩm</Text>
            <TouchableOpacity style={sty.outlineSm} onPress={() => router.back()}>
              <Text style={sty.linkText}>Quay lại</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  const cover = imageUrl(product.images?.[0]);
  const shippingFee = 0;
  const total = product.price + shippingFee;
  const prepaid = existingOrder?.paymentStatus === 'PAID';
  const holdLeft = product.hold?.heldByMe ? new Date(product.hold.expiresAt).getTime() - now : 0;
  const spec = [product.size && `Size ${product.size}`, CONDITION_VI[product.condition]].filter(Boolean).join(' · ');

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />

      {/* 1. Thanh trên */}
      <View style={[sty.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity style={sty.backBtn} onPress={() => router.back()} accessibilityLabel="Quay lại">
          <ArrowLeft size={20} color={ed.onSurface} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={sty.headerTitle}>Thanh toán</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 16, gap: 16, paddingBottom: 110 + insets.bottom }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* 2. Đếm ngược giữ hàng */}
          {holdLeft > 0 ? (
            <View style={sty.holdBanner}>
              <Text style={sty.holdText}>
                ⏱ Đang giữ hàng trong <Text style={{ fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }}>{formatCountdown(product.hold!.expiresAt, now)}</Text> · Hoàn tất để giữ sản phẩm
              </Text>
            </View>
          ) : null}

          {/* 3. Món hàng */}
          <View style={sty.card}>
            <View style={sty.shopRow}>
              <Store size={18} color={ed.onSurfaceVariant} strokeWidth={2} />
              <Text style={sty.labelMd} numberOfLines={1}>{sellerDisplayName(product.seller, 'Shop')}</Text>
              {product.seller?.isVerified ? (
                <View style={sty.verified}>
                  <BadgeCheck size={13} color={ed.onTertiaryFixedVariant} strokeWidth={2.2} />
                  <Text style={sty.verifiedText}>Đã xác thực</Text>
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
              {cover ? <Image source={{ uri: cover }} style={sty.thumb} /> : <View style={[sty.thumb, { backgroundColor: ed.surfaceLow }]} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                {product.brand ? <Text style={sty.brand}>{product.brand.toUpperCase()}</Text> : null}
                <Text style={sty.itemTitle} numberOfLines={2}>{product.title}</Text>
                {spec ? <Text style={[sty.labelSm, { marginTop: 4 }]}>{spec}</Text> : null}
                <Text style={sty.itemPrice}>{vnd(product.price)}</Text>
              </View>
            </View>
          </View>

          {/* 4. Địa chỉ nhận hàng */}
          <View style={sty.card}>
            <View style={sty.cardHead}>
              <Text style={sty.labelMd}>Địa chỉ nhận hàng</Text>
              {!editing ? (
                <TouchableOpacity onPress={() => setEditing(true)} hitSlop={8}>
                  <Text style={sty.linkText}>Thay đổi</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {editing ? (
              <View style={{ gap: 10 }}>
                <Field label="Họ tên người nhận" value={form.receiverName} onChange={(v) => setForm({ ...form, receiverName: v })} />
                <Field label="Số điện thoại" value={form.receiverPhone} onChange={(v) => setForm({ ...form, receiverPhone: v })} keyboardType="phone-pad" />
                <Field label="Địa chỉ" value={form.shippingAddress} onChange={(v) => setForm({ ...form, shippingAddress: v })} multiline />
                <TouchableOpacity
                  style={sty.doneBtn}
                  onPress={() => {
                    const problem = validate();
                    if (problem) show(problem, 'error');
                    else setEditing(false);
                  }}
                >
                  <Text style={sty.doneBtnText}>Lưu địa chỉ</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                <MapPin size={20} color={ed.primary} strokeWidth={2} style={{ marginTop: 2 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={sty.bodyStrong}>{form.receiverName} · {form.receiverPhone}</Text>
                  <Text style={[sty.labelSm, { lineHeight: 19 }]}>{form.shippingAddress}</Text>
                </View>
              </View>
            )}
            <TextInput
              value={form.note}
              onChangeText={(v) => setForm({ ...form, note: v })}
              placeholder="Ghi chú cho shop (tuỳ chọn)"
              placeholderTextColor={ed.outline}
              style={[sty.input, { marginTop: 12 }]}
            />
          </View>

          {/* 5. Vận chuyển */}
          <View style={sty.card}>
            <Text style={[sty.labelMd, { marginBottom: 12 }]}>Phương thức vận chuyển</Text>
            <View style={sty.optionRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <Truck size={20} color={ed.primary} strokeWidth={2} />
                <Text style={sty.body}>Shop giao hàng tận nơi</Text>
              </View>
              <Text style={[sty.labelMd, { color: ed.tertiary }]}>Miễn phí</Text>
            </View>
          </View>

          {/* 6. Thanh toán */}
          <View style={sty.card}>
            <Text style={[sty.labelMd, { marginBottom: 12 }]}>Phương thức thanh toán</Text>
            <View style={sty.optionRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <CheckCircle2 size={18} color={ed.primary} strokeWidth={2.2} />
                <Text style={sty.body}>{prepaid ? 'Đã thanh toán qua ví REWORE (thắng đấu giá)' : 'Chuyển khoản VietQR cho shop'}</Text>
              </View>
              <QrCode size={20} color={ed.primary} strokeWidth={2} />
            </View>
          </View>

          {/* 7. Chi tiết thanh toán */}
          <View style={sty.card}>
            <Text style={[sty.labelMd, { marginBottom: 12 }]}>Chi tiết thanh toán</Text>
            <View style={{ gap: 10 }}>
              <View style={sty.sumRow}>
                <Text style={sty.bodyMuted}>Tạm tính</Text>
                <Text style={sty.bodyStrong}>{vnd(product.price)}</Text>
              </View>
              <View style={sty.sumRow}>
                <Text style={sty.bodyMuted}>Phí vận chuyển</Text>
                <Text style={[sty.bodyStrong, { color: ed.tertiary }]}>Miễn phí</Text>
              </View>
              <View style={[sty.sumRow, sty.sumTotal]}>
                <Text style={sty.bodyStrong}>Tổng cộng</Text>
                <Text style={sty.totalPrice}>{vnd(total)}</Text>
              </View>
            </View>
          </View>

          {/* 8. Cách thanh toán hoạt động */}
          <View style={sty.trustBox}>
            <ShieldCheck size={22} color={ed.tertiary} strokeWidth={2.2} />
            <Text style={sty.trustText}>
              <Text style={{ fontFamily: fonts.bold }}>Thanh toán trực tiếp cho shop</Text> — sau khi đặt đơn bạn quét mã VietQR của shop để chuyển khoản. Shop xác nhận đã nhận tiền rồi mới gửi hàng; bạn theo dõi trạng thái trong mục Đơn hàng.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* 9. Thanh thanh toán */}
      <View style={[sty.bottomBar, { paddingBottom: insets.bottom + 14 }]}>
        <View>
          <Text style={sty.labelSm}>{prepaid ? 'Đã trả qua ví' : 'Tổng thanh toán'}</Text>
          <Text style={sty.barTotal}>{vnd(total)}</Text>
        </View>
        <TouchableOpacity style={[sty.payBtn, submitting && { opacity: 0.7 }]} onPress={submit} disabled={submitting} activeOpacity={0.9}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={sty.payBtnText}>{prepaid ? 'Lưu địa chỉ nhận hàng' : 'Thanh toán ngay'}</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

function Field({ label, value, onChange, keyboardType, multiline }: { label: string; value: string; onChange: (v: string) => void; keyboardType?: 'phone-pad'; multiline?: boolean }) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={sty.labelSm}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType}
        multiline={multiline}
        placeholderTextColor={ed.outline}
        style={[sty.input, multiline && { minHeight: 70, textAlignVertical: 'top', paddingTop: 12 }]}
      />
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
    paddingBottom: 14,
    backgroundColor: 'rgba(255,248,245,0.97)',
    shadowColor: '#231A11',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 10,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: ed.surfaceLow, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: fonts.serif, fontSize: 22, color: ed.onSurface },

  holdBanner: { backgroundColor: ed.surfaceContainer, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 10 },
  holdText: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onPrimaryFixedVariant, textAlign: 'center' },

  card: { backgroundColor: ed.card, borderRadius: 20, padding: 16, ...edShadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 12, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(219,193,185,0.5)' },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(218,233,181,0.6)', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  verifiedText: { fontFamily: fonts.medium, fontSize: 11.5, color: ed.onTertiaryFixedVariant },
  thumb: { width: 96, height: 96, borderRadius: 12 },
  brand: { fontFamily: fonts.medium, fontSize: 11.5, letterSpacing: 1.5, color: ed.onSurfaceVariant },
  itemTitle: { fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 21, color: ed.onSurface, marginTop: 2 },
  itemPrice: { fontFamily: fonts.serif, fontSize: 22, color: ed.primary, marginTop: 8 },

  labelMd: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface, letterSpacing: 0.3, flexShrink: 1 },
  labelSm: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant },
  linkText: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.primary },
  outlineSm: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99, borderWidth: 1, borderColor: ed.outlineVariant },
  body: { fontFamily: fonts.medium, fontSize: 15, color: ed.onSurface, flexShrink: 1 },
  bodyMuted: { fontFamily: fonts.body, fontSize: 15, color: ed.onSurfaceVariant },
  bodyStrong: { fontFamily: fonts.semi, fontSize: 15, color: ed.onSurface },

  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: ed.outlineVariant, paddingHorizontal: 14, fontFamily: fonts.body, fontSize: 15, color: ed.onSurface, backgroundColor: ed.card },
  doneBtn: { alignSelf: 'flex-start', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99, backgroundColor: ed.surfaceLow },
  doneBtnText: { fontFamily: fonts.semi, fontSize: 13, color: ed.primary },

  optionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: ed.surfaceLow, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  sumRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sumTotal: { borderTopWidth: 1, borderTopColor: 'rgba(219,193,185,0.6)', paddingTop: 12, marginTop: 4 },
  totalPrice: { fontFamily: fonts.serif, fontSize: 22, color: ed.primary },

  trustBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: 'rgba(218,233,181,0.4)', borderRadius: 20, padding: 16 },
  trustText: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19, color: ed.onTertiaryFixedVariant },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: ed.card,
    shadowColor: '#231A11',
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -6 },
    elevation: 12,
  },
  barTotal: { fontFamily: fonts.serif, fontSize: 22, color: ed.primary, lineHeight: 28 },
  payBtn: { flex: 1, minHeight: 50, borderRadius: 99, backgroundColor: ed.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  payBtnText: { fontFamily: fonts.semi, fontSize: 15, color: '#fff', letterSpacing: 0.3 },
});
