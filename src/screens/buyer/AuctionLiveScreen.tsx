import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ApiError, auctionsApi, bidsApi, walletApi, type Auction, type Bid } from '@/api/rewore';
import { AppButton } from '@/components/AppButton';
import { AppScreen } from '@/components/AppScreen';
import { Card } from '@/components/Section';
import { LoadingState } from '@/components/StateViews';
import { TopupSheet } from '@/components/TopupSheet';
import { colors } from '@/components/theme';
import { BrandGradient, PulseDot, softShadow } from '@/components/motion';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

const num = (v: number) => new Intl.NumberFormat('vi-VN').format(v);

/** Phiên đấu giá: ra giá (tiền giữ trong ví đến khi kết thúc), seller có thể kết thúc sớm. */
export function AuctionLiveScreen({ id }: { id: string }) {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [auction, setAuction] = useState<Auction | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [wallet, setWallet] = useState<{ available: number; pct: number } | null>(null);
  const [topup, setTopup] = useState<{ required: number; amount: number } | null>(null);
  // Tiền mình đang giữ trong phiên: bị vượt giá vẫn giữ, ra giá tiếp chỉ trừ thêm phần chênh.
  const [myHeld, setMyHeld] = useState(0);
  const now = useNow(1000);

  const load = useCallback(async () => {
    try {
      const [a, b, h] = await Promise.all([
        auctionsApi.get(id),
        bidsApi.forAuction(id, { limit: 20 }),
        user ? bidsApi.held(id).catch(() => null) : Promise.resolve(null),
      ]);
      setAuction(a.data);
      setBids(b.data);
      setMyHeld(h?.data.held ?? 0);
    } catch (err) {
      show(errorText(err, 'Không tải được phiên đấu giá.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [id, show, user]);

  const loadWallet = useCallback(() => {
    if (!user) return;
    walletApi
      .get()
      .then((res) => setWallet({ available: res.data.available ?? res.data.balance, pct: res.data.depositPercent ?? 0 }))
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    const first = setTimeout(() => {
      void load();
      loadWallet();
    }, 0);
    const timer = setInterval(() => void load(), 5000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load, loadWallet]);

  if (loading) {
    return (
      <AppScreen>
        <LoadingState />
      </AppScreen>
    );
  }
  if (!auction) {
    return (
      <AppScreen title="Không tìm thấy phiên">
        <AppButton title="Quay lại" onPress={() => router.back()} />
      </AppScreen>
    );
  }

  const currentBid = Math.max(auction.currentBid, bids[0]?.amount ?? 0);
  const minBid = bids.length > 0 ? currentBid + auction.minIncrement : auction.startPrice;
  const live = auction.status === 'LIVE' && new Date(auction.endTime).getTime() > now;
  const isOwn = user?.id === auction.sellerId;
  const leading = bids[0]?.bidderId === user?.id;
  const cover = imageUrl(auction.product?.images?.[0]);
  const effective = amount || minBid;
  const holdFor = (value: number, pct: number) => (pct >= 100 ? value : pct > 0 ? Math.max(10000, Math.round((value * pct) / 100)) : 0);
  const holdAmount = wallet ? holdFor(effective, wallet.pct) : 0;
  const extraNeed = Math.max(0, holdAmount - myHeld);

  const placeBid = async (value = effective) => {
    if (!user) return router.push('/(auth)/login');
    if (value < minBid) return show(`Giá tối thiểu ${vnd(minBid)}.`, 'error');
    setBusy(true);
    try {
      const res = await bidsApi.create({ auctionId: auction.id, amount: value });
      if (typeof res.totalHeld === 'number') setMyHeld(res.totalHeld);
      show(res.extraHeld ? `Đã ra giá! Trừ thêm ${vnd(res.extraHeld)} từ ví.` : 'Đã ra giá!', 'success');
      setAmount(0);
      loadWallet();
      void load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        // Chưa đủ tiền trong ví: mở QR nạp đúng số còn thiếu, nạp xong tự ra giá lại.
        const res = await walletApi.get().catch(() => null);
        // Chỉ cần nạp phần còn thiếu = (số phải giữ − số đã giữ trong phiên) − số dư khả dụng.
        const pct = res?.data.depositPercent ?? 100;
        const extra = Math.max(0, holdFor(value, pct) - myHeld);
        const available = res?.data.available ?? res?.data.balance ?? 0;
        setTopup({ required: Math.max(10000, extra - available), amount: value });
      } else {
        show(errorText(err, 'Không ra giá được.'), 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const endNow = () =>
    Alert.alert(
      'Kết thúc phiên',
      bids.length > 0 ? `Kết thúc ở giá ${vnd(currentBid)}? Người dẫn đầu thắng, tiền vào ví của bạn.` : 'Chưa có ai ra giá. Kết thúc phiên? Món trở lại cửa hàng.',
      [
        { text: 'Không', style: 'cancel' },
        {
          text: 'Kết thúc',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await auctionsApi.close(auction.id);
              setAuction(res.data);
              show('Đã kết thúc phiên.', 'success');
            } catch (err) {
              show(errorText(err), 'error');
            }
          },
        },
      ]
    );

  return (
    <AppScreen title={auction.product?.title ?? 'Phiên đấu giá'} subtitle={auction.seller?.sellerProfile?.shopName ?? auction.seller?.name}>
      {cover ? <Image source={{ uri: cover }} style={styles.cover} /> : null}

      <BrandGradient style={styles.heroCard}>
        {live ? (
          <View style={styles.liveRow}>
            <PulseDot size={7} color="#FF6B57" />
            <Text style={styles.liveText}>ĐANG DIỄN RA</Text>
          </View>
        ) : null}
        <Text style={styles.label}>{live ? 'THỜI GIAN CÒN LẠI' : auction.status === 'UPCOMING' ? 'BẮT ĐẦU SAU' : 'TRẠNG THÁI'}</Text>
        <Text style={styles.timer}>
          {live ? formatCountdown(auction.endTime, now) : auction.status === 'UPCOMING' ? formatCountdown(auction.startTime, now) : auction.status === 'CANCELLED' ? 'Đã huỷ' : 'Đã kết thúc'}
        </Text>
        <Text style={styles.label}>GIÁ HIỆN TẠI</Text>
        <Text style={styles.price}>{vnd(currentBid)}</Text>
        <Text style={styles.heroMuted}>
          {bids.length} lượt ra giá · bước giá {vnd(auction.minIncrement)}
          {leading ? ' · Bạn đang dẫn đầu' : ''}
        </Text>
      </BrandGradient>

      {isOwn ? (
        live ? <AppButton title={bids.length ? `Kết thúc phiên · chốt ${vnd(currentBid)}` : 'Kết thúc phiên'} onPress={endNow} /> : null
      ) : live ? (
        <Card>
          <Text style={styles.min}>Ra giá tối thiểu {vnd(minBid)}</Text>
          <View style={styles.quick}>
            {[1, 2, 5].map((k) => (
              <Pressable key={k} style={styles.quickBtn} onPress={() => setAmount(currentBid + auction.minIncrement * k)}>
                <Text style={styles.quickText}>+{num(auction.minIncrement * k)}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={amount ? num(amount) : ''}
            onChangeText={(v) => setAmount(Number(v.replace(/[^\d]/g, '')) || 0)}
            placeholder={`Tối thiểu ${num(minBid)}`}
            placeholderTextColor="#A79A90"
            keyboardType="number-pad"
            style={styles.input}
          />
          {amount > 0 && amount < minBid ? <Text style={styles.error}>Giá bạn nhập thấp hơn mức tối thiểu {vnd(minBid)}.</Text> : null}
          {wallet && wallet.pct > 0 ? (
            <Text style={styles.muted}>
              {myHeld > 0
                ? `Đã giữ trong phiên ${vnd(myHeld)} · Ra giá ${vnd(effective)} chỉ trừ thêm ${vnd(extraNeed)}`
                : `${wallet.pct >= 100 ? 'Số tiền ra giá' : `Tiền cọc ${wallet.pct}%`} = ${vnd(holdAmount)}`}
              {` · Ví khả dụng ${vnd(wallet.available)}.`}
              {' Tiền ra giá được giữ trong phiên; bị vượt giá vẫn giữ nên lần sau chỉ nộp thêm phần chênh. Hết phiên ai giá cao nhất thắng, người thua được hoàn lại toàn bộ.'}
            </Text>
          ) : null}
          <AppButton title="Ra giá" onPress={() => placeBid()} loading={busy} disabled={effective < minBid} />
          {wallet && wallet.pct > 0 ? <AppButton title="Nạp ví" variant="ghost" onPress={() => router.push('/wallet')} /> : null}
        </Card>
      ) : null}

      <Card>
        <Text style={styles.sectionTitle}>Lịch sử ra giá</Text>
        {bids.length === 0 ? (
          <Text style={styles.muted}>Chưa có ai ra giá. Hãy là người đầu tiên!</Text>
        ) : (
          bids.map((bid) => (
            <View key={bid.id} style={styles.bidRow}>
              <Text style={styles.bidder}>{bid.bidderId === user?.id ? 'Bạn' : bid.bidder?.name ?? 'Người mua'}</Text>
              <Text style={styles.bidAmount}>{vnd(bid.amount)}</Text>
            </View>
          ))
        )}
      </Card>

      {auction.product?.description ? (
        <Card>
          <Text style={styles.sectionTitle}>Mô tả</Text>
          <Text style={styles.desc}>{auction.product.description}</Text>
        </Card>
      ) : null}

      <TopupSheet
        visible={Boolean(topup)}
        required={topup?.required ?? 0}
        reason="Cần đủ số tiền ra giá trong Ví của tôi. Thắng tự chuyển cho người bán, thua tự hoàn lại."
        action="ra giá"
        onClose={() => setTopup(null)}
        onPaid={() => {
          const value = topup?.amount;
          setTopup(null);
          if (value) void placeBid(value);
        }}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', height: 340, borderRadius: 24, backgroundColor: colors.card },
  heroCard: { borderRadius: 24, padding: 18, gap: 4, ...softShadow },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  liveText: { color: '#FFD7CC', fontWeight: '900', fontSize: 11, letterSpacing: 1.5 },
  label: { color: '#FFD7CC', fontWeight: '800', fontSize: 11, letterSpacing: 1.2 },
  timer: { color: '#fff', fontWeight: '900', fontSize: 38, fontFamily: 'monospace' },
  price: { color: '#fff', fontWeight: '900', fontSize: 32 },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  heroMuted: { color: '#FFE9DE', fontSize: 12, lineHeight: 18 },
  min: { color: colors.ink, fontWeight: '800' },
  quick: { flexDirection: 'row', gap: 8 },
  quickBtn: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingVertical: 10, alignItems: 'center', backgroundColor: colors.paper },
  quickText: { color: colors.ink, fontWeight: '700' },
  input: { minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, fontSize: 18, fontWeight: '800', color: colors.ink, backgroundColor: '#fff' },
  error: { color: colors.danger, fontSize: 12 },
  sectionTitle: { color: colors.ink, fontWeight: '800', fontSize: 16 },
  bidRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.line },
  bidder: { color: colors.ink },
  bidAmount: { color: colors.terracottaDark, fontWeight: '800' },
  desc: { color: colors.ink, lineHeight: 20 },
});
