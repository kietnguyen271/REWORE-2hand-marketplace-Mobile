import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Gavel, TrendingUp, TriangleAlert, Trophy } from 'lucide-react-native';
import { bidsApi, type Bid } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useAuthStore } from '@/stores/authStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

// GET /api/bids/my-bids trả kèm auction.order (đơn của người thắng) — kiểu Auction chung chưa có trường này.
type AuctionOrder = { id: string; status: string; paymentStatus?: string; shippingAddress?: string | null };

type Row = {
  auctionId: string;
  bid: Bid; // lượt trả giá cao nhất của mình trong phiên
  count: number;
  state: 'leading' | 'outbid' | 'won' | 'lost' | 'upcoming';
  order?: AuctionOrder | null;
};

type Filter = 'all' | 'live' | 'won' | 'ended';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'live', label: 'Đang diễn ra' },
  { key: 'won', label: 'Đã thắng' },
  { key: 'ended', label: 'Đã kết thúc' },
];

const STATE_UI: Record<Row['state'], { label: string; color: string; bg: string; icon: typeof Gavel }> = {
  leading: { label: 'Đang dẫn đầu', color: ed.tertiary, bg: ed.tertiaryFixed, icon: TrendingUp },
  outbid: { label: 'Bị trả cao hơn', color: ed.error, bg: '#FFDAD6', icon: TriangleAlert },
  won: { label: 'Bạn đã thắng', color: ed.onPrimaryFixedVariant, bg: ed.primaryFixed, icon: Trophy },
  lost: { label: 'Không thắng', color: ed.onSurfaceVariant, bg: ed.surfaceVariant, icon: Gavel },
  upcoming: { label: 'Sắp diễn ra', color: '#4D463B', bg: ed.secondaryContainer, icon: Gavel },
};

function buildRows(bids: Bid[], userId?: string): Row[] {
  const map = new Map<string, Row>();
  for (const bid of bids) {
    const prev = map.get(bid.auctionId);
    if (prev) {
      prev.count += 1;
      if (bid.amount > prev.bid.amount) prev.bid = bid;
      continue;
    }
    map.set(bid.auctionId, { auctionId: bid.auctionId, bid, count: 1, state: 'leading' });
  }
  return [...map.values()].map((row) => {
    const a = row.bid.auction;
    const order = (a as unknown as { order?: AuctionOrder | null } | undefined)?.order ?? null;
    let state: Row['state'];
    if (!a || a.status === 'LIVE') state = a && a.currentBid > row.bid.amount ? 'outbid' : row.bid.isWinning ? 'leading' : 'outbid';
    else if (a.status === 'UPCOMING') state = 'upcoming';
    else state = a.winnerId === userId || (a.status === 'ENDED' && row.bid.isWinning) ? 'won' : 'lost';
    return { ...row, state, order };
  });
}

