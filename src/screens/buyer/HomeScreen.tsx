/**
 * REWORE Mobile – HomeScreen (Màn hình Khám Phá Mới)
 * Guest mode: hiển thị content, lock action cần auth → GateModal bottom sheet
 * Design từ UI/17: Curated Stories, Live Auctions, Upcoming Drops, For You
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  ChevronRight,
  Eye,
  Heart,
  Lock,
  Search,
  SlidersHorizontal,
} from 'lucide-react-native';
import { auctionsApi, productsApi, sellerDisplayName, wishlistApi, type Auction, type Product } from '@/api/rewore';
import { storiesApi, type StoryGroup } from '@/api/stories';
import { StoryViewer } from '@/components/StoryViewer';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { imageUrl } from '@/utils/rewore';
import { GateModal } from '@/components/GateModal';
import { colors } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { formatVnd } from '@/utils/format';

const { width: SW } = Dimensions.get('window');

// ─── Data ────────────────────────────────────────────────────────────────────

// ─── Live dot component ───────────────────────────────────────────────────────

function LiveDot() {
  const pulse = useState(() => new Animated.Value(1))[0];
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.7, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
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
          backgroundColor: '#ba1a1a',
          opacity: 0.4,
          transform: [{ scale: pulse }],
        }}
      />
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#ba1a1a' }} />
    </View>
  );
}

// ─── Main Screen ─────────────────────────────────────────────────────────────

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const isGuest = !user;

  const [forYouProducts, setForYouProducts] = useState<Product[]>([]);
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const [liveAuctions, setLiveAuctions] = useState<Auction[]>([]);
  const [drops, setDrops] = useState<Product[]>([]);
  const [openStory, setOpenStory] = useState<StoryGroup | null>(null);
  const now = useNow(1000, liveAuctions.length > 0);
  const [refreshing, setRefreshing] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());

  // Gate modal state
  const [gateVisible, setGateVisible] = useState(false);
  const [gateFeature, setGateFeature] = useState<string | undefined>();

  const openGate = useCallback((featureName?: string) => {
    if (isGuest) {
      setGateFeature(featureName);
      setGateVisible(true);
      return true;
    }
    return false;
  }, [isGuest]);

  const loadForYou = useCallback(async () => {
    const [products, upcoming, auctions, stories, wishlist] = await Promise.allSettled([
      productsApi.list({ status: 'ACTIVE', availabilityStatus: 'available', limit: 12, sortBy: 'newest' }),
      productsApi.list({ availabilityStatus: 'upcoming_drop', limit: 8 }),
      auctionsApi.list({ status: 'LIVE', limit: 8 }),
      storiesApi.feed(),
      user ? wishlistApi.list({ limit: 100 }) : Promise.resolve(null),
    ]);
    if (products.status === 'fulfilled') setForYouProducts(products.value.data);
    if (upcoming.status === 'fulfilled') setDrops(upcoming.value.data);
    if (auctions.status === 'fulfilled') setLiveAuctions(auctions.value.data);
    if (stories.status === 'fulfilled') setStoryGroups(stories.value.data);
    if (wishlist.status === 'fulfilled' && wishlist.value) setWishlistIds(new Set(wishlist.value.data.map((item) => item.productId)));
    setRefreshing(false);
  }, [user]);

  useEffect(() => {
    const first = setTimeout(() => void loadForYou(), 0);
    return () => clearTimeout(first);
  }, [loadForYou]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadForYou();
  };

  const toggleWishlist = async (id: string) => {
    if (openGate('Yêu thích')) return;
    const liked = wishlistIds.has(id);
    setWishlistIds((prev) => {
      const next = new Set(prev);
      if (liked) next.delete(id);
      else next.add(id);
      return next;
    });
    try {
      if (liked) await wishlistApi.remove(id);
      else await wishlistApi.add(id);
    } catch {
      setWishlistIds((prev) => {
        const next = new Set(prev);
        if (liked) next.add(id);
        else next.delete(id);
        return next;
      });
    }
  };

  // ── Sections ──────────────────────────────────────────────────────────────

  const renderCuratedStories = () => (
    <View style={sty.section}>
      <View style={sty.sectionHeader}>
        <Text style={sty.sectionTitle}>Tin từ các shop</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingBottom: 4 }}
      >
        {storyGroups.length === 0 ? (
          <Text style={sty.emptyNote}>Chưa có tin nào trong 24 giờ qua.</Text>
        ) : (
          storyGroups.map((g) => {
            const cover = imageUrl(g.stories[0]?.mediaUrl) ?? imageUrl(g.stories[0]?.product?.images?.[0]) ?? imageUrl(g.author.avatar);
            return (
              <TouchableOpacity key={g.authorId} style={sty.storyItem} onPress={() => setOpenStory(g)} activeOpacity={0.8}>
                <View style={[sty.storyRingWrap, { borderColor: g.hasLiveAuction ? '#ba1a1a' : g.hasUnviewed ? '#974226' : '#DBC1B9' }]}>
                  {cover ? <Image source={{ uri: cover }} style={sty.storyImg} /> : <View style={[sty.storyImg, { backgroundColor: '#F2DFD1' }]} />}
                </View>
                <Text style={sty.storyLabel} numberOfLines={1}>{g.author.shopName ?? g.author.name}</Text>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );

  const renderLiveAuctions = () => (
    <View style={sty.section}>
      <View style={sty.sectionHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <LiveDot />
          <Text style={sty.sectionTitle}>Đấu giá đang diễn ra</Text>
        </View>
        <TouchableOpacity
          style={sty.seeAllBtn}
          onPress={() => {
            if (!openGate('Đấu giá')) router.push('/(tabs)/auctions');
          }}
          activeOpacity={0.7}
        >
          <Text style={sty.seeAllText}>See all</Text>
          <ChevronRight size={13} color="#55433D" strokeWidth={2} />
        </TouchableOpacity>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 4 }}
      >
        {liveAuctions.length === 0 ? (
          <Text style={sty.emptyNote}>Chưa có phiên nào đang diễn ra.</Text>
        ) : liveAuctions.map((a) => {
          const img = imageUrl(a.product?.images?.[0]);
          return (
          <TouchableOpacity
            key={a.id}
            style={sty.auctionCard}
            activeOpacity={0.9}
            onPress={() => {
              if (!openGate('Đấu giá')) router.push({ pathname: '/auctions/[id]', params: { id: a.id } });
            }}
          >
            <View style={sty.auctionImgWrap}>
              {img ? <Image source={{ uri: img }} style={sty.auctionImg} resizeMode="cover" /> : <View style={[sty.auctionImg, { backgroundColor: '#F2DFD1' }]} />}
              <View style={sty.liveBadge}>
                <View style={sty.liveDot} />
                <Text style={sty.liveBadgeText}>LIVE</Text>
              </View>
              <View style={sty.timerBadge}>
                <Text style={sty.timerText}>{formatCountdown(a.endTime, now)}</Text>
              </View>
            </View>
            <View style={sty.auctionBody}>
              <Text style={sty.auctionTitle} numberOfLines={1}>{a.product?.title ?? 'Phiên đấu giá'}</Text>
              <Text style={sty.auctionPrice}>{formatVnd(a.currentBid || a.startPrice)}</Text>
              <View style={sty.watcherRow}>
                <Eye size={11} color="#55433D" strokeWidth={2} />
                <Text style={sty.watcherText}>{a._count?.bids ?? 0} lượt ra giá</Text>
              </View>
            </View>
            <View style={sty.bidBtn}>
              {isGuest ? <Lock size={12} color="#974226" strokeWidth={2.5} /> : null}
              <Text style={sty.bidBtnText}>Ra giá</Text>
            </View>
          </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderUpcomingDrops = () => (
    <View style={sty.section}>
      <View style={sty.sectionHeader}>
        <Text style={sty.sectionTitle}>Sắp mở bán</Text>
        <TouchableOpacity
          style={sty.seeAllBtn}
          onPress={() => router.push('/(tabs)/drops')}
          activeOpacity={0.7}
        >
          <Text style={sty.seeAllText}>See all</Text>
          <ChevronRight size={13} color="#55433D" strokeWidth={2} />
        </TouchableOpacity>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 4 }}
      >
        {drops.length === 0 ? (
          <Text style={sty.emptyNote}>Chưa có món nào sắp mở bán.</Text>
        ) : drops.map((d) => {
          const img = imageUrl(d.images?.[0]);
          return (
          <TouchableOpacity key={d.id} style={sty.dropCard} activeOpacity={0.9} onPress={() => router.push({ pathname: '/products/[id]', params: { id: d.id } })}>
            <View style={sty.dropImgWrap}>
              {img ? <Image source={{ uri: img }} style={sty.dropImg} resizeMode="cover" /> : <View style={[sty.dropImg, { backgroundColor: '#F2DFD1' }]} />}
              <View style={sty.dropGradient} />
              <View style={sty.dropTimer}>
                <Text style={sty.dropTimerText}>Sắp mở bán</Text>
              </View>
            </View>
            <View style={sty.dropBody}>
              <View style={{ flex: 1, overflow: 'hidden' }}>
                <Text style={sty.dropTitle} numberOfLines={1}>{d.title}</Text>
                <Text style={sty.dropSub} numberOfLines={1}>{sellerDisplayName(d.seller)} · {formatVnd(d.price)}</Text>
              </View>
              <View style={sty.bellBtn}>
                <Bell size={15} color="#974226" strokeWidth={2} />
              </View>
            </View>
          </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderForYouHeader = () => (
    <View style={sty.section}>
      {renderCuratedStories()}
      {renderLiveAuctions()}
      {renderUpcomingDrops()}

      {/* For You header */}
      <View style={[sty.sectionHeader, { marginTop: 4 }]}>
        <Text style={sty.sectionTitle}>Mới lên kệ</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity style={sty.seeAllBtn} activeOpacity={0.7} onPress={() => router.push('/explore')}>
            <Text style={sty.seeAllText}>See all</Text>
            <ChevronRight size={13} color="#55433D" strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  // Render For You product grid (2 columns)
  const renderForYou = () => {
    const rows: Product[][] = [];
    for (let i = 0; i < forYouProducts.length; i += 2) {
      rows.push(forYouProducts.slice(i, i + 2));
    }
    return (
      <View style={sty.forYouGrid}>
        {rows.map((row, ri) => (
          <View key={ri} style={sty.gridRow}>
            {row.map((p) => {
              const img = imageUrl(p.images?.[0]);
              const liked = wishlistIds.has(p.id);
              return (
                <TouchableOpacity
                  key={p.id}
                  style={sty.productCard}
                  onPress={() => router.push({ pathname: '/products/[id]', params: { id: p.id } })}
                  activeOpacity={0.9}
                >
                  <View style={sty.productImgWrap}>
                    {img ? (
                      <Image source={{ uri: img }} style={sty.productImg} resizeMode="cover" />
                    ) : (
                      <View style={[sty.productImg, { backgroundColor: '#F2DFD1' }]} />
                    )}
                    {/* Heart */}
                    <TouchableOpacity
                      style={sty.heartBtn}
                      onPress={() => toggleWishlist(p.id)}
                      hitSlop={8}
                    >
                      <Heart
                        size={14}
                        color={liked ? '#ba1a1a' : '#55433D'}
                        fill={liked ? '#ba1a1a' : 'transparent'}
                        strokeWidth={2}
                      />
                    </TouchableOpacity>
                    {/* Size tag */}
                    {p.size ? (
                      <View style={sty.sizeTag}>
                        <Text style={sty.sizeTagText}>{p.size}</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={sty.productBody}>
                    <Text style={sty.productShop} numberOfLines={1}>{sellerDisplayName(p.seller, 'REWORE')}</Text>
                    <Text style={sty.productTitle} numberOfLines={1}>{p.title}</Text>
                    <Text style={sty.productPrice}>{formatVnd(p.price)}</Text>
                  </View>
                  <TouchableOpacity
                    style={sty.holdBtn}
                    onPress={() => {
                      if (!openGate('Giữ hàng')) router.push({ pathname: '/products/[id]', params: { id: p.id } });
                    }}
                    activeOpacity={0.85}
                  >
                    {isGuest ? <Lock size={12} color="#fff" strokeWidth={2.5} /> : null}
                    <Text style={sty.holdBtnText}>Xem & giữ</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}
            {/* If odd row, fill empty space */}
            {row.length === 1 && <View style={[sty.productCard, { opacity: 0 }]} />}
          </View>
        ))}
      </View>
    );
  };

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.terracotta}
            colors={[colors.terracotta]}
          />
        }
      >
        {/* ══════════ HERO HEADER ══════════ */}
        <View style={[sty.heroHeader, { paddingTop: insets.top }]}>
          {/* Top bar: logo + actions */}
          <View style={sty.topBar}>
            {/* Left: logo */}
            <View>
              <Text style={sty.logo}>REWORE<Text style={sty.logoDot}>.</Text></Text>
              {isGuest ? (
                <Text style={sty.logoTagline}>Curated Secondhand Fashion</Text>
              ) : (
                <Text style={sty.logoTagline}>Xin chào, {(user?.name ?? user?.fullName)?.split(' ').pop() || 'bạn'} 👋</Text>
              )}
            </View>

            {/* Right: search + auth */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                style={sty.iconBtn}
                onPress={() => router.push('/explore')}
                activeOpacity={0.8}
              >
                <Search size={18} color="#231A11" strokeWidth={2} />
              </TouchableOpacity>

              {isGuest ? (
                <TouchableOpacity
                  style={sty.signupBtn}
                  activeOpacity={0.85}
                  onPress={() => router.push('/(auth)/register')}
                >
                  <Text style={sty.signupBtnText}>Join free</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

        </View>

        {/* ── Content Sections ── */}
        {renderForYouHeader()}
        {renderForYou()}
      </ScrollView>

      <StoryViewer group={openStory} onClose={() => setOpenStory(null)} />

      {/* ── Gate Modal ── */}
      <GateModal
        visible={gateVisible}
        featureName={gateFeature}
        onClose={() => setGateVisible(false)}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const CARD_W = (SW - 16 * 2 - 10) / 2;

const sty = StyleSheet.create({
  emptyNote: { color: '#88726C', fontSize: 13, paddingVertical: 8 },
  root: { flex: 1, backgroundColor: '#FFF8F5' },

  // ── Hero Header ──
  heroHeader: {
    backgroundColor: '#FFF8F5',
    borderBottomWidth: 1,
    borderBottomColor: '#EDD8C8',
    // Subtle warm shadow at bottom
    shadowColor: '#8B4513',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
  },
  logo: {
    fontSize: 26,
    fontWeight: '900',
    color: '#1A0F08',
    letterSpacing: 2.5,
    lineHeight: 30,
  },
  logoDot: {
    color: '#974226',
    fontSize: 26,
  },
  logoTagline: {
    fontSize: 10,
    color: '#88726C',
    fontWeight: '500',
    letterSpacing: 0.8,
    marginTop: 1,
    textTransform: 'uppercase',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2DFD1',
    borderWidth: 1,
    borderColor: '#E8D0BE',
  },
  signupBtn: {
    backgroundColor: '#974226',
    borderRadius: 99,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: '#974226',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  signupBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.4,
  },


  guestBadge: { display: 'none' },
  guestBadgeText: { display: 'none' },
  loginBtn: { display: 'none' },
  loginBtnText: { display: 'none' },
  guestBanner: { display: 'none' },
  guestBannerText: { display: 'none' },
  guestBannerLink: { display: 'none' },
  appBar: { display: 'none' },

  // Generic section
  section: { marginTop: 16 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#231A11',
    letterSpacing: -0.1,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  seeAllText: {
    fontSize: 12,
    color: '#55433D',
    fontWeight: '600',
  },

  // Filters button
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFF1E8',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#DBC1B9',
  },
  filterBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#231A11',
  },

  // Stories
  storyItem: { alignItems: 'center', gap: 5, width: 60 },
  storyRingWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2.5,
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  storyLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#231A11',
    textAlign: 'center',
    width: 58,
  },

  // Live Auctions
  auctionCard: {
    width: 160,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F0DED4',
    padding: 8,
    shadowColor: '#3A2417',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  auctionImgWrap: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F2DFD1',
    marginBottom: 8,
  },
  auctionImg: { width: '100%', height: '100%' },
  liveBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#ba1a1a',
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#fff',
  },
  liveBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.5,
  },
  timerBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: 'rgba(35,26,17,0.75)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  timerText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFF8F5',
  },
  auctionBody: { marginBottom: 6 },
  auctionTitle: { fontSize: 12, fontWeight: '700', color: '#231A11' },
  auctionPrice: { fontSize: 13, fontWeight: '700', color: '#974226', marginTop: 2 },
  watcherRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  watcherText: { fontSize: 10, color: '#55433D' },
  bidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFF1E8',
    borderWidth: 1,
    borderColor: '#DBC1B9',
  },
  bidBtnText: { fontSize: 11.5, fontWeight: '700', color: '#974226' },

  // Upcoming Drops
  dropCard: {
    width: 215,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F0DED4',
    padding: 10,
    shadowColor: '#3A2417',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  dropImgWrap: {
    width: '100%',
    height: 90,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F2DFD1',
    marginBottom: 8,
  },
  dropImg: { width: '100%', height: '100%' },
  dropGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 40,
    backgroundColor: 'transparent',
  },
  dropTimer: {
    position: 'absolute',
    bottom: 6,
    left: 8,
    backgroundColor: 'rgba(255,248,245,0.92)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  dropTimerText: { fontSize: 10, fontWeight: '700', color: '#231A11' },
  dropBody: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  dropTitle: { fontSize: 12, fontWeight: '700', color: '#231A11' },
  dropSub: { fontSize: 10, color: '#55433D', marginTop: 1 },
  bellBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFF1E8',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  // For You Grid
  forYouGrid: { paddingHorizontal: 16, marginTop: 4 },
  gridRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  productCard: {
    width: CARD_W,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F0DED4',
    padding: 8,
    shadowColor: '#3A2417',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  productImgWrap: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F2DFD1',
    marginBottom: 8,
  },
  productImg: { width: '100%', height: '100%' },
  heartBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,248,245,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeTag: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(255,248,245,0.92)',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  sizeTagText: { fontSize: 9, fontWeight: '700', color: '#231A11', textTransform: 'uppercase' },
  productBody: { marginBottom: 8 },
  productShop: { fontSize: 10, color: '#55433D' },
  productTitle: { fontSize: 12, fontWeight: '700', color: '#231A11', marginTop: 1 },
  productPrice: { fontSize: 13, fontWeight: '700', color: '#974226', marginTop: 2 },
  holdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#974226',
  },
  holdBtnText: { fontSize: 11.5, fontWeight: '700', color: '#fff' },
});
