import { useCallback, useEffect, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Heart, Search } from 'lucide-react-native';
import { productsApi, sellerDisplayName, wishlistApi, type Product } from '@/api/rewore';
import { EmptyState, LoadingState } from '@/components/StateViews';
import { colors, typography } from '@/components/theme';
import { FadeInUp, PressableScale, softShadow } from '@/components/motion';
import { CATEGORY_OPTIONS } from '@/screens/seller/SellerScreens';
import { useAuthStore } from '@/stores/authStore';
import { imageUrl, vnd } from '@/utils/rewore';

type Sort = 'newest' | 'price_asc' | 'price_desc' | 'popular';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'popular', label: 'Nổi bật' },
  { value: 'price_asc', label: 'Giá thấp' },
  { value: 'price_desc', label: 'Giá cao' },
];
const PAGE = 20;

/** Khám phá: tìm kiếm, lọc danh mục, sắp xếp và lưới sản phẩm thật (cuộn để tải thêm). */
export function ExploreScreen() {
  const user = useAuthStore((state) => state.user);
  // Từ Home có thể mở Khám phá kèm từ khoá (?q=...).
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [search, setSearch] = useState(typeof q === 'string' ? q : '');
  const [query, setQuery] = useState(typeof q === 'string' ? q : '');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [items, setItems] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liked, setLiked] = useState<Set<string>>(new Set());

  const load = useCallback(
    async (nextPage: number) => {
      try {
        const res = await productsApi.list({ status: 'ACTIVE', limit: PAGE, page: nextPage, sortBy: sort, search: query || undefined, category: category || undefined });
        setItems((prev) => (nextPage === 1 ? res.data : [...prev, ...res.data.filter((p) => !prev.some((x) => x.id === p.id))]));
        setHasMore(res.data.length === PAGE);
        setPage(nextPage);
      } catch {
        setHasMore(false);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [sort, query, category]
  );

  useEffect(() => {
    const first = setTimeout(() => void load(1), 0);
    return () => clearTimeout(first);
  }, [load]);

  useEffect(() => {
    if (!user) return;
    wishlistApi
      .list({ limit: 100 })
      .then((res) => setLiked(new Set(res.data.map((item) => item.productId))))
      .catch(() => undefined);
  }, [user]);

  const toggleLike = async (id: string) => {
    if (!user) return router.push('/(auth)/login');
    const was = liked.has(id);
    setLiked((prev) => {
      const next = new Set(prev);
      if (was) next.delete(id);
      else next.add(id);
      return next;
    });
    try {
      if (was) await wishlistApi.remove(id);
      else await wishlistApi.add(id);
    } catch {
      setLiked((prev) => {
        const next = new Set(prev);
        if (was) next.add(id);
        else next.delete(id);
        return next;
      });
    }
  };

  const header = (
    <View style={styles.headerWrap}>
      <View style={styles.titleRow}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Khám phá</Text>
      </View>
      <View style={styles.searchBox}>
        <Search size={18} color={colors.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => {
            setLoading(true);
            setQuery(search.trim());
          }}
          returnKeyType="search"
          placeholder="Tìm món đồ, thương hiệu..."
          placeholderTextColor="#A79A90"
          style={styles.searchInput}
        />
      </View>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={[{ value: '', label: 'Tất cả' }, ...CATEGORY_OPTIONS]}
        keyExtractor={(item) => item.value || 'all'}
        contentContainerStyle={styles.chips}
        renderItem={({ item }) => (
          <Pressable style={[styles.chip, category === item.value && styles.chipActive]} onPress={() => { setLoading(true); setCategory(item.value); }}>
            <Text style={[styles.chipText, category === item.value && styles.chipTextActive]}>{item.label}</Text>
          </Pressable>
        )}
      />
      <View style={styles.sorts}>
        {SORTS.map((item) => (
          <Pressable key={item.value} onPress={() => { setLoading(true); setSort(item.value); }}>
            <Text style={[styles.sort, sort === item.value && styles.sortActive]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <FlatList
        data={loading ? [] : items}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        ListHeaderComponent={header}
        ListEmptyComponent={loading ? <LoadingState /> : <EmptyState title="Không có món phù hợp" body="Thử từ khoá hoặc danh mục khác." />}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (!loading && hasMore) void load(page + 1);
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(1); }} tintColor={colors.terracotta} />}
        renderItem={({ item, index }) => {
          const img = imageUrl(item.images?.[0]);
          return (
            <FadeInUp index={index % 6} style={{ flex: 1 }}>
            <PressableScale style={styles.card} onPress={() => router.push({ pathname: '/products/[id]', params: { id: item.id } })}>
              <View>
                {img ? <Image source={{ uri: img }} style={styles.image} /> : <View style={[styles.image, styles.noImage]} />}
                <Pressable style={styles.heart} onPress={() => toggleLike(item.id)} hitSlop={8}>
                  <Heart size={15} color={liked.has(item.id) ? '#ba1a1a' : colors.ink} fill={liked.has(item.id) ? '#ba1a1a' : 'transparent'} />
                </Pressable>
                {item.availabilityStatus === 'held' ? <Text style={styles.held}>Đang được giữ</Text> : null}
              </View>
              <View style={styles.body}>
                <Text style={styles.shop} numberOfLines={1}>{sellerDisplayName(item.seller)}</Text>
                <Text style={styles.name} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.price}>{vnd(item.price)}</Text>
              </View>
            </PressableScale>
            </FadeInUp>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  list: { paddingHorizontal: 14, paddingBottom: 40, gap: 12 },
  headerWrap: { gap: 12, paddingTop: 6, paddingBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { fontSize: 34, color: colors.ink, lineHeight: 36 },
  title: { fontFamily: typography.heading, fontSize: 28, color: colors.ink },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 999, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 },
  searchInput: { flex: 1, minHeight: 44, color: colors.ink },
  chips: { gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: colors.paper },
  chipActive: { backgroundColor: colors.terracotta, borderColor: colors.terracotta },
  chipText: { color: colors.ink, fontSize: 13 },
  chipTextActive: { color: '#fff', fontWeight: '700' },
  sorts: { flexDirection: 'row', gap: 16 },
  sort: { color: colors.muted, fontWeight: '600' },
  sortActive: { color: colors.terracottaDark, fontWeight: '900', textDecorationLine: 'underline' },
  row: { gap: 12 },
  card: { flex: 1, backgroundColor: colors.card, borderRadius: 20, overflow: 'hidden', ...softShadow },
  image: { width: '100%', aspectRatio: 4 / 5, backgroundColor: colors.ivory },
  noImage: { backgroundColor: '#F2DFD1' },
  heart: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 14, padding: 6 },
  held: { position: 'absolute', bottom: 8, left: 8, backgroundColor: '#FFF2DE', color: '#8B4C09', fontSize: 10, fontWeight: '800', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  body: { padding: 10, gap: 2 },
  shop: { color: colors.muted, fontSize: 11 },
  name: { color: colors.ink, fontWeight: '700' },
  price: { color: colors.terracottaDark, fontWeight: '900' },
});