export function MyBidsScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(async () => {
    try {
      const res = await bidsApi.myBids({ limit: 100 });
      setBids(res.data);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Không tải được lịch sử đấu giá.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (user) void load();
    }, [load, user])
  );

  const rows = useMemo(() => buildRows(bids, user?.id), [bids, user?.id]);
  const hasLive = rows.some((r) => r.bid.auction?.status === 'LIVE');
  const now = useNow(1000, hasLive);
  const counts: Record<Filter, number> = {
    all: rows.length,
    live: rows.filter((r) => r.state === 'leading' || r.state === 'outbid').length,
    won: rows.filter((r) => r.state === 'won').length,
    ended: rows.filter((r) => r.state === 'won' || r.state === 'lost').length,
  };
  const visible = rows.filter((r) =>
    filter === 'all' ? true : filter === 'live' ? r.state === 'leading' || r.state === 'outbid' : filter === 'won' ? r.state === 'won' : r.state === 'won' || r.state === 'lost'
  );

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />
      <View style={[sty.header, { paddingTop: insets.top + 6 }]}>
        <TouchableOpacity style={sty.iconBtn} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))} accessibilityLabel="Quay lại">
          <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={sty.title}>Phiên đấu giá của tôi</Text>
        <View style={sty.iconBtn} />
      </View>

      <View style={sty.filters}>
        {FILTERS.map((f) => (
          <TouchableOpacity key={f.key} style={[sty.chip, filter === f.key && sty.chipOn]} onPress={() => setFilter(f.key)}>
            <Text style={[sty.chipText, filter === f.key && sty.chipTextOn]}>
              {f.label}
              {counts[f.key] ? ` (${counts[f.key]})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(r) => r.auctionId}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 12 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={ed.primary} />}
          ListEmptyComponent={
            <View style={sty.empty}>
              <Gavel size={34} color={ed.outline} strokeWidth={1.5} />
              <Text style={sty.emptyTitle}>{error || (filter === 'all' ? 'Bạn chưa tham gia phiên đấu giá nào' : 'Không có phiên nào ở mục này')}</Text>
              {filter === 'all' && !error ? (
                <TouchableOpacity style={sty.primaryBtn} onPress={() => router.push('/(tabs)/auctions')}>
                  <Text style={sty.primaryText}>Xem phiên đang diễn ra</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          }
          renderItem={({ item }) => <BidCard row={item} now={now} />}
        />
      )}
    </View>
  );
}

function BidCard({ row, now }: { row: Row; now: number }) {
  const a = row.bid.auction;
  const product = a?.product;
  const ui = STATE_UI[row.state];
  const Icon = ui.icon;
  const img = imageUrl(product?.images?.[0]);
  const open = () => router.push({ pathname: '/auctions/[id]', params: { id: row.auctionId } });
  const order = row.order;
  const needsCheckout = row.state === 'won' && order && (order.status === 'PENDING' || (order.status === 'CONFIRMED' && !order.shippingAddress?.trim()));

  let timeText = '';
  if (a?.status === 'LIVE') timeText = `Kết thúc sau ${formatCountdown(a.endTime, now)}`;
  else if (a?.status === 'UPCOMING') timeText = `Bắt đầu ${new Date(a.startTime).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}`;
  else if (a?.status === 'CANCELLED') timeText = 'Phiên đã huỷ';
  else if (a) timeText = `Kết thúc ${new Date(a.endTime).toLocaleDateString('vi-VN')}`;

  return (
    <TouchableOpacity style={sty.card} onPress={open} activeOpacity={0.85}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {img ? <Image source={{ uri: img }} style={sty.thumb} /> : <View style={[sty.thumb, { alignItems: 'center', justifyContent: 'center' }]}><Gavel size={22} color={ed.outline} /></View>}
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={sty.productTitle} numberOfLines={2}>{product?.title ?? 'Sản phẩm đấu giá'}</Text>
          <Text style={sty.meta}>{timeText}</Text>
          <View style={[sty.stateChip, { backgroundColor: ui.bg }]}>
            <Icon size={13} color={ui.color} strokeWidth={2.2} />
            <Text style={[sty.stateText, { color: ui.color }]}>{ui.label}</Text>
          </View>
        </View>
      </View>
      <View style={sty.priceRow}>
        <View>
          <Text style={sty.priceLabel}>Giá cao nhất của bạn</Text>
          <Text style={sty.price}>{vnd(row.bid.amount)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={sty.priceLabel}>{a?.status === 'LIVE' ? 'Giá hiện tại' : 'Giá chốt'}</Text>
          <Text style={[sty.price, { color: ed.onSurfaceVariant }]}>{vnd(a?.currentBid)}</Text>
        </View>
      </View>
      <Text style={sty.meta}>{row.count} lượt trả giá</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {row.state === 'won' && order ? (
          <TouchableOpacity
            style={[sty.btn, { backgroundColor: needsCheckout ? ed.primary : ed.tertiary }]}
            onPress={() =>
              needsCheckout
                ? router.push({ pathname: '/checkout', params: { orderId: order.id } })
                : router.push({ pathname: '/orders/[id]', params: { id: order.id } })
            }
          >
            <Text style={sty.btnTextOn}>{needsCheckout ? (order.paymentStatus === 'PAID' ? 'Nhập địa chỉ nhận hàng' : 'Thanh toán ngay') : 'Xem đơn hàng'}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={[sty.btn, row.state === 'outbid' ? { backgroundColor: ed.primaryContainer } : sty.btnGhost]} onPress={open}>
          <Text style={row.state === 'outbid' ? sty.btnTextOn : sty.btnText}>{row.state === 'outbid' ? 'Trả giá cao hơn' : 'Xem phiên'}</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
  chip: { borderRadius: 99, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: ed.card, borderWidth: 1, borderColor: ed.outlineVariant },
  chipOn: { backgroundColor: ed.primary, borderColor: ed.primary },
  chipText: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.onSurfaceVariant },
  chipTextOn: { color: '#fff' },
  card: { backgroundColor: ed.card, borderRadius: 16, padding: 14, gap: 10, ...edShadow },
  thumb: { width: 76, height: 76, borderRadius: 12, backgroundColor: ed.surfaceContainer },
  productTitle: { fontFamily: fonts.semi, fontSize: 15, color: ed.onSurface, lineHeight: 20 },
  meta: { fontFamily: fonts.body, fontSize: 12, color: ed.outline },
  stateChip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 },
  stateText: { fontFamily: fonts.semi, fontSize: 11.5 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: ed.surfaceVariant },
  priceLabel: { fontFamily: fonts.semi, fontSize: 10.5, color: ed.outline, textTransform: 'uppercase', letterSpacing: 0.5 },
  price: { fontFamily: fonts.serif, fontSize: 18, color: ed.onSurface, marginTop: 2 },
  btn: { flex: 1, minHeight: 42, borderRadius: 99, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  btnGhost: { backgroundColor: ed.surfaceVariant },
  btnText: { fontFamily: fonts.bold, fontSize: 13, color: ed.onSurfaceVariant },
  btnTextOn: { fontFamily: fonts.bold, fontSize: 13, color: '#fff' },
  empty: { alignItems: 'center', gap: 12, paddingTop: 60, paddingHorizontal: 24 },
  emptyTitle: { fontFamily: fonts.semi, fontSize: 15, color: ed.onSurfaceVariant, textAlign: 'center' },
  primaryBtn: { backgroundColor: ed.primary, borderRadius: 99, paddingHorizontal: 20, paddingVertical: 12 },
  primaryText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
});
