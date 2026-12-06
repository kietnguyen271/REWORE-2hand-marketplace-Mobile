/**
 * Trang shop — theo bản Stitch: ảnh bìa + thẻ nhận diện, chỉ số tin cậy, Nhắn tin / Chia sẻ, huy hiệu,
 * tab Sản phẩm / Lịch Drop / Đánh giá, lọc danh mục + sắp xếp, lưới 2 cột có yêu thích.
 * Toàn dữ liệu thật: sản phẩm của shop, đánh giá từ đơn hoàn tất, số món đã bán, điểm uy tín.
 */
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Image, RefreshControl, ScrollView, Share, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDownUp, ArrowLeft, BadgeCheck, CalendarClock, Crown, Heart, MessageCircle, Search, Share2, ShieldCheck, Star, X } from 'lucide-react-native';
import { conversationsApi, productsApi, usersApi, wishlistApi, type Product, type ShopReviews, type User } from '@/api/rewore';
import { GateModal } from '@/components/GateModal';
import { ShopReviewsList } from '@/components/ShopReviewsList';
import { CONDITION_VI, ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { CATEGORY_OPTIONS } from '@/screens/seller/SellerScreens';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

type Seller = User & { shopName?: string | null; isPremium?: boolean };
type Tab = 'products' | 'drops' | 'reviews';

const SORTS = [
  { key: 'newest', label: 'Mới nhất' },
  { key: 'price_asc', label: 'Giá thấp → cao' },
  { key: 'price_desc', label: 'Giá cao → thấp' },
] as const;

const categoryLabel = (value?: string | null) => CATEGORY_OPTIONS.find((c) => c.value === value)?.label ?? value ?? '';

export function PublicShopScreen({ sellerId }: { sellerId: string }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [seller, setSeller] = useState<Seller | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [drops, setDrops] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<ShopReviews | null>(null);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('products');
  const [category, setCategory] = useState('');
  const [sortIdx, setSortIdx] = useState(0);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [gate, setGate] = useState<{ visible: boolean; feature?: string }>({ visible: false });

  const load = useCallback(async () => {
    const [sellerRes, productsRes, dropsRes, reviewsRes, wishRes] = await Promise.allSettled([
      usersApi.get(sellerId),
      productsApi.list({ sellerId, availabilityStatus: 'available', limit: 50, sortBy: 'newest' }),
      productsApi.list({ sellerId, availabilityStatus: 'upcoming_drop', limit: 20 }),
      usersApi.reviews(sellerId, 1),
      user ? wishlistApi.list({ limit: 100 }) : Promise.resolve(null),
    ]);
    if (sellerRes.status === 'fulfilled') setSeller(sellerRes.value.data as Seller);
    else show(errorText(sellerRes.reason, 'Không tải được shop.'), 'error');
    if (productsRes.status === 'fulfilled') setProducts(productsRes.value.data.filter((p) => p.status === 'ACTIVE'));
    if (dropsRes.status === 'fulfilled') setDrops(dropsRes.value.data);
    if (reviewsRes.status === 'fulfilled') setReviews(reviewsRes.value.data);
    if (wishRes.status === 'fulfilled' && wishRes.value) setWishlistIds(new Set(wishRes.value.data.map((i) => i.productId)));
    setLoading(false);
    setRefreshing(false);
  }, [sellerId, user, show]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const shopName = seller?.shopName || seller?.name || 'REWORE Shop';
  const isOwnShop = user?.id === sellerId;

  const openGate = (feature: string) => {
    if (user) return false;
    setGate({ visible: true, feature });
    return true;
  };

  const chat = async () => {
    if (openGate('Nhắn tin')) return;
    try {
      const res = await conversationsApi.start({ sellerId });
      router.push({ pathname: '/chat/[id]', params: { id: res.data.id } });
    } catch (err) {
      show(errorText(err, 'Không thể mở cuộc trò chuyện.'), 'error');
    }
  };

  const share = () => {
    void Share.share({ message: `${shopName} trên REWORE — đồ secondhand tuyển chọn, xem ngay trong app REWORE.` });
  };

  const toggleWishlist = async (id: string) => {
    if (openGate('Yêu thích')) return;
    const liked = wishlistIds.has(id);
    const flip = (on: boolean) =>
      setWishlistIds((prev) => {
        const next = new Set(prev);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      });
    flip(!liked);
    try {
      if (liked) await wishlistApi.remove(id);
      else await wishlistApi.add(id);
    } catch {
      flip(liked);
    }
  };

  // Danh mục thật của shop (chỉ hiện những danh mục có hàng).
  const categories = useMemo(() => {
    const seen = new Set(products.map((p) => p.category).filter(Boolean));
    return CATEGORY_OPTIONS.filter((c) => seen.has(c.value));
  }, [products]);

  const sort = SORTS[sortIdx];
  const visibleProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => (!category || p.category === category) && (!q || [p.title, p.brand].some((v) => v?.toLowerCase().includes(q))));
    if (sort.key === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (sort.key === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [products, category, query, sort.key]);

  const banner = imageUrl(products[0]?.images?.[0] ?? drops[0]?.images?.[0]);
  const gridW = (Math.min(width, 520) - 40 - 14) / 2;
  const joined = seller?.createdAt ? new Date(seller.createdAt) : null;

  if (loading && !seller) {
    return (
      <View style={[sty.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={ed.primary} />
      </View>
    );
  }

  const renderCard = (p: Product, drop = false) => {
    const liked = wishlistIds.has(p.id);
    const meta = [p.size && `Size ${p.size}`, CONDITION_VI[p.condition]].filter(Boolean).join(' · ');
    return (
      <TouchableOpacity key={p.id} style={[sty.card, { width: gridW }]} activeOpacity={0.9} onPress={() => router.push({ pathname: '/products/[id]', params: { id: p.id } })}>
        <View style={{ width: '100%', aspectRatio: 3 / 4, backgroundColor: ed.surfaceContainer }}>
          {imageUrl(p.images?.[0]) ? <Image source={{ uri: imageUrl(p.images?.[0]) }} style={StyleSheet.absoluteFill} /> : null}
          <TouchableOpacity style={sty.heartBtn} onPress={() => toggleWishlist(p.id)} hitSlop={8} accessibilityLabel="Yêu thích">
            <Heart size={17} color={liked ? ed.primary : ed.onSurfaceVariant} fill={liked ? ed.primary : 'transparent'} strokeWidth={2} />
          </TouchableOpacity>
          {drop ? (
            <View style={sty.dropTag}>
              <CalendarClock size={12} color="#fff" strokeWidth={2.2} />
              <Text style={sty.dropTagText}>Sắp mở bán</Text>
            </View>
          ) : null}
        </View>
        <View style={{ padding: 12, flex: 1, justifyContent: 'space-between', gap: 6 }}>
          <View>
            {p.brand ? <Text style={sty.cardBrand} numberOfLines={1}>{p.brand}</Text> : null}
            <Text style={sty.cardTitle} numberOfLines={2}>{p.title}</Text>
            {meta ? <Text style={sty.cardMeta} numberOfLines={1}>{meta}</Text> : null}
          </View>
          <Text style={sty.cardPrice}>{vnd(p.price)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />

      {/* 1. Thanh trên */}
      <View style={[sty.header, { paddingTop: insets.top + 6 }]}>
        <View style={sty.headerRow}>
          <TouchableOpacity style={sty.iconBtn} onPress={() => router.back()} accessibilityLabel="Quay lại">
            <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
          </TouchableOpacity>
          <Text style={sty.headerTitle} numberOfLines={1}>{shopName}</Text>
          <View style={{ flexDirection: 'row' }}>
            <TouchableOpacity style={sty.iconBtn} onPress={share} accessibilityLabel="Chia sẻ">
              <Share2 size={20} color={ed.onSurface} strokeWidth={2} />
            </TouchableOpacity>
            <TouchableOpacity
              style={sty.iconBtn}
              onPress={() => {
                setSearching((v) => !v);
                setQuery('');
                setTab('products');
              }}
              accessibilityLabel="Tìm kiếm trong cửa hàng"
            >
              {searching ? <X size={21} color={ed.onSurface} strokeWidth={2} /> : <Search size={21} color={ed.onSurface} strokeWidth={2} />}
            </TouchableOpacity>
          </View>
        </View>
        {searching ? (
          <View style={sty.searchBox}>
            <Search size={17} color={ed.outline} strokeWidth={2} />
            <TextInput value={query} onChangeText={setQuery} autoFocus placeholder={`Tìm trong ${shopName}`} placeholderTextColor={ed.outline} style={sty.searchInput} returnKeyType="search" />
          </View>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={ed.primary}
          />
        }
      >
        {/* 2. Ảnh bìa + thẻ nhận diện */}
        <View style={sty.banner}>
          {banner ? <Image source={{ uri: banner }} style={StyleSheet.absoluteFill} blurRadius={2} /> : null}
          <LinearGradient colors={banner ? ['rgba(35,26,17,0.05)', 'rgba(35,26,17,0.35)'] : [ed.primaryFixed, ed.surfaceContainer]} style={StyleSheet.absoluteFill} />
        </View>
        <View style={{ paddingHorizontal: 20, marginTop: -40 }}>
          <View style={sty.identity}>
            <View style={sty.identityTop}>
              <View style={sty.avatarRing}>
                {seller?.avatar ? (
                  <Image source={{ uri: imageUrl(seller.avatar) }} style={sty.avatar} />
                ) : (
                  <View style={[sty.avatar, { alignItems: 'center', justifyContent: 'center', backgroundColor: ed.secondaryContainer }]}>
                    <Text style={sty.avatarInitial}>{shopName.charAt(0).toUpperCase()}</Text>
                  </View>
                )}
              </View>
              {seller?.isVerified ? (
                <View style={sty.verified}>
                  <BadgeCheck size={14} color={ed.onTertiaryFixedVariant} strokeWidth={2.2} />
                  <Text style={sty.verifiedText}>Đã xác thực</Text>
                </View>
              ) : null}
            </View>
            <Text style={sty.shopName}>{shopName}</Text>
            <Text style={sty.bio}>{seller?.bio?.trim() || 'Shop đồ secondhand tuyển chọn trên REWORE.'}</Text>

            <View style={sty.stats}>
              <View style={sty.statItem}>
                <Star size={14} color={ed.primary} fill={ed.primary} strokeWidth={1.6} />
                <Text style={sty.statStrong}>{reviews?.count ? `${reviews.average.toFixed(1)} (${reviews.count} đánh giá)` : 'Chưa có đánh giá'}</Text>
              </View>
              <Text style={sty.dot}>·</Text>
              <Text style={sty.statText}>{seller?.totalSales ?? 0} đã bán</Text>
              <Text style={sty.dot}>·</Text>
              <Text style={sty.statText}>Uy tín {seller?.reputation ?? 0}</Text>
            </View>

            {!isOwnShop ? (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <TouchableOpacity style={[sty.actionBtn, sty.actionPrimary]} onPress={chat} activeOpacity={0.9}>
                  <MessageCircle size={17} color="#fff" strokeWidth={2} />
                  <Text style={[sty.actionText, { color: '#fff' }]}>Nhắn tin</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[sty.actionBtn, sty.actionOutline]} onPress={share} activeOpacity={0.85}>
                  <Share2 size={16} color={ed.onSurface} strokeWidth={2} />
                  <Text style={sty.actionText}>Chia sẻ shop</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={sty.ownNote}>
                <Text style={sty.ownNoteText}>Đây là trang shop của bạn, người mua sẽ thấy như thế này.</Text>
              </View>
            )}
          </View>
        </View>

        {/* 3. Huy hiệu */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingTop: 16 }}>
          {seller?.isPremium ? (
            <View style={sty.badge}>
              <Crown size={15} color={ed.primary} strokeWidth={2} />
              <Text style={sty.badgeText}>Shop Premium</Text>
            </View>
          ) : null}
          <View style={sty.badge}>
            <ShieldCheck size={15} color={ed.tertiary} strokeWidth={2} />
            <Text style={sty.badgeText}>Thanh toán VietQR trực tiếp cho shop</Text>
          </View>
          {joined ? (
            <View style={sty.badge}>
              <CalendarClock size={15} color={ed.primary} strokeWidth={2} />
              <Text style={sty.badgeText}>Tham gia {String(joined.getMonth() + 1).padStart(2, '0')}/{joined.getFullYear()}</Text>
            </View>
          ) : null}
        </ScrollView>

        {/* 4. Tab */}
        <View style={sty.tabs}>
          {(
            [
              ['products', `Sản phẩm (${products.length})`],
              ['drops', `Lịch Drop (${drops.length})`],
              ['reviews', `Đánh giá (${reviews?.count ?? 0})`],
            ] as [Tab, string][]
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <TouchableOpacity key={key} style={[sty.tab, active && sty.tabActive]} onPress={() => setTab(key)}>
                <Text style={[sty.tabText, active && sty.tabTextActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {tab === 'products' ? (
          <>
            {/* 5. Lọc + sắp xếp */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, paddingRight: 20, marginTop: 14 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} style={{ flex: 1 }}>
                {[{ value: '', label: 'Tất cả' }, ...categories].map((c) => {
                  const active = category === c.value;
                  return (
                    <TouchableOpacity key={c.value || 'all'} style={[sty.chip, active && sty.chipActive]} onPress={() => setCategory(c.value)}>
                      <Text style={[sty.chipText, active && sty.chipTextActive]}>{c.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TouchableOpacity style={sty.sortBtn} onPress={() => setSortIdx((i) => (i + 1) % SORTS.length)} accessibilityLabel="Sắp xếp">
                <ArrowDownUp size={17} color={ed.onSurface} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <Text style={sty.sortLabel}>
              {sort.label}
              {category ? ` · ${categoryLabel(category)}` : ''}
              {query ? ` · "${query}"` : ''}
            </Text>

            {/* 6. Lưới */}
            {visibleProducts.length === 0 ? (
              <Empty text={products.length === 0 ? 'Shop chưa có sản phẩm đang bán.' : 'Không có sản phẩm phù hợp.'} />
            ) : (
              <View style={sty.grid}>{visibleProducts.map((p) => renderCard(p))}</View>
            )}
          </>
        ) : null}

        {tab === 'drops' ? (drops.length === 0 ? <Empty text="Shop chưa có món nào sắp mở bán." /> : <View style={[sty.grid, { marginTop: 16 }]}>{drops.map((p) => renderCard(p, true))}</View>) : null}

        {tab === 'reviews' ? (
          <View style={{ paddingHorizontal: 20, marginTop: 16 }}>
            <ShopReviewsList sellerId={sellerId} />
          </View>
        ) : null}
      </ScrollView>

      <GateModal visible={gate.visible} featureName={gate.feature} onClose={() => setGate({ visible: false })} />
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 40 }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 13.5, color: ed.onSurfaceVariant, textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: {
    paddingHorizontal: 10,
    paddingBottom: 8,
    backgroundColor: 'rgba(255,248,245,0.97)',
    shadowColor: '#231A11',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 10,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontFamily: fonts.serif, fontSize: 21, color: ed.onSurface, textAlign: 'center', marginLeft: 40 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 10, marginTop: 6, backgroundColor: ed.card, borderRadius: 99, paddingHorizontal: 14, borderWidth: 1, borderColor: ed.outlineVariant },
  searchInput: { flex: 1, minHeight: 42, fontFamily: fonts.body, fontSize: 14.5, color: ed.onSurface },

  banner: { height: 128, backgroundColor: ed.surfaceContainer, overflow: 'hidden' },
  identity: { backgroundColor: ed.card, borderRadius: 20, padding: 20, ...edShadow },
  identityTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -56, marginBottom: 12 },
  avatarRing: { width: 84, height: 84, borderRadius: 42, borderWidth: 4, borderColor: ed.card, backgroundColor: ed.card, overflow: 'hidden', ...edShadow },
  avatar: { width: '100%', height: '100%' },
  avatarInitial: { fontFamily: fonts.serif, fontSize: 30, color: ed.onSecondaryContainer },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: ed.tertiaryFixed, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  verifiedText: { fontFamily: fonts.semi, fontSize: 12, color: ed.onTertiaryFixedVariant },
  shopName: { fontFamily: fonts.serif, fontSize: 24, color: ed.onSurface },
  bio: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: ed.onSurfaceVariant, marginTop: 4, marginBottom: 14 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 18 },
  statItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statStrong: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.onSurface },
  statText: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant },
  dot: { color: ed.outlineVariant, fontSize: 12.5 },
  actionBtn: { flex: 1, minHeight: 44, borderRadius: 99, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionPrimary: { backgroundColor: ed.primary },
  actionOutline: { borderWidth: 1, borderColor: ed.onSurface },
  actionText: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface, letterSpacing: 0.3 },
  ownNote: { backgroundColor: ed.surfaceLow, borderRadius: 12, padding: 12 },
  ownNoteText: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant, textAlign: 'center' },

  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: ed.secondaryContainer, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  badgeText: { fontFamily: fonts.medium, fontSize: 12, color: '#4D463B' },

  tabs: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, marginHorizontal: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(219,193,185,0.4)' },
  tab: { paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabActive: { borderBottomColor: ed.primary },
  tabText: { fontFamily: fonts.semi, fontSize: 13.5, color: ed.onSurfaceVariant, letterSpacing: 0.3 },
  tabTextActive: { color: ed.primary },

  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99, backgroundColor: ed.surfaceLow },
  chipActive: { backgroundColor: ed.onSurface },
  chipText: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant },
  chipTextActive: { color: ed.surface },
  sortBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: ed.surfaceLow, alignItems: 'center', justifyContent: 'center' },
  sortLabel: { fontFamily: fonts.medium, fontSize: 11.5, color: ed.outline, paddingHorizontal: 20, marginTop: 8 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 20, marginTop: 12 },
  card: { backgroundColor: ed.card, borderRadius: 20, overflow: 'hidden', ...edShadow },
  heartBtn: { position: 'absolute', top: 10, right: 10, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,248,245,0.88)', alignItems: 'center', justifyContent: 'center' },
  dropTag: { position: 'absolute', left: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(151,66,38,0.9)', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  dropTagText: { fontFamily: fonts.semi, fontSize: 11, color: '#fff' },
  cardBrand: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant, marginBottom: 2 },
  cardTitle: { fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 20, color: ed.onSurface },
  cardMeta: { fontFamily: fonts.medium, fontSize: 11.5, color: ed.outline, marginTop: 4 },
  cardPrice: { fontFamily: fonts.serifSemi, fontSize: 18, color: ed.primary },
});
