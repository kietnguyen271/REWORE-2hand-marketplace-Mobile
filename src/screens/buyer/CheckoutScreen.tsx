import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ordersApi, productsApi, type Product } from '@/api/rewore';
import { AppButton } from '@/components/AppButton';
import { AppScreen } from '@/components/AppScreen';
import { Card, Section } from '@/components/Section';
import { LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { colors } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

/** Đặt đơn: nhập người nhận, tạo đơn rồi sang trang đơn để quét QR chuyển khoản cho shop. */
export function CheckoutScreen({ productId }: { productId: string }) {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    receiverName: user?.name ?? '',
    receiverPhone: (user as { phone?: string } | null)?.phone ?? '',
    shippingAddress: (user as { address?: string } | null)?.address ?? '',
    note: '',
  });

  useEffect(() => {
    productsApi
      .get(productId)
      .then((res) => setProduct(res.data))
      .catch((err) => show(errorText(err, 'Không tải được sản phẩm.'), 'error'))
      .finally(() => setLoading(false));
  }, [productId, show]);

  const submit = async () => {
    if (form.receiverName.trim().length < 2) return show('Nhập tên người nhận.', 'error');
    if (form.receiverPhone.trim().length < 8) return show('Nhập số điện thoại hợp lệ.', 'error');
    if (!form.shippingAddress.trim()) return show('Nhập địa chỉ nhận hàng.', 'error');
    setSubmitting(true);
    try {
      const res = await ordersApi.create({
        productId,
        receiverName: form.receiverName.trim(),
        receiverPhone: form.receiverPhone.trim(),
        shippingAddress: form.shippingAddress.trim(),
        note: form.note.trim() || undefined,
      });
      show('Đã tạo đơn. Hãy chuyển khoản cho người bán.', 'success');
      router.replace({ pathname: '/orders/[id]', params: { id: res.data.id } });
    } catch (err) {
      show(errorText(err, 'Không thể tạo đơn hàng.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppScreen>
        <LoadingState />
      </AppScreen>
    );
  }
  if (!product) {
    return (
      <AppScreen title="Không tìm thấy sản phẩm">
        <AppButton title="Quay lại" onPress={() => router.back()} />
      </AppScreen>
    );
  }

  const cover = imageUrl(product.images?.[0]);
  return (
    <AppScreen title="Thanh toán" subtitle="Chuyển khoản thẳng cho người bán sau khi đặt đơn">
      <Card>
        <View style={styles.item}>
          {cover ? <Image source={{ uri: cover }} style={styles.thumb} /> : <View style={[styles.thumb, styles.noImg]} />}
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.title} numberOfLines={2}>
              {product.title}
            </Text>
            <Text style={styles.muted}>{product.seller?.sellerProfile?.shopName ?? product.seller?.name}</Text>
            <Text style={styles.price}>{vnd(product.price)}</Text>
          </View>
        </View>
        <View style={styles.total}>
          <Text style={styles.muted}>Phí vận chuyển</Text>
          <Text style={styles.muted}>Miễn phí</Text>
        </View>
        <View style={styles.total}>
          <Text style={styles.totalLabel}>Tổng cộng</Text>
          <Text style={styles.totalValue}>{vnd(product.price)}</Text>
        </View>
      </Card>

      <Section title="Người nhận">
        <TextField label="Họ tên" value={form.receiverName} onChangeText={(v) => setForm({ ...form, receiverName: v })} />
        <TextField label="Số điện thoại" keyboardType="phone-pad" value={form.receiverPhone} onChangeText={(v) => setForm({ ...form, receiverPhone: v })} />
        <TextField label="Địa chỉ nhận hàng" value={form.shippingAddress} onChangeText={(v) => setForm({ ...form, shippingAddress: v })} multiline />
        <TextField label="Ghi chú (tuỳ chọn)" value={form.note} onChangeText={(v) => setForm({ ...form, note: v })} />
      </Section>

      <View style={styles.info}>
        <Text style={styles.infoText}>
          Thanh toán trực tiếp: sau khi đặt đơn bạn quét mã QR của shop để chuyển khoản. Người bán xác nhận đã nhận tiền rồi mới gửi hàng.
        </Text>
      </View>
      <AppButton title={`Đặt đơn ${vnd(product.price)}`} onPress={submit} loading={submitting} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: 12 },
  thumb: { width: 84, height: 84, borderRadius: 12, backgroundColor: colors.ivory },
  noImg: { borderWidth: 1, borderColor: colors.line },
  title: { color: colors.ink, fontWeight: '700' },
  price: { color: colors.terracottaDark, fontWeight: '900' },
  muted: { color: colors.muted, fontSize: 13 },
  total: { flexDirection: 'row', justifyContent: 'space-between' },
  totalLabel: { color: colors.ink, fontWeight: '800', fontSize: 16 },
  totalValue: { color: colors.terracottaDark, fontWeight: '900', fontSize: 20 },
  info: { backgroundColor: '#FFF1E8', borderRadius: 14, padding: 12 },
  infoText: { color: colors.ink, fontSize: 13, lineHeight: 19 },
});
