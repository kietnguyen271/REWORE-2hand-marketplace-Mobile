import { useCallback, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarDays, Gavel, Sparkles } from 'lucide-react-native';
import { auctionsApi, productsApi, sellerDisplayName, type Auction, type Product } from '@/api/rewore';
import { EmptyState } from '@/components/StateViews';
import { BrandGradient, FadeInUp, ListSkeleton, PressableScale, softShadow } from '@/components/motion';
import { colors, typography } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { imageUrl, vnd } from '@/utils/rewore';

const dayLabel = (iso: string) => new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' }).format(new Date(iso));
const timeLabel = (iso: string) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/** Lịch drop: phiên đấu giá sắp mở (đếm ngược) và các món sắp mở bán từ các shop. */
export function DropsScreen() {
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [drops, setDrops] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow(1000, auctions.length > 0);

  const load = useCallback(async () => {
    const [a, d] = await Promise.allSettled([auctionsApi.list({ status: 'UPCOMING', limit: 30 }), productsApi.list({ availabilityStatus: 'upcoming_drop', limit: 30 })]);
    if (a.status === 'fulfilled') setAuctions([...a.value.data].sort((x, y) => new Date(x.startTime).getTime() - new Date(y.startTime).getTime()));
    if (d.status === 'fulfilled') setDrops(d.value.data);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const next = auctions[0];
  const groups = auctions.reduce<Record<string, Auction[]>>((acc, item) => {
    const key = new Date(item.startTime).toDateString();
    (acc[key] ??= []).push(item);
    return acc;
  }, {});

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.terracotta} />}>
        <FadeInUp>
          <Text style={styles.kicker}>REWORE · LỊCH DROP</Text>
          <Text style={styles.title}>Đừng bỏ lỡ món độc bản</Text>
        </FadeInUp>

        {loading ? (
          <ListSkeleton rows={4} />
        ) : (
          <>
            {next ? (
              <FadeInUp index={1}>
                <PressableScale onPress={() => router.push({ pathname: '/auctions/[id]', params: { id: next.id } })}>
                  <BrandGradient style={styles.hero}>
                    {imageUrl(next.product?.images?.[0]) ? <Image source={{ uri: imageUrl(next.product?.images?.[0]) }} style={styles.heroImage} /> : null}
                    <View style={styles.heroOverlay} />
                    <View style={styles.heroBody}>
                      <View style={styles.heroTag}>
                        <Sparkles size={12} color="#FFE3D8" />
                        <Text style={styles.heroTagText}>PHIÊN TIẾP THEO</Text>
                      </View>
                      <Text style={styles.heroTitle} numberOfLines={2}>{next.product?.title ?? 'Phiên đấu giá'}</Text>
                      <Text style={styles.heroShop}>{sellerDisplayName(next.seller)} · khởi điểm {vnd(next.startPrice)}</Text>
                      <Text style={styles.heroCountdown}>{formatCountdown(next.startTime, now)}</Text>
                      <Text style={styles.heroHint}>Bắt đầu lúc {timeLabel(next.startTime)} · {dayLabel(next.startTime)}</Text>
                    </View>
                  </BrandGradient>
                </PressableScale>
              </FadeInUp>
            ) : null}

            <View style={styles.sectionHead}>
              <Gavel size={18} color={colors.terracottaDark} />
              <Text style={styles.sectionTitle}>Phiên đấu giá sắp mở</Text>
            </View>
            {auctions.length === 0 ? (
              <EmptyState title="Chưa có phiên nào sắp mở" body="Theo dõi để săn đồ ngay khi phiên bắt đầu." />
            ) : (
              Object.entries(groups).map(([key, list], gi) => (
                <View key={key} style={{ gap: 10 }}>
                  <Text style={styles.day}>{dayLabel(list[0].startTime)}</Text>
                  {list.map((item, i) => {
                    const img = imageUrl(item.product?.images?.[0]);
                    return (
                      <FadeInUp key={item.id} index={gi * 3 + i + 2}>
                        <PressableScale style={styles.row} onPress={() => router.push({ pathname: '/auctions/[id]', params: { id: item.id } })}>
                          <View style={styles.timeCol}>
                            <Text style={styles.time}>{timeLabel(item.startTime)}</Text>
                            <CalendarDays size={14} color={colors.muted} />
                          </View>
                          {img ? <Image source={{ uri: img }} style={styles.thumb} /> : <View style={styles.thumb} />}
                          <View style={{ flex: 1, gap: 3 }}>
                            <Text style={styles.itemTitle} numberOfLines={1}>{item.product?.title ?? 'Phiên đấu giá'}</Text>
                            <Text style={styles.muted} numberOfLines={1}>{sellerDisplayName(item.seller)}</Text>
                            <Text style={styles.price}>Khởi điểm {vnd(item.startPrice)}</Text>
                            <Text style={styles.countdown}>Mở sau {formatCountdown(item.startTime, now)}</Text>
                          </View>
                        </PressableScale>
                      </FadeInUp>
                    );
                  })}
                </View>
              ))
            )}

            <View style={styles.sectionHead}>
              <Sparkles size={18} color={colors.terracottaDark} />
              <Text style={styles.sectionTitle}>Sắp mở bán</Text>
            </View>
            {drops.length === 0 ? (
              <EmptyState title="Chưa có món sắp mở bán" />
            ) : (
              <View style={styles.grid}>
                {drops.map((item, i) => {
                  const img = imageUrl(item.images?.[0]);
                  return (
                    <FadeInUp key={item.id} index={i} style={styles.gridItem}>
                      <PressableScale style={styles.dropCard} onPress={() => router.push({ pathname: '/products/[id]', params: { id: item.id } })}>
                        {img ? <Image source={{ uri: img }} style={styles.dropImage} /> : <View style={styles.dropImage} />}
                        <View style={styles.dropBadge}>
                          <Text style={styles.dropBadgeText}>SẮP MỞ BÁN</Text>
                        </View>
                        <View style={{ padding: 10, gap: 2 }}>
                          <Text style={styles.muted} numberOfLines={1}>{sellerDisplayName(item.seller)}</Text>
                          <Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text>
                          <Text style={styles.price}>{vnd(item.price)}</Text>
                        </View>
                      </PressableScale>
                    </FadeInUp>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: 18, gap: 14, paddingBottom: 48 },
  kicker: { color: colors.terracotta, fontWeight: '800', fontSize: 11, letterSpacing: 2 },
  title: { fontFamily: typography.heading, fontSize: 30, color: colors.ink, lineHeight: 36 },
  hero: { borderRadius: 26, overflow: 'hidden', minHeight: 250, ...softShadow },
  heroImage: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.55 },
  heroOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(30,18,10,0.35)' },
  heroBody: { padding: 20, gap: 6, marginTop: 'auto' },
  heroTag: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  heroTagText: { color: '#FFE3D8', fontWeight: '800', fontSize: 10, letterSpacing: 1.5 },
  heroTitle: { color: '#fff', fontSize: 24, fontWeight: '900', lineHeight: 30 },
  heroShop: { color: '#FFE9DE', fontSize: 13 },
  heroCountdown: { color: '#fff', fontSize: 40, fontWeight: '900', fontFamily: 'monospace', marginTop: 4 },
  heroHint: { color: '#FFE9DE', fontSize: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  sectionTitle: { fontFamily: typography.heading, fontSize: 21, color: colors.ink },
  day: { color: colors.muted, fontWeight: '800', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 20, padding: 12, ...softShadow },
  timeCol: { alignItems: 'center', gap: 4, width: 48 },
  time: { color: colors.ink, fontWeight: '900' },
  thumb: { width: 64, height: 64, borderRadius: 14, backgroundColor: colors.ivory },
  itemTitle: { color: colors.ink, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 12 },
  price: { color: colors.terracottaDark, fontWeight: '800', fontSize: 13 },
  countdown: { color: '#8B4C09', fontWeight: '800', fontSize: 12, fontFamily: 'monospace' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  gridItem: { width: '48.5%' },
  dropCard: { backgroundColor: colors.card, borderRadius: 18, overflow: 'hidden', ...softShadow },
  dropImage: { width: '100%', aspectRatio: 4 / 5, backgroundColor: '#F2DFD1' },
  dropBadge: { position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(43,24,16,0.78)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  dropBadgeText: { color: '#FFE3D8', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
});
