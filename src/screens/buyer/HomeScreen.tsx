/**
 * REWORE Mobile – HomeScreen
 * Thiết kế theo bản Stitch "editorial": header, lời chào + tìm kiếm + danh mục, banner nổi bật,
 * tin từ các shop, đấu giá đang diễn ra, sắp mở bán, mới lên kệ. Mọi mục đều lấy dữ liệu thật từ API.
 * Khách (chưa đăng nhập) xem được nội dung; thao tác cần tài khoản thì mở GateModal.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarClock, ChevronRight, Gavel, Heart, Search, ShoppingBag, Sparkles, Store } from 'lucide-react-native';
import { auctionsApi, productsApi, sellerDisplayName, wishlistApi, type Auction, type Product } from '@/api/rewore';
import { storiesApi, type StoryGroup } from '@/api/stories';
import { StoryViewer } from '@/components/StoryViewer';
import { GateModal } from '@/components/GateModal';
import { fonts } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { CATEGORY_OPTIONS } from '@/screens/seller/SellerScreens';
import { useAuthStore } from '@/stores/authStore';
import { formatVnd } from '@/utils/format';
import { imageUrl } from '@/utils/rewore';

// Bảng màu theo bản thiết kế (Material tokens của Stitch).
const C = {
  surface: '#FFF8F5',
  surfaceLow: '#FFF1E8',
  surfaceContainer: '#FEEADC',
  surfaceVariant: '#F2DFD1',
  card: '#FFFFFF',
  onSurface: '#231A11',
  onSurfaceVariant: '#55433D',
  outline: '#88726C',
  outlineVariant: '#DBC1B9',
  primary: '#974226',
  primaryContainer: '#B65A3C',
  primaryFixed: '#FFDBD0',
  primaryFixedDim: '#FFB59E',
  onPrimaryFixed: '#3A0B00',
  secondaryContainer: '#EDE1D2',
  onSecondaryContainer: '#6B6357',
  tertiaryFixed: '#DAE9B5',
  onTertiaryFixedVariant: '#3F4B25',
  error: '#BA1A1A',
};

const BRAND_HERO = 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=1000&h=600&fit=crop';
const CONDITION_VI: Record<string, string> = { NEW: 'Mới', LIKE_NEW: 'Như mới', GOOD: 'Tốt', FAIR: 'Khá', POOR: 'Cũ' };

type UpcomingItem =
  | { kind: 'auction'; id: string; title: string; image?: string; price: number; startTime: string }
  | { kind: 'drop'; id: string; title: string; image?: string; price: number; shop: string };

type HeroSlide = {
  key: string;
  image?: string;
  tag: string;
  title: string;
  subtitle: string;
  cta: string;
  onPress: () => void;
};

// "20:00 · Hôm nay" / "09:30 · Ngày mai" / "09:30 · 12/12"
function openLabel(iso: string) {
  const d = new Date(iso);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const day = same(d, today) ? 'Hôm nay' : same(d, tomorrow) ? 'Ngày mai' : `${d.getDate()}/${d.getMonth() + 1}`;
  return `${time} · ${day}`;
}

// ─── Small pieces ────────────────────────────────────────────────────────────

function LiveDot() {
  const pulse = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const anim = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1200, useNativeDriver: true }));
    anim.start();
    return () => anim.stop();
  }, [pulse]);
  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: 10,
          height: 10,
          borderRadius: 5,
          backgroundColor: C.error,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) }],
        }}
      />
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.error }} />
    </View>
  );
}

function SectionHeader({ title, live, action, onAction, right }: { title: string; live?: boolean; action?: string; onAction?: () => void; right?: string }) {
  return (
    <View style={sty.sectionHeader}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        {live ? <LiveDot /> : null}
        <Text style={sty.sectionTitle} numberOfLines={1}>{title}</Text>
      </View>
      {action ? (
        <TouchableOpacity onPress={onAction} hitSlop={8} activeOpacity={0.7}>
          <Text style={sty.sectionAction}>{action} ›</Text>
        </TouchableOpacity>
      ) : right ? (
        <Text style={sty.sectionMeta}>{right}</Text>
      ) : null}
    </View>
  );
}

function EmptyCard({ icon: Icon, text, action, onAction }: { icon: typeof Gavel; text: string; action?: string; onAction?: () => void }) {
  return (
    <View style={sty.emptyCard}>
      <View style={sty.emptyIcon}>
        <Icon size={20} color={C.primary} strokeWidth={1.8} />
      </View>
      <Text style={sty.emptyText}>{text}</Text>
      {action ? (
        <TouchableOpacity style={sty.emptyBtn} onPress={onAction} activeOpacity={0.8}>
          <Text style={sty.emptyBtnText}>{action}</Text>

        </TouchableOpacity>
      ) : null}
    </View>
  );
}

// Thẻ chờ tải: nhịp sáng-tối ấm như bản thiết kế.
function SkeletonGrid({ width }: { width: number }) {
  const pulse = useState(() => new Animated.Value(1))[0];
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.55, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);
  const lines = [['80%', '50%', '40%'], ['75%', '66%', '33%'], ['83%', '50%', '40%'], ['80%', '60%', '33%']] as const;
  return (
    <View style={sty.grid}>
      {lines.map((l, i) => (
        <Animated.View key={i} style={[sty.skelCard, { width, opacity: pulse }]}>
          <View style={sty.skelImg} />
          <View style={{ gap: 6, paddingHorizontal: 4, paddingBottom: 4 }}>
            <View style={[sty.skel, { width: l[0], backgroundColor: '#F8E5D6' }]} />
            <View style={[sty.skel, { width: l[1] }]} />
            <View style={[sty.skel, { width: l[2], height: 16, marginTop: 4, backgroundColor: C.surfaceVariant }]} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

function Img({ uri, style }: { uri?: string | null; style: object }) {
  return uri ? <Image source={{ uri }} style={style} resizeMode="cover" /> : <View style={[style, { backgroundColor: C.surfaceVariant }]} />;
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width: SW } = useWindowDimensions();
  const user = useAuthStore((s) => s.user);
  const isGuest = !user;

  const [products, setProducts] = useState<Product[]>([]);
  const [productTotal, setProductTotal] = useState(0);
  const [productsLoading, setProductsLoading] = useState(true);
  const [category, setCategory] = useState('');
  const [liveAuctions, setLiveAuctions] = useState<Auction[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingItem[]>([]);
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [openStory, setOpenStory] = useState<StoryGroup | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [gate, setGate] = useState<{ visible: boolean; feature?: string }>({ visible: false });
  const now = useNow(1000, liveAuctions.length > 0);

  const openGate = useCallback(
    (feature?: string) => {
      if (!isGuest) return false;
      setGate({ visible: true, feature });
      return true;
    },
    [isGuest],
  );

  const loadProducts = useCallback(async (cat: string) => {
    setProductsLoading(true);
    try {
      const res = await productsApi.list({ status: 'ACTIVE', availabilityStatus: 'available', limit: 12, sortBy: 'newest', category: cat || undefined });
      setProducts(res.data);
      setProductTotal(res.meta?.total ?? res.data.length);
    } catch {
      setProducts([]);
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const loadRest = useCallback(async () => {
    const [live, upAuctions, drops, stories, wishlist] = await Promise.allSettled([
      auctionsApi.list({ status: 'LIVE', limit: 8 }),
      auctionsApi.list({ status: 'UPCOMING', limit: 8 }),
      productsApi.list({ availabilityStatus: 'upcoming_drop', limit: 8 }),
      storiesApi.feed(),
      user ? wishlistApi.list({ limit: 100 }) : Promise.resolve(null),
    ]);
    if (live.status === 'fulfilled') setLiveAuctions(live.value.data);
    const items: UpcomingItem[] = [];
    if (upAuctions.status === 'fulfilled') {
      for (const a of [...upAuctions.value.data].sort((x, y) => +new Date(x.startTime) - +new Date(y.startTime))) {
        items.push({ kind: 'auction', id: a.id, title: a.product?.title ?? 'Phiên đấu giá', image: imageUrl(a.product?.images?.[0]) ?? undefined, price: a.startPrice, startTime: a.startTime });
      }
    }
    if (drops.status === 'fulfilled') {
      for (const p of drops.value.data) {
        items.push({ kind: 'drop', id: p.id, title: p.title, image: imageUrl(p.images?.[0]) ?? undefined, price: p.price, shop: sellerDisplayName(p.seller, 'REWORE') });
      }
    }
    setUpcoming(items);
    if (stories.status === 'fulfilled') setStoryGroups(stories.value.data);
    if (wishlist.status === 'fulfilled' && wishlist.value) setWishlistIds(new Set(wishlist.value.data.map((i) => i.productId)));
  }, [user]);

  useEffect(() => {
    const t = setTimeout(() => void loadRest(), 0);
    return () => clearTimeout(t);
  }, [loadRest]);

  useEffect(() => {
    const t = setTimeout(() => void loadProducts(category), 0);
    return () => clearTimeout(t);
  }, [loadProducts, category]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadRest(), loadProducts(category)]);
    setRefreshing(false);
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

  const goAuction = useCallback(
    (id: string) => {
      if (!openGate('Đấu giá')) router.push({ pathname: '/auctions/[id]', params: { id } });
    },
    [openGate],
  );
  const goProduct = (id: string) => router.push({ pathname: '/products/[id]', params: { id } });
  const submitSearch = () => router.push({ pathname: '/explore', params: search.trim() ? { q: search.trim() } : {} });

  // ── Banner nổi bật: dựng từ dữ liệu thật (phiên đang LIVE, món sắp mở, món mới nhất) ──
  const heroSlides = useMemo<HeroSlide[]>(() => {
    const slides: HeroSlide[] = [];
    const topLive = [...liveAuctions].sort((a, b) => (b._count?.bids ?? 0) - (a._count?.bids ?? 0))[0];
    if (topLive) {
      slides.push({
        key: `live-${topLive.id}`,
        image: imageUrl(topLive.product?.images?.[0]) ?? undefined,
        tag: 'Đang đấu giá',
        title: topLive.product?.title ?? 'Phiên đấu giá',
        subtitle: `Giá hiện tại ${formatVnd(topLive.currentBid || topLive.startPrice)} · ${topLive._count?.bids ?? 0} lượt ra giá`,
        cta: 'Ra giá ngay',
        onPress: () => goAuction(topLive.id),
      });
    }
    const next = upcoming[0];
    if (next) {
      slides.push({
        key: `up-${next.id}`,
        image: next.image,
        tag: 'Sắp mở bán',
        title: next.title,
        subtitle: next.kind === 'auction' ? `Mở đấu giá ${openLabel(next.startTime)} · từ ${formatVnd(next.price)}` : `${next.shop} · ${formatVnd(next.price)}`,
        cta: 'Xem chi tiết',
        onPress: () => (next.kind === 'auction' ? goAuction(next.id) : router.push({ pathname: '/products/[id]', params: { id: next.id } })),
      });
    }
    const newest = products[0];
    if (newest && !category) {
      slides.push({
        key: `new-${newest.id}`,
        image: imageUrl(newest.images?.[0]) ?? undefined,
        tag: 'Mới lên kệ',
        title: newest.title,
        subtitle: `${sellerDisplayName(newest.seller, 'REWORE')} · ${formatVnd(newest.price)}`,
        cta: 'Xem ngay',
        onPress: () => router.push({ pathname: '/products/[id]', params: { id: newest.id } }),
      });
    }
    if (slides.length === 0) {
      slides.push({
        key: 'brand',
        image: BRAND_HERO,
        tag: 'REWORE',
        title: 'Thời trang secondhand tuyển chọn',
        subtitle: 'Săn đồ vintage, giữ hàng công bằng và đấu giá trực tiếp',
        cta: 'Khám phá',
        onPress: () => router.push('/explore'),
      });
    }
    return slides;
  }, [liveAuctions, upcoming, products, category, goAuction]);

  const heroW = SW - 40;
  const heroRef = useRef<ScrollView>(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const heroIdx = Math.min(heroIndex, heroSlides.length - 1);
  useEffect(() => {
    if (heroSlides.length < 2) return;
    const t = setInterval(() => {
      setHeroIndex((i) => {
        const nextIdx = (i + 1) % heroSlides.length;
        heroRef.current?.scrollTo({ x: nextIdx * heroW, animated: true });
        return nextIdx;
      });
    }, 5000);
    return () => clearInterval(t);
  }, [heroSlides.length, heroW]);
  const onHeroScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setHeroIndex(Math.round(e.nativeEvent.contentOffset.x / heroW));

  const firstName = (user?.name ?? user?.fullName ?? '').trim().split(' ').pop();
  const avatar = imageUrl(user?.avatar);
  const gridW = (SW - 40 - 14) / 2;

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />

      {/* 1. Header cố định */}
      <View style={[sty.header, { paddingTop: insets.top + 10 }]}>
        <View>
          <Text style={sty.logo}>REWORE<Text style={{ color: C.primary }}>.</Text></Text>
          <Text style={sty.tagline}>CURATED SECONDHAND FASHION</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TouchableOpacity style={sty.roundBtn} onPress={() => router.push('/explore')} activeOpacity={0.8} accessibilityLabel="Tìm kiếm">
            <Search size={19} color={C.onSurface} strokeWidth={2} />
          </TouchableOpacity>
          {isGuest ? (
            <TouchableOpacity style={sty.signupBtn} onPress={() => router.push('/(auth)/register')} activeOpacity={0.85}>
              <Text style={sty.signupText}>Đăng ký</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={sty.avatarBtn} onPress={() => router.push('/(tabs)/profile')} activeOpacity={0.85}>
              {avatar ? <Image source={{ uri: avatar }} style={sty.avatarImg} /> : <Text style={sty.avatarText}>{(firstName?.[0] ?? 'R').toUpperCase()}</Text>}
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} colors={[C.primary]} />}
      >
        {/* 2. Lời chào + tìm kiếm + danh mục */}
        <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 }}>
          <Text style={sty.greeting}>{firstName ? `Chào ${firstName} 👋` : 'Chào bạn 👋'}</Text>
          <View style={sty.searchBox}>
            <Search size={19} color={C.onSurfaceVariant} strokeWidth={2} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              onSubmitEditing={submitSearch}
              placeholder="Tìm áo, túi, thương hiệu…"
              placeholderTextColor={C.onSurfaceVariant}
              returnKeyType="search"
              style={sty.searchInput}
            />
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 4 }}>
          {[{ value: '', label: 'Tất cả' }, ...CATEGORY_OPTIONS].map((c) => {
            const active = category === c.value;
            return (
              <Pressable key={c.value || 'all'} onPress={() => setCategory(c.value)} style={[sty.chip, active && sty.chipActive]}>
                <Text style={[sty.chipText, active && sty.chipTextActive]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* 3. Banner nổi bật */}
        <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
          <ScrollView
            ref={heroRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onHeroScroll}
            style={[sty.heroWrap, { width: heroW }]}
          >
            {heroSlides.map((s) => (
              <Pressable key={s.key} onPress={s.onPress} style={{ width: heroW, height: 224 }}>
                <Img uri={s.image} style={StyleSheet.absoluteFill} />
                <LinearGradient colors={['transparent', 'rgba(35,26,17,0.35)', 'rgba(35,26,17,0.9)']} style={StyleSheet.absoluteFill} />
                <View style={sty.heroContent}>
                  <View style={sty.heroTag}>
                    <Text style={sty.heroTagText}>{s.tag}</Text>
                  </View>
                  <Text style={sty.heroTitle} numberOfLines={2}>{s.title}</Text>
                  <Text style={sty.heroSub} numberOfLines={1}>{s.subtitle}</Text>
                  <View style={sty.heroCta}>
                    <Text style={sty.heroCtaText}>{s.cta}</Text>
                  </View>
                </View>
              </Pressable>
            ))}
          </ScrollView>
          {heroSlides.length > 1 ? (
            <View style={sty.dots}>
              {heroSlides.map((s, i) => (
                <View key={s.key} style={[sty.dot, i === heroIdx && sty.dotActive]} />
              ))}
            </View>
          ) : null}
        </View>

        {/* 4. Tin từ các shop */}
        <View style={sty.section}>
          <SectionHeader title="Tin từ các shop" />
          {storyGroups.length === 0 ? (
            <View style={{ paddingHorizontal: 20 }}>
              <EmptyCard icon={Store} text="Chưa có tin mới trong 24 giờ qua" action="Khám phá shop" onAction={() => router.push('/explore')} />
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 16, paddingBottom: 4 }}>
              {storyGroups.map((g) => {
                const cover = imageUrl(g.author.avatar) ?? imageUrl(g.stories[0]?.mediaUrl) ?? imageUrl(g.stories[0]?.product?.images?.[0]);
                const ring = g.hasLiveAuction ? [C.error, '#F07A5A'] : g.hasUnviewed ? [C.primary, C.primaryFixedDim] : [C.outlineVariant, C.outlineVariant];
                return (
                  <TouchableOpacity key={g.authorId} style={sty.storyItem} onPress={() => setOpenStory(g)} activeOpacity={0.85}>
                    <LinearGradient colors={ring as [string, string]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={sty.storyRing}>
                      <View style={sty.storyInner}>
                        <Img uri={cover} style={sty.storyImg} />
                      </View>
                    </LinearGradient>
                    <Text style={[sty.storyName, !g.hasUnviewed && !g.hasLiveAuction && { color: C.onSurfaceVariant }]} numberOfLines={1}>
                      {g.author.shopName ?? g.author.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* 5. Đấu giá đang diễn ra */}
        <View style={sty.section}>
          <SectionHeader title="Đấu giá đang diễn ra" live={liveAuctions.length > 0} action={liveAuctions.length > 0 ? 'Xem tất cả' : undefined} onAction={() => { if (!openGate('Đấu giá')) router.push('/(tabs)/auctions'); }} />
          {liveAuctions.length === 0 ? (
            <View style={{ paddingHorizontal: 20 }}>
              <EmptyCard icon={Gavel} text="Chưa có phiên nào đang diễn ra" action="Xem lịch đấu giá" onAction={() => router.push('/(tabs)/drops')} />
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14, paddingBottom: 12 }}>
              {liveAuctions.map((a) => (
                <TouchableOpacity key={a.id} style={sty.auctionCard} activeOpacity={0.9} onPress={() => goAuction(a.id)}>
                  <View style={{ height: 176 }}>
                    <Img uri={imageUrl(a.product?.images?.[0])} style={StyleSheet.absoluteFill} />
                    <View style={sty.auctionBadges}>
                      <View style={sty.liveBadge}><Text style={sty.liveBadgeText}>LIVE</Text></View>
                      <View style={sty.timeBadge}><Text style={sty.timeBadgeText}>{formatCountdown(a.endTime, now)}</Text></View>
                    </View>
                  </View>
                  <View style={{ padding: 12, flex: 1, justifyContent: 'space-between' }}>
                    <Text style={sty.cardTitle} numberOfLines={1}>{a.product?.title ?? 'Phiên đấu giá'}</Text>
                    <View style={{ marginTop: 8 }}>
                      <Text style={sty.smallMuted}>Giá hiện tại</Text>
                      <Text style={sty.bidPrice}>{formatVnd(a.currentBid || a.startPrice)}</Text>
                      <Text style={[sty.smallMuted, { marginTop: 4 }]}>{a._count?.bids ?? 0} lượt ra giá</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        {/* 6. Sắp mở bán */}
        <View style={sty.section}>
          <SectionHeader title="Sắp mở bán" action={upcoming.length > 0 ? 'Lịch Drop' : undefined} onAction={() => router.push('/(tabs)/drops')} />
          {upcoming.length === 0 ? (
            <View style={{ paddingHorizontal: 20 }}>
              <EmptyCard icon={CalendarClock} text="Chưa có drop nào sắp tới" action="Xem lịch drop" onAction={() => router.push('/(tabs)/drops')} />
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14, paddingBottom: 12 }}>
              {upcoming.map((u) => (
                <TouchableOpacity
                  key={`${u.kind}-${u.id}`}
                  style={sty.dropCard}
                  activeOpacity={0.9}
                  onPress={() => (u.kind === 'auction' ? goAuction(u.id) : goProduct(u.id))}
                >
                  <Img uri={u.image} style={sty.dropImg} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={sty.dropTag}>
                      <Text style={sty.dropTagText} numberOfLines={1}>{u.kind === 'auction' ? `Mở đấu giá ${openLabel(u.startTime)}` : 'Sắp mở bán'}</Text>
                    </View>
                    <Text style={sty.cardTitle} numberOfLines={1}>{u.title}</Text>
                    <Text style={sty.dropPrice}>{u.kind === 'auction' ? `Từ ${formatVnd(u.price)}` : formatVnd(u.price)}</Text>
                    <View style={sty.dropBtn}>
                      {u.kind === 'auction' ? <Gavel size={14} color={C.onSurface} strokeWidth={2} /> : <ShoppingBag size={14} color={C.onSurface} strokeWidth={2} />}
                      <Text style={sty.dropBtnText}>{u.kind === 'auction' ? 'Xem phiên' : 'Xem món'}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        {/* 7. Mới lên kệ */}
        <View style={[sty.section, { paddingHorizontal: 20 }]}>
          <View style={[sty.sectionHeader, { paddingHorizontal: 0 }]}>
            <Text style={sty.sectionTitle}>Mới lên kệ</Text>
            {productTotal > 0 ? <Text style={sty.sectionMeta}>{productTotal} sản phẩm</Text> : null}
          </View>
          {productsLoading && products.length === 0 ? (
            <SkeletonGrid width={gridW} />
          ) : products.length === 0 ? (
            <EmptyCard
              icon={Sparkles}
              text={category ? 'Chưa có món nào trong danh mục này' : 'Chưa có món mới lên kệ'}
              action={category ? 'Xem tất cả' : 'Khám phá'}
              onAction={() => (category ? setCategory('') : router.push('/explore'))}
            />
          ) : (
            <View style={sty.grid}>
              {products.map((p) => {
                const liked = wishlistIds.has(p.id);
                const fresh = p.condition === 'NEW' || p.condition === 'LIKE_NEW';
                return (
                  <TouchableOpacity key={p.id} style={[sty.productCard, { width: gridW }]} activeOpacity={0.9} onPress={() => goProduct(p.id)}>
                    <View style={{ width: '100%', aspectRatio: 1 }}>
                      <Img uri={imageUrl(p.images?.[0])} style={StyleSheet.absoluteFill} />
                      <TouchableOpacity style={sty.heartBtn} onPress={() => toggleWishlist(p.id)} hitSlop={8} accessibilityLabel="Yêu thích">
                        <Heart size={17} color={liked ? C.primary : C.onSurface} fill={liked ? C.primary : 'transparent'} strokeWidth={2} />
                      </TouchableOpacity>
                      {CONDITION_VI[p.condition] ? (
                        <View style={[sty.condTag, { backgroundColor: fresh ? 'rgba(218,233,181,0.92)' : 'rgba(237,225,210,0.95)' }]}>
                          <Text style={[sty.condTagText, { color: fresh ? C.onTertiaryFixedVariant : C.onSecondaryContainer }]}>{CONDITION_VI[p.condition]}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={{ padding: 12 }}>
                      {p.brand ? <Text style={sty.brand} numberOfLines={1}>{p.brand.toUpperCase()}</Text> : null}
                      <Text style={[sty.cardTitle, { marginTop: 2 }]} numberOfLines={1}>{p.title}</Text>
                      <Text style={sty.productPrice}>{formatVnd(p.price)}</Text>
                      <Text style={[sty.smallMuted, { marginTop: 4 }]} numberOfLines={1}>{sellerDisplayName(p.seller, 'REWORE')}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          {products.length > 0 ? (
            <TouchableOpacity style={sty.moreBtn} onPress={() => router.push('/explore')} activeOpacity={0.85}>
              <Text style={sty.moreBtnText}>Xem thêm sản phẩm</Text>
              <ChevronRight size={16} color={C.primary} strokeWidth={2.2} />
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>

      <StoryViewer group={openStory} onClose={() => setOpenStory(null)} />
      <GateModal visible={gate.visible} featureName={gate.feature} onClose={() => setGate({ visible: false })} />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const shadow = {
  shadowColor: '#231A11',
  shadowOpacity: 0.07,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
};

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.surface },

  header: {
    backgroundColor: C.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    shadowColor: '#231A11',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 10,
  },
  logo: { fontFamily: fonts.serif, fontSize: 24, color: C.onSurface, letterSpacing: -0.3, lineHeight: 28 },
  tagline: { fontFamily: fonts.medium, fontSize: 10, letterSpacing: 2, color: C.onSurfaceVariant, marginTop: 2 },
  roundBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  signupBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 99, backgroundColor: C.primary },
  signupText: { fontFamily: fonts.semi, fontSize: 13.5, color: '#fff', letterSpacing: 0.3 },
  avatarBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.primaryFixed, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: C.card },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { fontFamily: fonts.bold, fontSize: 15, color: C.primary },

  greeting: { fontFamily: fonts.serifSemi, fontSize: 24, color: C.onSurface, marginBottom: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.outlineVariant,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 52,
    ...shadow,
  },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: C.onSurface, paddingVertical: 0 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99, backgroundColor: C.card, borderWidth: 1, borderColor: 'rgba(219,193,185,0.6)' },
  chipActive: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { fontFamily: fonts.semi, fontSize: 13.5, color: C.onSurfaceVariant, letterSpacing: 0.3 },
  chipTextActive: { color: '#fff' },

  heroWrap: { borderRadius: 20, overflow: 'hidden', backgroundColor: C.surfaceVariant, ...shadow },
  heroContent: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, alignItems: 'flex-start' },
  heroTag: { backgroundColor: C.primaryFixed, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 8 },
  heroTagText: { fontFamily: fonts.medium, fontSize: 12, color: C.onPrimaryFixed },
  heroTitle: { fontFamily: fonts.serifSemi, fontSize: 22, lineHeight: 28, color: C.surface, marginBottom: 4 },
  heroSub: { fontFamily: fonts.body, fontSize: 13.5, color: 'rgba(255,248,245,0.85)', marginBottom: 14 },
  heroCta: { backgroundColor: C.primary, borderRadius: 99, paddingHorizontal: 20, paddingVertical: 8 },
  heroCtaText: { fontFamily: fonts.semi, fontSize: 13.5, color: '#fff', letterSpacing: 0.3 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.outlineVariant },
  dotActive: { width: 20, backgroundColor: C.primary },

  section: { marginTop: 24 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 14, gap: 12 },
  sectionTitle: { fontFamily: fonts.serifSemi, fontSize: 20, color: C.onSurface },
  sectionAction: { fontFamily: fonts.semi, fontSize: 13.5, color: C.primary, letterSpacing: 0.3 },
  sectionMeta: { fontFamily: fonts.medium, fontSize: 12, color: C.onSurfaceVariant },

  emptyCard: { backgroundColor: C.card, borderRadius: 20, padding: 18, alignItems: 'center', gap: 10, borderWidth: 1, borderColor: 'rgba(219,193,185,0.5)', ...shadow },
  emptyIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.surfaceLow, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontFamily: fonts.medium, fontSize: 14, color: C.onSurfaceVariant, textAlign: 'center' },
  emptyBtn: { paddingHorizontal: 20, paddingVertical: 8, borderRadius: 99, borderWidth: 1, borderColor: C.onSurface },
  emptyBtnText: { fontFamily: fonts.semi, fontSize: 13.5, color: C.onSurface, letterSpacing: 0.3 },

  storyItem: { width: 64, alignItems: 'center', gap: 6 },
  storyRing: { width: 64, height: 64, borderRadius: 32, padding: 2.5 },
  storyInner: { flex: 1, borderRadius: 30, borderWidth: 2, borderColor: C.surface, overflow: 'hidden' },
  storyImg: { width: '100%', height: '100%' },
  storyName: { fontFamily: fonts.medium, fontSize: 12, color: C.onSurface, textAlign: 'center', width: '100%' },

  auctionCard: { width: 160, backgroundColor: C.card, borderRadius: 20, overflow: 'hidden', ...shadow },
  auctionBadges: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveBadge: { backgroundColor: C.error, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  liveBadgeText: { fontFamily: fonts.extra, fontSize: 11.5, color: '#fff', letterSpacing: 0.6 },
  timeBadge: { backgroundColor: 'rgba(35,26,17,0.75)', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  timeBadgeText: { fontFamily: fonts.medium, fontSize: 11.5, color: C.surface },
  cardTitle: { fontFamily: fonts.medium, fontSize: 15, color: C.onSurface },
  smallMuted: { fontFamily: fonts.medium, fontSize: 12, color: C.onSurfaceVariant },
  bidPrice: { fontFamily: fonts.serif, fontSize: 20, color: C.primary, lineHeight: 26 },

  dropCard: { width: 288, backgroundColor: C.card, borderRadius: 20, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 14, ...shadow },
  dropImg: { width: 96, height: 96, borderRadius: 12 },
  dropTag: { alignSelf: 'flex-start', backgroundColor: C.tertiaryFixed, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 2, marginBottom: 6, maxWidth: '100%' },
  dropTagText: { fontFamily: fonts.medium, fontSize: 12, color: C.onTertiaryFixedVariant },
  dropPrice: { fontFamily: fonts.serif, fontSize: 19, color: C.onSurface, marginTop: 2, marginBottom: 8 },
  dropBtn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, borderWidth: 1, borderColor: C.outlineVariant },
  dropBtnText: { fontFamily: fonts.medium, fontSize: 12, color: C.onSurface },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  productCard: { backgroundColor: C.card, borderRadius: 20, overflow: 'hidden', ...shadow },
  heartBtn: { position: 'absolute', top: 10, right: 10, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,248,245,0.85)', alignItems: 'center', justifyContent: 'center' },
  condTag: { position: 'absolute', left: 10, bottom: 10, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 2 },
  condTagText: { fontFamily: fonts.medium, fontSize: 12 },
  brand: { fontFamily: fonts.medium, fontSize: 11.5, letterSpacing: 0.8, color: C.onSurfaceVariant },
  productPrice: { fontFamily: fonts.serif, fontSize: 19, color: C.onSurface, marginTop: 4 },
  skel: { height: 14, borderRadius: 7, backgroundColor: C.surfaceContainer },
  skelCard: { backgroundColor: C.card, borderRadius: 20, padding: 10, gap: 10, ...shadow },
  skelImg: { width: '100%', aspectRatio: 4 / 5, borderRadius: 12, backgroundColor: '#F8E5D6' },
  moreBtn: { marginTop: 18, height: 48, borderRadius: 16, borderWidth: 1.5, borderColor: C.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  moreBtnText: { fontFamily: fonts.semi, fontSize: 14, color: C.primary },
});
