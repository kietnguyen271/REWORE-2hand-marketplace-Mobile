/**
 * Chi tiết sản phẩm — thiết kế theo bản Stitch: ảnh lớn có huy hiệu tình trạng, thẻ thông tin + giá + đặc điểm,
 * thẻ shop, chi tiết & quy định giữ hàng, thanh hành động cố định (nhắn shop · giữ hàng 1 giờ · mua ngay).
 * Dữ liệu thật từ API; giữ hàng / mua / giỏ / yêu thích / nhắn tin gọi đúng API như trước.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, BadgeCheck, Heart, MessageCircle, Share2, ShieldCheck, ShoppingCart, Timer } from 'lucide-react-native';
import { cartApi, conversationsApi, holdsApi, productsApi, sellerDisplayName, wishlistApi, type Product } from '@/api/rewore';
import { CONDITION_VI, ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { CATEGORY_OPTIONS } from '@/screens/seller/SellerScreens';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

export function ProductDetailScreen({ id }: { id: string; checkout?: boolean }) {
  const insets = useSafeAreaInsets();
  const { width: SW } = useWindowDimensions();
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [slide, setSlide] = useState(0);
  const [liked, setLiked] = useState(false);
  const now = useNow(1000, Boolean(product?.hold));

  const load = useCallback(
    () =>
      productsApi
        .get(id)
        .then((res) => setProduct(res.data))
        .catch((err) => show(errorText(err, 'Không tải được sản phẩm.'), 'error'))
        .finally(() => setLoading(false)),
    [id, show],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!user) return;
    let off = false;
    wishlistApi.check(id).then((r) => { if (!off) setLiked(r.isInWishlist); }).catch(() => undefined);
    return () => { off = true; };
  }, [user, id]);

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

  if (loading || !product) {
    return (
      <View style={[sty.root, { alignItems: 'center', justifyContent: 'center', gap: 14 }]}>
        {loading ? (
          <ActivityIndicator color={ed.primary} />
        ) : (
          <>
            <Text style={sty.labelMd}>Không tìm thấy sản phẩm</Text>
            <TouchableOpacity style={sty.outlineSm} onPress={() => router.back()}>
              <Text style={sty.outlineSmText}>Quay lại</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  const holdLeft = product.hold ? new Date(product.hold.expiresAt).getTime() - now : 0;
  const heldByMe = Boolean(product.hold?.heldByMe && holdLeft > 0);
  const heldByOther = Boolean(product.hold && !product.hold.heldByMe && holdLeft > 0);
  const isOwn = user?.id === product.sellerId;
  const available = product.status === 'ACTIVE' && product.availabilityStatus === 'available';
  const sold = product.availabilityStatus === 'sold' || product.status === 'SOLD';
  const upcomingDrop = product.availabilityStatus === 'upcoming_drop';
  const shopName = sellerDisplayName(product.seller, 'Shop');
  const shopAvatar = imageUrl(product.seller?.avatar);
  const images = (product.images ?? []).map((img) => imageUrl(img)).filter(Boolean) as string[];
  const imgW = SW - 40;
  const condition = CONDITION_VI[product.condition] ?? product.condition;
  const categoryLabel = CATEGORY_OPTIONS.find((c) => c.value === product.category)?.label ?? product.category;
  const specs = [product.size && `Size ${product.size}`, condition && `Tình trạng: ${condition}`, product.color && `Màu ${product.color}`, categoryLabel].filter(Boolean) as string[];

  const hold = () =>
    run('hold', async () => {
      const res = await holdsApi.create(product.id);
      show(res.message || 'Đã giữ hàng 1 giờ.', 'success');
      void load();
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

  const toggleLike = () =>
    run('wish', async () => {
      const was = liked;
      setLiked(!was);
      try {
        if (was) await wishlistApi.remove(product.id);
        else await wishlistApi.add(product.id);
      } catch (err) {
        setLiked(was);
        throw err;
      }
    });

  const chat = () =>
    run('chat', async () => {
      const res = await conversationsApi.start({ sellerId: product.sellerId, productId: product.id });
      router.push({ pathname: '/chat/[id]', params: { id: res.data.id } });
    });

  const share = () => Share.share({ message: `${product.title} — ${vnd(product.price)} trên REWORE.` }).catch(() => undefined);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / imgW));

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />

      {/* 1. Thanh trên */}
      <View style={[sty.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={sty.roundBtn} onPress={() => router.back()} accessibilityLabel="Quay lại">
          <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity style={sty.roundBtn} onPress={share} accessibilityLabel="Chia sẻ">
            <Share2 size={20} color={ed.onSurface} strokeWidth={2} />
          </TouchableOpacity>
          <TouchableOpacity style={sty.roundBtn} onPress={toggleLike} accessibilityLabel="Yêu thích">
            <Heart size={20} color={liked ? ed.primary : ed.onSurface} fill={liked ? ed.primary : 'transparent'} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, gap: 20, paddingBottom: isOwn ? 40 : 120 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* 2. Ảnh */}
        <View style={[sty.gallery, { width: imgW }]}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll}>
            {(images.length ? images : [null]).map((uri, i) => (
              <View key={uri ?? i} style={{ width: imgW, aspectRatio: 4 / 5 }}>
                {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: ed.surfaceVariant }]} />}
              </View>
            ))}
          </ScrollView>
          {condition ? (
            <View style={sty.condBadge}>
              <BadgeCheck size={15} color={ed.onTertiaryFixedVariant} strokeWidth={2.2} />
              <Text style={sty.condBadgeText}>{condition}{product.seller?.isVerified ? ' · Shop đã xác minh' : ''}</Text>
            </View>
          ) : null}
          {sold || upcomingDrop ? (
            <View style={[sty.stateBadge, { backgroundColor: sold ? 'rgba(35,26,17,0.85)' : ed.primary }]}>
              <Text style={sty.stateBadgeText}>{sold ? 'Đã bán' : 'Sắp mở bán'}</Text>
            </View>
          ) : null}
          {images.length > 1 ? (
            <View style={sty.dotsWrap}>
              {images.map((uri, i) => (
                <View key={uri} style={[sty.dot, i === slide && sty.dotActive]} />
              ))}
            </View>
          ) : null}
        </View>

        {/* 3. Thông tin + giá */}
        <View style={[sty.card, { padding: 20, gap: 14 }]}>
          <View style={{ gap: 6 }}>
            {product.brand ? <Text style={sty.brand}>{product.brand.toUpperCase()}</Text> : null}
            <Text style={sty.title}>{product.title}</Text>
          </View>
          <Text style={sty.price}>{vnd(product.price)}</Text>
          {specs.length ? (
            <View style={sty.chips}>
              {specs.map((s, i) => (
                <View key={s} style={[sty.chip, i === 1 && { backgroundColor: 'rgba(218,233,181,0.6)' }]}>
                  <Text style={[sty.chipText, i === 1 && { color: ed.onTertiaryFixedVariant }]}>{s}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {!isOwn && (available || heldByMe) ? (
            <TouchableOpacity style={sty.cartLink} onPress={addCart} disabled={busy === 'cart'} activeOpacity={0.8}>
              {busy === 'cart' ? <ActivityIndicator size="small" color={ed.primary} /> : <ShoppingCart size={16} color={ed.primary} strokeWidth={2} />}
              <Text style={sty.cartLinkText}>Thêm vào giỏ hàng</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Trạng thái giữ hàng */}
        {heldByMe || heldByOther ? (
          <View style={[sty.holdNotice, heldByOther && { backgroundColor: ed.surfaceVariant }]}>
            <Timer size={18} color={heldByMe ? ed.primary : ed.onSurfaceVariant} strokeWidth={2} />
            <Text style={[sty.holdNoticeText, heldByOther && { color: ed.onSurfaceVariant }]}>
              {heldByMe ? 'Món này đang được giữ riêng cho bạn — thanh toán trước khi hết giờ.' : 'Đang có người giữ món này. Nếu họ không thanh toán kịp, món sẽ mở lại.'}
            </Text>
            <Text style={sty.holdTimer}>{formatCountdown(product.hold!.expiresAt, now)}</Text>
          </View>
        ) : null}

        {/* 4. Shop */}
        <View style={[sty.card, { padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
          {shopAvatar ? (
            <Image source={{ uri: shopAvatar }} style={sty.shopAvatar} />
          ) : (
            <View style={[sty.shopAvatar, { alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: ed.primary }}>{shopName[0]?.toUpperCase()}</Text>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={sty.labelMd} numberOfLines={1}>{shopName}</Text>
              {product.seller?.isVerified ? <BadgeCheck size={16} color="#fff" fill={ed.primary} strokeWidth={2} /> : null}
            </View>
            {typeof product.seller?.reputation === 'number' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <ShieldCheck size={14} color={ed.primary} strokeWidth={2.2} />
                <Text style={sty.labelSm}>
                  Điểm uy tín <Text style={{ fontFamily: fonts.semi, color: ed.onSurface }}>{product.seller.reputation}</Text>
                </Text>
              </View>
            ) : null}
          </View>
          <TouchableOpacity style={sty.outlineSm} onPress={() => router.push({ pathname: '/shops/[sellerId]', params: { sellerId: product.sellerId } })} activeOpacity={0.8}>
            <Text style={sty.outlineSmText}>Xem shop</Text>
          </TouchableOpacity>
        </View>

        {/* 5. Chi tiết & quy định */}
        <View style={[sty.card, { padding: 20, gap: 16 }]}>
          <View style={{ gap: 8 }}>
            <Text style={sty.labelMd}>Chi tiết & Tình trạng</Text>
            <Text style={sty.body}>{product.description?.trim() || 'Shop chưa thêm mô tả cho món này.'}</Text>
          </View>
          {!isOwn ? (
            <View style={sty.protectBox}>
              <ShieldCheck size={20} color={ed.tertiary} strokeWidth={2.2} />
              <Text style={sty.protectText}>
                <Text style={{ fontFamily: fonts.bold }}>Giữ hàng 1 giờ</Text> — món được giữ riêng cho bạn trong 1 giờ để thanh toán. Quá hạn món mở lại và bạn bị trừ 5 điểm uy tín.
              </Text>
            </View>
          ) : (
            <Text style={sty.labelSm}>Đây là sản phẩm của bạn.</Text>
          )}
        </View>
      </ScrollView>

      {/* 6. Thanh hành động */}
      {!isOwn ? (
        <View style={[sty.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
          <TouchableOpacity style={sty.chatBtn} onPress={chat} disabled={busy === 'chat'} accessibilityLabel="Nhắn tin">
            {busy === 'chat' ? <ActivityIndicator color={ed.onSurface} /> : <MessageCircle size={22} color={ed.onSurface} strokeWidth={2} />}
          </TouchableOpacity>
          {heldByMe ? (
            <>
              <View style={[sty.holdBtn, { borderColor: ed.outlineVariant, backgroundColor: 'rgba(255,219,208,0.3)' }]}>
                <Text style={sty.holdBtnText}>Đang giữ ({formatCountdown(product.hold!.expiresAt, now)})</Text>
              </View>
              <TouchableOpacity style={sty.buyBtn} onPress={buyNow} activeOpacity={0.9}>
                <Text style={sty.buyBtnText}>Thanh toán</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity style={[sty.holdBtn, !available && { opacity: 0.45 }]} onPress={hold} disabled={!available || busy === 'hold'} activeOpacity={0.85}>
                {busy === 'hold' ? <ActivityIndicator color={ed.primary} /> : <Text style={sty.holdBtnText}>Giữ hàng 1 giờ</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={[sty.buyBtn, !available && { opacity: 0.45 }]} onPress={buyNow} disabled={!available} activeOpacity={0.9}>
                <Text style={sty.buyBtnText}>{sold ? 'Đã bán' : upcomingDrop ? 'Sắp mở bán' : heldByOther ? 'Đang được giữ' : 'Mua ngay'}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12, backgroundColor: 'rgba(255,248,245,0.92)', zIndex: 10 },
  roundBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: ed.card, alignItems: 'center', justifyContent: 'center', ...edShadow },

  gallery: { borderRadius: 20, overflow: 'hidden', backgroundColor: ed.surfaceLow, ...edShadow },
  condBadge: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(218,233,181,0.95)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  condBadgeText: { fontFamily: fonts.semi, fontSize: 12, color: ed.onTertiaryFixedVariant },
  stateBadge: { position: 'absolute', top: 14, right: 14, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  stateBadgeText: { fontFamily: fonts.semi, fontSize: 12, color: '#fff' },
  dotsWrap: { position: 'absolute', bottom: 14, alignSelf: 'center', flexDirection: 'row', gap: 6, backgroundColor: 'rgba(35,26,17,0.25)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotActive: { width: 20, backgroundColor: '#fff' },

  card: { backgroundColor: ed.card, borderRadius: 20, ...edShadow },
  brand: { fontFamily: fonts.semi, fontSize: 12, letterSpacing: 1.5, color: ed.onSurfaceVariant },
  title: { fontFamily: fonts.serifSemi, fontSize: 24, lineHeight: 32, color: ed.onSurface },
  price: { fontFamily: fonts.serif, fontSize: 32, lineHeight: 40, color: ed.primary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: ed.secondaryContainer, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSecondaryContainer },
  cartLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  cartLinkText: { fontFamily: fonts.semi, fontSize: 13.5, color: ed.primary },

  holdNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,219,208,0.55)', borderRadius: 16, padding: 14 },
  holdNoticeText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: ed.onPrimaryFixedVariant },
  holdTimer: { fontFamily: fonts.bold, fontSize: 15, color: ed.primary, fontVariant: ['tabular-nums'] },

  shopAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: ed.surfaceHigh },
  labelMd: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface, letterSpacing: 0.3 },
  labelSm: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant },
  outlineSm: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, borderWidth: 1, borderColor: ed.outlineVariant },
  outlineSmText: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.onSurface },

  body: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 23, color: ed.onSurfaceVariant },
  protectBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: 'rgba(218,233,181,0.4)', borderRadius: 12, padding: 14 },
  protectText: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19, color: ed.onTertiaryFixedVariant },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: 'rgba(255,255,255,0.97)',
    shadowColor: '#231A11',
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -6 },
    elevation: 12,
  },
  chatBtn: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: ed.outlineVariant, backgroundColor: ed.card, alignItems: 'center', justifyContent: 'center' },
  holdBtn: { flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: ed.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  holdBtnText: { fontFamily: fonts.semi, fontSize: 14, color: ed.primary },
  buyBtn: { flex: 1.3, minHeight: 48, borderRadius: 12, backgroundColor: ed.primaryContainer, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  buyBtnText: { fontFamily: fonts.semi, fontSize: 14.5, color: '#fff', letterSpacing: 0.3 },
});
