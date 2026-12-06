import { useCallback, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auctionsApi, type Auction } from '@/api/rewore';
import { EmptyState, LoadingState } from '@/components/StateViews';
import { colors, typography } from '@/components/theme';
import { FadeInUp, PressableScale, PulseDot, softShadow } from '@/components/motion';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

type Tab = 'LIVE' | 'UPCOMING' | 'ENDED';
const TABS: { key: Tab; label: string }[] = [
  { key: 'LIVE', label: 'Đang diễn ra' },
  { key: 'UPCOMING', label: 'Sắp diễn ra' },
  { key: 'ENDED', label: 'Đã kết thúc' },
];

/** Danh sách phiên đấu giá theo trạng thái. */
export function AuctionsScreen() {
  const show = useToastStore((state) => state.show);
  const [tab, setTab] = useState<Tab>('LIVE');
  const [items, setItems] = useState<Auction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow(1000, tab !== 'ENDED');

  const load = useCallback(async () => {
    try {
      const res = await auctionsApi.list({ status: tab, limit: 40 });
      setItems(res.data);
    } catch (err) {
      show(errorText(err, 'Không tải được phiên đấu giá.'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, show]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
      const timer = setInterval(() => void load(), 20000);
      return () => clearInterval(timer);
    }, [load])
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <Text style={styles.title}>Đấu giá trực tiếp</Text>
        <View style={styles.tabs}>
          {TABS.map((item) => (
            <Pressable key={item.key} style={[styles.tab, tab === item.key && styles.tabActive]} onPress={() => setTab(item.key)}>
              <Text style={[styles.tabText, tab === item.key && styles.tabTextActive]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        {loading ? (
          <LoadingState />
        ) : items.length === 0 ? (
          <EmptyState title="Chưa có phiên nào" body="Quay lại sau để săn đồ độc bản." />
        ) : (
          items.map((auction, i) => {
            const cover = imageUrl(auction.product?.images?.[0]);
            const target = auction.status === 'UPCOMING' ? auction.startTime : auction.endTime;
            return (
              <FadeInUp key={auction.id} index={i}>
              <PressableScale style={styles.card} onPress={() => router.push({ pathname: '/auctions/[id]', params: { id: auction.id } })}>
                <View>
                  {cover ? <Image source={{ uri: cover }} style={styles.cover} /> : <View style={styles.cover} />}
                  {auction.status === 'LIVE' ? (
                    <View style={styles.liveTag}>
                      <PulseDot size={6} />
                      <Text style={styles.liveText}>LIVE</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.body}>
                  <Text style={styles.itemTitle} numberOfLines={2}>
                    {auction.product?.title ?? 'Phiên đấu giá'}
                  </Text>
                  <Text style={styles.muted}>{auction.seller?.sellerProfile?.shopName ?? auction.seller?.name ?? ''}</Text>
                  <Text style={styles.price}>{vnd(auction.currentBid || auction.startPrice)}</Text>
                  <View style={styles.meta}>
                    <Text style={styles.muted}>{auction._count?.bids ?? 0} lượt ra giá</Text>
                    {auction.status !== 'ENDED' && auction.status !== 'CANCELLED' ? (
                      <Text style={styles.timer}>
                        {auction.status === 'UPCOMING' ? 'Bắt đầu sau ' : 'Còn '}
                        {formatCountdown(target, now)}
                      </Text>
                    ) : (
                      <Text style={styles.muted}>Đã kết thúc</Text>
                    )}
                  </View>
                </View>
              </PressableScale>
              </FadeInUp>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: 18, gap: 12, paddingBottom: 40 },
  title: { fontFamily: typography.heading, fontSize: 30, color: colors.ink },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.paper },
  tabActive: { backgroundColor: colors.terracotta, borderColor: colors.terracotta },
  tabText: { color: colors.ink, fontWeight: '700', fontSize: 13 },
  tabTextActive: { color: '#fff' },
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: 22, padding: 12, ...softShadow },
  liveTag: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingRight: 8 },
  liveText: { color: '#C2271A', fontWeight: '900', fontSize: 10, letterSpacing: 1 },
  cover: { width: 110, height: 130, borderRadius: 14, backgroundColor: colors.ivory },
  body: { flex: 1, gap: 4 },
  itemTitle: { color: colors.ink, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 12 },
  price: { color: colors.terracottaDark, fontWeight: '900', fontSize: 18 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 'auto' },
  timer: { color: colors.terracottaDark, fontWeight: '800', fontSize: 12, fontFamily: 'monospace' },
});
