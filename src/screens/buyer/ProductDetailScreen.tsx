import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { cartApi, conversationsApi, holdsApi, productsApi, wishlistApi, type Product } from '@/api/rewore';
import { AppButton } from '@/components/AppButton';
import { AppScreen } from '@/components/AppScreen';
import { Card } from '@/components/Section';
import { LoadingState } from '@/components/StateViews';
import { colors } from '@/components/theme';
import { FadeInUp } from '@/components/motion';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

const CONDITION_VI: Record<string, string> = { NEW: 'Mới', LIKE_NEW: 'Như mới', GOOD: 'Tốt', FAIR: 'Khá', POOR: 'Cũ' };

export function ProductDetailScreen({ id }: { id: string; checkout?: boolean }) {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [slide, setSlide] = useState(0);
  const now = useNow(1000, Boolean(product?.hold));

  const load = useCallback(
    () =>
      productsApi
        .get(id)
        .then((res) => setProduct(res.data))
        .catch((err) => show(errorText(err, 'Không tải được sản phẩm.'), 'error'))
        .finally(() => setLoading(false)),
    [id, show]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const requireLogin = () => {
    if (user) return true;
    router.push('/(auth)/login');
    return false;
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    if (!requireLogin()) return;
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      show(errorText(err), 'error');
    } finally {
      setBusy('');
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

  const holdLeft = product.hold ? new Date(product.hold.expiresAt).getTime() - now : 0;
  const heldByMe = Boolean(product.hold?.heldByMe && holdLeft > 0);
  const heldByOther = Boolean(product.hold && !product.hold.heldByMe && holdLeft > 0);
  const isOwn = user?.id === product.sellerId;
  const available = product.status === 'ACTIVE' && product.availabilityStatus === 'available';
  const shopName = product.seller?.sellerProfile?.shopName ?? product.seller?.name ?? 'Shop';
  const images = (product.images ?? []).map((img) => imageUrl(img)).filter(Boolean) as string[];

  const hold = () =>
    run('hold', async () => {
      const res = await holdsApi.create(product.id);
      show(res.message || 'Đã giữ hàng 1 giờ.', 'success');
      router.push('/orders');
    });

  const buyNow = () => {
    if (!requireLogin()) return;
    router.push({ pathname: '/checkout', params: { productId: product.id } });
  };

  const addCart = () =>
    run('cart', async () => {
      await cartApi.add(product.id);
      show('Đã thêm vào giỏ hàng.', 'success');
    });

  const addWishlist = () =>
    run('wish', async () => {
      await wishlistApi.add(product.id);
      show('Đã lưu vào yêu thích.', 'success');
    });

  const chat = () =>
    run('chat', async () => {
      const res = await conversationsApi.start({ sellerId: product.sellerId, productId: product.id });
      router.push({ pathname: '/chat/[id]', params: { id: res.data.id } });
    });

  return (
    <AppScreen title={product.title} subtitle={shopName}>
      <ScrollView
        horizontal
        pagingEnabled
        snapToInterval={292}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.gallery}
        onScroll={(e) => setSlide(Math.round(e.nativeEvent.contentOffset.x / 292))}
        scrollEventThrottle={32}
      >
        {images.length ? (
          images.map((uri) => <Image key={uri} source={{ uri }} resizeMode="cover" style={styles.image} />)
        ) : (
          <View style={[styles.image, styles.noImage]}>
            <Text style={styles.muted}>Không có ảnh</Text>
          </View>
        )}
      </ScrollView>
      {images.length > 1 ? (
        <View style={styles.dots}>
          {images.map((uri, i) => (
            <View key={uri} style={[styles.dot, i === slide && styles.dotActive]} />
          ))}
        </View>
      ) : null}

      <FadeInUp index={1}>
      <Card>
        <Text style={styles.price}>{vnd(product.price)}</Text>
        <Text style={styles.meta}>
          {[product.category, product.brand, product.size && `Size ${product.size}`, product.color, CONDITION_VI[product.condition] ?? product.condition]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {product.description ? <Text style={styles.desc}>{product.description}</Text> : null}
      </Card>
      </FadeInUp>

      {heldByMe ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>Món này đang được giữ riêng cho bạn</Text>
          <Text style={styles.timer}>{formatCountdown(product.hold!.expiresAt, now)}</Text>
        </View>
      ) : heldByOther ? (
        <View style={[styles.notice, styles.noticeMuted]}>
          <Text style={styles.noticeTextMuted}>Đang có người giữ món này. Nếu họ không thanh toán kịp, món sẽ mở lại.</Text>
          <Text style={styles.timer}>{formatCountdown(product.hold!.expiresAt, now)}</Text>
        </View>
      ) : null}

      {isOwn ? (
        <Text style={styles.muted}>Đây là sản phẩm của bạn.</Text>
      ) : (
        <View style={styles.actions}>
          {heldByMe ? (
            <AppButton title="Thanh toán ngay" onPress={buyNow} />
          ) : (
            <>
              <AppButton title="Mua ngay" onPress={buyNow} disabled={!available} />
              <AppButton title="Giữ hàng 1 giờ" variant="secondary" onPress={hold} loading={busy === 'hold'} disabled={!available} />
            </>
          )}
          <View style={styles.row}>
            <AppButton title="Thêm giỏ" variant="secondary" onPress={addCart} loading={busy === 'cart'} style={styles.flex} disabled={!available && !heldByMe} />
            <AppButton title="Yêu thích" variant="secondary" onPress={addWishlist} loading={busy === 'wish'} style={styles.flex} />
          </View>
          <View style={styles.row}>
            <AppButton title="Nhắn shop" variant="secondary" onPress={chat} loading={busy === 'chat'} style={styles.flex} />
            <AppButton title="Xem shop" variant="secondary" onPress={() => router.push(`/shops/${product.sellerId}`)} style={styles.flex} />
          </View>
          <Text style={styles.muted}>Giữ hàng 1 giờ: phải thanh toán trong thời gian giữ, quá hạn món mở lại và bạn bị trừ 5 điểm uy tín.</Text>
        </View>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  gallery: { gap: 12 },
  image: { width: 280, height: 360, borderRadius: 24, backgroundColor: colors.card },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.line },
  dotActive: { width: 18, backgroundColor: colors.terracotta },
  noImage: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  price: { color: colors.terracottaDark, fontWeight: '900', fontSize: 26 },
  meta: { color: colors.muted },
  desc: { color: colors.ink, lineHeight: 21 },
  notice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: '#FFF2DE', borderRadius: 14, padding: 12 },
  noticeMuted: { backgroundColor: '#F2E8DF' },
  noticeText: { color: '#8B4C09', fontWeight: '700', flex: 1 },
  noticeTextMuted: { color: colors.muted, flex: 1, fontSize: 13 },
  timer: { fontFamily: 'monospace', fontWeight: '900', color: colors.terracottaDark },
  actions: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
