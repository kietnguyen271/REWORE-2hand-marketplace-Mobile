import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Package, Pencil, Plus, Search, Trash2 } from 'lucide-react-native';
import { productsApi, type Product } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';
import { CATEGORY_OPTIONS, Empty, PRODUCT_STATUS_UI, Pill, SellerTabHeader, k, num } from './kit';

type Tab = 'ALL' | 'ACTIVE' | 'SOLD' | 'HIDDEN';
const TABS: { id: Tab; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ACTIVE', label: 'Đang bán' },
  { id: 'SOLD', label: 'Đã bán' },
  { id: 'HIDDEN', label: 'Đã ẩn' },
];
const inTab = (p: Product, t: Tab) => (t === 'ALL' ? true : t === 'HIDDEN' ? p.status === 'HIDDEN' || p.status === 'INACTIVE' : p.status === t);
const categoryLabel = (v: string) => CATEGORY_OPTIONS.find((c) => c.value === v)?.label ?? v;

export function SellerInventoryScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const show = useToastStore((s) => s.show);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('ALL');
  const [q, setQ] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await productsApi.list({ sellerId: user.id, limit: 100, sortBy: 'newest' });
      setProducts(res.data);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Không tải được kho hàng.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter(
      (p) => inTab(p, tab) && (!term || [p.title, p.category, categoryLabel(p.category), p.brand ?? ''].some((x) => x.toLowerCase().includes(term)))
    );
  }, [products, tab, q]);

  const stats = {
    total: products.length,
    active: products.filter((p) => p.status === 'ACTIVE').length,
    sold: products.filter((p) => p.status === 'SOLD').length,
    qty: products.reduce((sum, p) => sum + (p.quantity ?? 1), 0),
  };

  const remove = (p: Product) =>
    Alert.alert('Xoá sản phẩm', `Xoá "${p.title}" khỏi shop? Thao tác này không hoàn tác được.`, [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Xoá',
        style: 'destructive',
        onPress: async () => {
          try {
            await productsApi.delete(p.id);
            setProducts((list) => list.filter((x) => x.id !== p.id));
            show('Đã xoá sản phẩm.', 'success');
          } catch (err) {
            show(errorText(err, 'Không xoá được sản phẩm.'), 'error');
          }
        },
      },
    ]);

  return (
    <View style={k.root}>
      <SellerTabHeader kicker="Kho hàng" title="Sản phẩm của shop" sub="Quản lý món đang bán, đã bán và đã ẩn." />

      <View style={s.statRow}>
        <MiniStat label="Tổng" value={stats.total} />
        <MiniStat label="Đang bán" value={stats.active} />
        <MiniStat label="Đã bán" value={stats.sold} />
        <MiniStat label="Số lượng" value={stats.qty} />
      </View>

      <View style={s.search}>
        <Search size={18} color={ed.outline} />
        <TextInput style={s.searchInput} value={q} onChangeText={setQ} placeholder="Tìm theo tên, danh mục, thương hiệu" placeholderTextColor={ed.outline} />
      </View>

      <View style={s.tabs}>
        {TABS.map((t) => {
          const count = products.filter((p) => inTab(p, t.id)).length;
          const on = tab === t.id;
          return (
            <TouchableOpacity key={t.id} style={[k.chip, on && k.chipOn]} onPress={() => setTab(t.id)}>
              <Text style={[k.chipText, on && k.chipTextOn]}>
                {t.label} ({count})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 16, paddingTop: 6, paddingBottom: insets.bottom + 96, gap: 12 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={ed.primary} />}
          ListEmptyComponent={
            <Empty
              icon={<Package size={40} color={ed.outlineVariant} strokeWidth={1.5} />}
              title={error || (products.length ? 'Không có món phù hợp' : 'Kho hàng trống')}
              body={error ? undefined : products.length ? 'Thử đổi bộ lọc hoặc từ khoá tìm kiếm.' : 'Đăng món đầu tiên để bắt đầu bán trên REWORE.'}
              action={products.length || error ? undefined : 'Đăng sản phẩm'}
              onAction={() => router.push('/seller/product-form')}
            />
          }
          renderItem={({ item: p }) => {
            const st = PRODUCT_STATUS_UI[p.status] ?? PRODUCT_STATUS_UI.ACTIVE;
            const locked = p.status === 'SOLD' || p.status === 'AUCTION';
            return (
              <View style={s.card}>
                <TouchableOpacity style={{ flexDirection: 'row', gap: 12 }} activeOpacity={0.9} onPress={() => router.push({ pathname: '/products/[id]', params: { id: p.id } })}>
                  {p.images?.[0] ? <Image source={{ uri: imageUrl(p.images[0]) }} style={k.thumb} /> : <View style={k.thumb} />}
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.title} numberOfLines={2}>{p.title}</Text>
                    <Text style={k.muted} numberOfLines={1}>
                      {categoryLabel(p.category)}
                      {p.brand ? ` · ${p.brand}` : ''}
                      {p.size ? ` · Size ${p.size}` : ''}
                    </Text>
                    <Text style={k.price}>{vnd(p.price)}</Text>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      <Pill label={st.label} bg={st.bg} fg={st.fg} />
                      {p.availabilityStatus === 'upcoming_drop' ? <Pill label="Sắp drop" bg="#EAF0FF" fg="#2C4A8A" /> : null}
                    </View>
                  </View>
                </TouchableOpacity>
                {p.status === 'REJECTED' && p.reviewNote ? <Text style={s.reject}>Lý do từ chối: {p.reviewNote}</Text> : null}
                <View style={s.actions}>
                  <Text style={[k.muted, { flex: 1 }]}>{num(p.viewCount ?? 0)} lượt xem · {p._count?.wishlistItems ?? 0} yêu thích</Text>
                  {!locked ? (
                    <TouchableOpacity style={s.act} onPress={() => router.push({ pathname: '/seller/product-form', params: { id: p.id } })}>
                      <Pencil size={15} color={ed.primary} />
                      <Text style={s.actText}>Sửa</Text>
                    </TouchableOpacity>
                  ) : null}
                  {p.status !== 'AUCTION' ? (
                    <TouchableOpacity style={s.act} onPress={() => remove(p)}>
                      <Trash2 size={15} color={ed.error} />
                      <Text style={[s.actText, { color: ed.error }]}>Xoá</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}

      <TouchableOpacity style={[s.fab, { bottom: 18 }]} onPress={() => router.push('/seller/product-form')} activeOpacity={0.9}>
        <Plus size={20} color="#fff" strokeWidth={2.4} />
        <Text style={s.fabText}>Đăng món</Text>
      </TouchableOpacity>
    </View>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <View style={s.mini}>
      <Text style={s.miniValue}>{num(value)}</Text>
      <Text style={k.muted}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  statRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  mini: { flex: 1, backgroundColor: ed.card, borderRadius: 14, paddingVertical: 10, alignItems: 'center', ...edShadow },
  miniValue: { fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12, backgroundColor: ed.card, borderRadius: 99, borderWidth: 1, borderColor: ed.outlineVariant, paddingHorizontal: 14 },
  searchInput: { flex: 1, paddingVertical: 10, fontFamily: fonts.body, fontSize: 14, color: ed.onSurface },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  card: { backgroundColor: ed.card, borderRadius: 18, padding: 12, gap: 8, ...edShadow },
  title: { fontFamily: fonts.semi, fontSize: 14.5, color: ed.onSurface, lineHeight: 19 },
  reject: { fontFamily: fonts.medium, fontSize: 12.5, color: '#93000A', backgroundColor: '#FFF0EE', borderRadius: 10, padding: 8 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, borderTopColor: ed.surfaceVariant, paddingTop: 8 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, backgroundColor: ed.surfaceLow },
  actText: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.primary },
  fab: { position: 'absolute', right: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: ed.primary, borderRadius: 99, paddingHorizontal: 18, paddingVertical: 13, ...edShadow, shadowOpacity: 0.2 },
  fabText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
});
