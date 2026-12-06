/**
 * Phòng đấu giá — thiết kế theo bản Stitch: ảnh lớn có đếm ngược, thẻ món + shop, thẻ giá hiện tại,
 * lịch sử ra giá cập nhật trực tiếp, thanh ra giá cố định ở đáy. Dữ liệu thật: phiên, lượt ra giá,
 * ví (tiền giữ trong phiên: bị vượt vẫn giữ, ra giá tiếp chỉ nộp thêm phần chênh), yêu thích, chia sẻ.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  Share,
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
import { ArrowLeft, BadgeCheck, Clock, Gavel, Heart, Share2, ShieldCheck, Wallet } from 'lucide-react-native';
import { ApiError, auctionsApi, bidsApi, conversationsApi, sellerDisplayName, walletApi, wishlistApi, type Auction, type Bid } from '@/api/rewore';
import { TopupSheet } from '@/components/TopupSheet';
import { CONDITION_VI, ed, edShadow, timeAgo } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { formatCountdown, useNow } from '@/hooks/useNow';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

const num = (v: number) => new Intl.NumberFormat('vi-VN').format(v);
const STEPS = [1, 2, 4];

export function AuctionLiveScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const { width: SW } = useWindowDimensions();
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [auction, setAuction] = useState<Auction | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(1);
  const [custom, setCustom] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [wallet, setWallet] = useState<{ available: number; pct: number } | null>(null);
  const [topup, setTopup] = useState<{ required: number; amount: number } | null>(null);
  const [myHeld, setMyHeld] = useState(0);
  const [liked, setLiked] = useState(false);
  const [imgIdx, setImgIdx] = useState(0);
  const now = useNow(1000);
  const escrowSig = useRef('');
  const loadWalletRef = useRef<() => void>(() => undefined);
  const winnerRedirected = useRef('');
  const [chatBusy, setChatBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, b, h] = await Promise.all([
        auctionsApi.get(id),
        bidsApi.forAuction(id, { limit: 20 }),
        user ? bidsApi.held(id).catch(() => null) : Promise.resolve(null),
      ]);
      const sig = `${a.data.escrowUserId ?? ''}:${a.data.escrowAmount ?? 0}:${a.data.status}`;
      if (escrowSig.current && escrowSig.current !== sig) loadWalletRef.current();
      escrowSig.current = sig;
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
    loadWalletRef.current = loadWallet;
  }, [loadWallet]);

  // Thắng phiên mà đơn chưa thanh toán / chưa có địa chỉ → tự chuyển sang checkout như web.
  const winOrder = auction?.order ?? null;
  const winnerNeedsCheckout = Boolean(
    auction?.status === 'ENDED' && user?.id && auction.winnerId === user.id && winOrder?.id &&
      (winOrder.status === 'PENDING' || (winOrder.status === 'CONFIRMED' && !winOrder.shippingAddress?.trim()))
  );
  useEffect(() => {
    if (!winnerNeedsCheckout || !auction?.id || !winOrder?.id || winnerRedirected.current === auction.id) return;
    winnerRedirected.current = auction.id;
    const orderId = winOrder.id;
    const t = setTimeout(() => router.push({ pathname: '/checkout', params: { orderId } }), 1500);
    return () => clearTimeout(t);
  }, [winnerNeedsCheckout, auction?.id, winOrder?.id]);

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

  const productId = auction?.productId;
  useEffect(() => {
    if (!user || !productId) return;
    let off = false;
    wishlistApi.check(productId).then((r) => { if (!off) setLiked(r.isInWishlist); }).catch(() => undefined);
    return () => { off = true; };
  }, [user, productId]);

  if (loading || !auction) {
    return (
      <View style={[sty.root, { alignItems: 'center', justifyContent: 'center', gap: 14 }]}>
        {loading ? (
          <ActivityIndicator color={ed.primary} />
        ) : (
          <>
            <Text style={sty.cardTitle}>Không tìm thấy phiên đấu giá</Text>
            <TouchableOpacity style={sty.outlineBtn} onPress={() => router.back()}>
              <Text style={sty.outlineBtnText}>Quay lại</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  const product = auction.product;
  const images = (product?.images ?? []).map((u) => imageUrl(u)).filter((u): u is string => Boolean(u));
  const hasBids = bids.length > 0;
  const currentBid = Math.max(auction.currentBid, bids[0]?.amount ?? 0);
  const minBid = hasBids ? currentBid + auction.minIncrement : auction.startPrice;
  const live = auction.status === 'LIVE' && new Date(auction.endTime).getTime() > now;
  const upcoming = auction.status === 'UPCOMING';
  const isOwn = user?.id === auction.sellerId;
  const leader = bids[0];
  const leadingMe = leader?.bidderId === user?.id;
  const bidders = new Set(bids.map((b) => b.bidderId)).size;
  const stepValue = (k: number) => (hasBids ? currentBid + auction.minIncrement * k : auction.startPrice + auction.minIncrement * (k - 1));
  const target = custom ?? stepValue(step);
  const holdFor = (value: number, pct: number) => (pct >= 100 ? value : pct > 0 ? Math.max(10000, Math.round((value * pct) / 100)) : 0);
  const extraNeed = wallet ? Math.max(0, holdFor(target, wallet.pct) - myHeld) : 0;
  const shopName = sellerDisplayName(auction.seller ?? product?.seller, 'REWORE');
  const shopAvatar = imageUrl(auction.seller?.avatar ?? product?.seller?.avatar);
  const timerText = live
    ? formatCountdown(auction.endTime, now)
    : upcoming
      ? `Mở sau ${formatCountdown(auction.startTime, now)}`
      : auction.status === 'CANCELLED'
        ? 'Đã huỷ'
        : 'Đã kết thúc';

  const placeBid = async (value = target) => {
    if (!user) return router.push('/(auth)/login');
    if (value < minBid) return show(`Giá tối thiểu ${vnd(minBid)}.`, 'error');
    setBusy(true);
    try {
      const res = await bidsApi.create({ auctionId: auction.id, amount: value });
      if (typeof res.totalHeld === 'number') setMyHeld(res.totalHeld);
      show(res.extraHeld ? `Đã ra giá! Trừ thêm ${vnd(res.extraHeld)} từ ví.` : 'Đã ra giá!', 'success');
      setCustom(null);
      loadWallet();
      void load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        // Chưa đủ tiền: mở QR nạp đúng phần còn thiếu = (số phải giữ − số đã giữ trong phiên) − số dư khả dụng.
        if (typeof err.required === 'number' && err.required > 0) {
          setTopup({ required: err.required, amount: value });
        } else {
          const res = await walletApi.get().catch(() => null);
          const pct = res?.data.depositPercent ?? 100;
          setTopup({ required: Math.max(10000, holdFor(value, pct) - myHeld), amount: value });
        }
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
      hasBids ? `Kết thúc ở giá ${vnd(currentBid)}? Người dẫn đầu thắng, tiền vào ví của bạn.` : 'Chưa có ai ra giá. Kết thúc phiên? Món trở lại cửa hàng.',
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
      ],
    );

  const toggleLike = async () => {
    if (!user) return router.push('/(auth)/login');
    const was = liked;
    setLiked(!was);
    try {
      if (was) await wishlistApi.remove(auction.productId);
      else await wishlistApi.add(auction.productId);
    } catch {
      setLiked(was);
    }
  };

  const share = () =>
    Share.share({ message: `${product?.title ?? 'Phiên đấu giá'} — đang đấu giá trên REWORE, giá hiện tại ${vnd(currentBid)}.` }).catch(() => undefined);

  const onImgScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setImgIdx(Math.round(e.nativeEvent.contentOffset.x / (SW - 40)));
  const imgW = SW - 40;
  const showBidBar = live && !isOwn;
  const showSellerBar = live && isOwn;
  const ended = auction.status === 'ENDED' || (auction.status === 'LIVE' && !live);
  const isWinner = auction.status === 'ENDED' && Boolean(user?.id) && auction.winnerId === user?.id;
  const order = auction.order ?? null;
  let endedNote = '';
  if (auction.status === 'CANCELLED') endedNote = 'Phiên đấu giá đã bị huỷ.';
  else if (upcoming) endedNote = 'Phiên chưa bắt đầu. Quay lại khi phiên mở để ra giá.';
  else if (auction.status === 'LIVE' && !live) endedNote = 'Hết giờ. Đang chốt người thắng…';
  else if (isWinner)
    endedNote = winnerNeedsCheckout
      ? order?.paymentStatus === 'PAID'
        ? 'Bạn đã thắng! Đơn đã trả qua ví, đang chuyển sang nhập địa chỉ nhận hàng…'
        : 'Bạn đã thắng! Đang chuyển sang thanh toán đơn hàng…'
      : 'Bạn đã thắng phiên này. Theo dõi tiến độ giao hàng trong đơn hàng.';
  else if (isOwn && ended)
    endedNote = !auction.winnerId
      ? 'Phiên đã kết thúc, chưa có lượt ra giá nào.'
      : order?.paymentStatus === 'PAID' || order?.status === 'PAID'
        ? 'Người thắng đã thanh toán. Hãy kiểm tra đơn hàng và gửi hàng.'
        : order?.shippingAddress
          ? 'Người thắng đã nhập địa chỉ, đang chờ xác nhận chuyển khoản.'
          : 'Phiên đã kết thúc. Đang chờ người thắng nhập địa chỉ và thanh toán.';
  else if (ended) endedNote = auction.winnerId ? 'Phiên đấu giá đã kết thúc.' : 'Phiên đấu giá đã kết thúc (chưa có lượt ra giá nào).';

  const chatWith = async (payload: { sellerId?: string; buyerId?: string }) => {
    if (!user) return router.push('/(auth)/login');
    setChatBusy(true);
    try {
      const res = await conversationsApi.start({ ...payload, productId: auction.productId });
      router.push({ pathname: '/chat/[id]', params: { id: res.data.id } });
    } catch (err) {
      show(errorText(err, 'Không mở được tin nhắn.'), 'error');
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />

      {/* 1. Thanh trên */}
      <View style={[sty.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={sty.iconBtn} onPress={() => router.back()} accessibilityLabel="Quay lại">
          <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
        </TouchableOpacity>
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={sty.headerTitle}>Phòng đấu giá</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
            {live ? (
              <View style={sty.liveBadge}>
                <View style={sty.liveDot} />
                <Text style={sty.liveText}>LIVE</Text>
              </View>
            ) : null}
            <Text style={sty.labelSm}>{hasBids ? `${bidders} người tham gia` : live ? 'Chưa có ai ra giá' : timerText}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <TouchableOpacity style={sty.iconBtnSm} onPress={share} accessibilityLabel="Chia sẻ">
            <Share2 size={20} color={ed.onSurface} strokeWidth={2} />
          </TouchableOpacity>
          <TouchableOpacity style={sty.iconBtnSm} onPress={toggleLike} accessibilityLabel="Yêu thích">
            <Heart size={20} color={liked ? ed.error : ed.onSurface} fill={liked ? ed.error : 'transparent'} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 20, paddingBottom: showBidBar ? 210 : showSellerBar ? 120 : 40 }} showsVerticalScrollIndicator={false}>
        {/* 2. Ảnh sản phẩm */}
        <View style={[sty.gallery, { width: imgW }]}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onImgScroll}>
            {(images.length ? images : [null]).map((uri, i) => (
              <View key={uri ?? i} style={{ width: imgW, aspectRatio: 4 / 4.3 }}>
                {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: ed.surfaceVariant }]} />}
              </View>
            ))}
          </ScrollView>
          <LinearGradient pointerEvents="none" colors={['transparent', 'transparent', 'rgba(35,26,17,0.4)']} style={StyleSheet.absoluteFill} />
          <View style={sty.timerPill}>
            <Clock size={16} color="#fff" strokeWidth={2} />
            <Text style={sty.timerText}>{timerText}</Text>
          </View>
          {product?.condition ? (
            <View style={sty.condPill}>
              <BadgeCheck size={16} color={ed.tertiary} fill={ed.tertiaryFixed} strokeWidth={2} />
              <Text style={sty.condText}>{CONDITION_VI[product.condition] ?? product.condition}</Text>
            </View>
          ) : null}
          {images.length > 1 ? (
            <View style={sty.imgDots}>
              {images.map((u, i) => (
                <View key={u} style={[sty.imgDot, i === imgIdx && sty.imgDotActive]} />
              ))}
            </View>
          ) : null}
        </View>

        {/* 3. Thông tin món + shop */}
        <View style={[sty.card, { gap: 12 }]}>
          <View>
            {product?.brand ? <Text style={sty.brand}>{product.brand.toUpperCase()}</Text> : null}
            <Text style={sty.title}>
              {product?.title ?? 'Phiên đấu giá'}
              {product?.size ? ` — Size ${product.size}` : ''}
            </Text>
          </View>
          <View style={sty.divider} />
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            onPress={() => router.push({ pathname: '/shops/[sellerId]', params: { sellerId: auction.sellerId } })}
            activeOpacity={0.8}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              {shopAvatar ? (
                <Image source={{ uri: shopAvatar }} style={sty.shopAvatar} />
              ) : (
                <View style={[sty.shopAvatar, { alignItems: 'center', justifyContent: 'center', backgroundColor: ed.primaryFixed }]}>
                  <Text style={{ fontFamily: fonts.bold, color: ed.primary }}>{shopName[0]?.toUpperCase()}</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={sty.labelMd} numberOfLines={1}>{shopName}</Text>
                  {auction.seller?.isVerified ? <BadgeCheck size={16} color={ed.tertiary} fill={ed.tertiaryFixed} strokeWidth={2} /> : null}
                </View>
                <Text style={sty.labelSm}>Xem cửa hàng</Text>
              </View>
            </View>
            {typeof auction.seller?.reputation === 'number' ? (
              <View style={sty.repPill}>
                <ShieldCheck size={14} color={ed.primary} strokeWidth={2.2} />
                <Text style={sty.labelMd}>{auction.seller.reputation}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

        {/* 4. Giá hiện tại */}
        <View style={[sty.card, { backgroundColor: ed.surfaceLow, gap: 12 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[sty.labelMd, { color: ed.onSurfaceVariant }]}>{auction.status === 'ENDED' && hasBids ? 'Giá chốt' : hasBids ? 'Giá hiện tại' : 'Giá khởi điểm'}</Text>
            <View style={sty.countPill}>
              <Text style={sty.labelSm}>{bids.length} lượt ra giá</Text>
            </View>
          </View>
          <Text style={sty.bigPrice}>{vnd(currentBid)}</Text>
          {leader ? (
            <View style={sty.leaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <View style={sty.leaderAvatar}>
                  {imageUrl(leader.bidder?.avatar) ? (
                    <Image source={{ uri: imageUrl(leader.bidder?.avatar)! }} style={{ width: '100%', height: '100%' }} />
                  ) : (
                    <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: ed.primary }}>{(leader.bidder?.name ?? '?')[0]?.toUpperCase()}</Text>
                  )}
                </View>
                <Text style={[sty.labelSm, { color: ed.onSurface, flex: 1 }]} numberOfLines={1}>
                  <Text style={{ fontFamily: fonts.bold }}>{leadingMe ? 'Bạn' : leader.bidder?.name ?? 'Người mua'}</Text>
                  {live ? ' đang dẫn đầu' : auction.status === 'ENDED' ? ' thắng phiên' : ' dẫn đầu'}
                </Text>
              </View>
              <View style={sty.leadTag}>
                <Text style={sty.leadTagText}>{auction.status === 'ENDED' ? 'Thắng' : 'Dẫn đầu'}</Text>
              </View>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Gavel size={15} color={ed.primary} strokeWidth={2} />
            <Text style={sty.labelSm}>Bước giá tối thiểu: +{vnd(auction.minIncrement)}</Text>
          </View>
        </View>

        {/* Ví: tiền đang giữ trong phiên */}
        {showBidBar && wallet && wallet.pct > 0 ? (
          <View style={[sty.card, { gap: 8 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Wallet size={16} color={ed.onSurfaceVariant} strokeWidth={2} />
                <Text style={sty.labelMd}>Ví của bạn</Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/wallet')} hitSlop={8}>
                <Text style={[sty.labelSm, { color: ed.primary, fontFamily: fonts.semi }]}>Nạp ví ›</Text>
              </TouchableOpacity>
            </View>
            <View style={sty.walletRow}>
              <View style={sty.walletCell}>
                <Text style={sty.labelSm}>Đang giữ trong phiên</Text>
                <Text style={sty.walletVal}>{vnd(myHeld)}</Text>
              </View>
              <View style={sty.vDivider} />
              <View style={sty.walletCell}>
                <Text style={sty.labelSm}>Ví khả dụng</Text>
                <Text style={sty.walletVal}>{vnd(wallet.available)}</Text>
              </View>
            </View>
            <Text style={sty.note}>
              Tiền ra giá được giữ trong phiên; bị vượt giá vẫn giữ nên lần sau chỉ nộp thêm phần chênh. Hết phiên ai giá cao nhất thắng, người thua được hoàn lại toàn bộ.
            </Text>
          </View>
        ) : null}

        {/* 5. Lịch sử ra giá */}
        <View style={[sty.card, { gap: 6 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <Text style={sty.labelMd}>Lịch sử ra giá</Text>
            {live ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={[sty.liveDot, { backgroundColor: ed.tertiary }]} />
                <Text style={[sty.labelSm, { color: ed.tertiary }]}>Cập nhật trực tiếp</Text>
              </View>
            ) : null}
          </View>
          {bids.length === 0 ? (
            <Text style={[sty.labelSm, { paddingVertical: 8 }]}>Chưa có ai ra giá. Hãy là người đầu tiên!</Text>
          ) : (
            bids.slice(0, 10).map((b, i) => (
              <View key={b.id} style={[sty.bidRow, i > 0 && sty.bidRowBorder]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View style={[sty.bidDot, { backgroundColor: i === 0 ? ed.tertiary : ed.outlineVariant }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={sty.labelMd} numberOfLines={1}>{b.bidderId === user?.id ? 'Bạn' : b.bidder?.name ?? 'Người mua'}</Text>
                    <Text style={sty.labelSm}>{timeAgo(b.createdAt, now)}</Text>
                  </View>
                </View>
                <Text style={[sty.labelMd, i === 0 ? { color: ed.primary, fontFamily: fonts.extra } : null]}>{vnd(b.amount)}</Text>
              </View>
            ))
          )}
        </View>

        {product?.description ? (
          <View style={[sty.card, { gap: 8 }]}>
            <Text style={sty.labelMd}>Mô tả</Text>
            <Text style={sty.body}>{product.description}</Text>
          </View>
        ) : null}
      </ScrollView>

      {/* 6. Thanh ra giá cố định */}
      {showBidBar ? (
        <View style={[sty.bottomBar, { paddingBottom: insets.bottom + 16 }]}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {STEPS.map((k) => {
              const active = custom === null && step === k;
              return (
                <Pressable key={k} style={[sty.stepChip, active && sty.stepChipActive]} onPress={() => { setCustom(null); setStep(k); }}>
                  <Text style={[sty.stepText, active && { color: ed.onPrimaryFixedVariant }]}>
                    {!hasBids && k === 1 ? 'Khởi điểm' : `+${num(hasBids ? auction.minIncrement * k : auction.minIncrement * (k - 1))} ₫`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={sty.customRow}>
            <Text style={sty.labelSm}>Giá khác</Text>
            <TextInput
              value={custom ? num(custom) : ''}
              onChangeText={(v) => {
                const n = Number(v.replace(/[^\d]/g, ''));
                setCustom(n > 0 ? n : null);
              }}
              placeholder={`Tối thiểu ${num(minBid)}`}
              placeholderTextColor={ed.outline}
              keyboardType="number-pad"
              style={sty.customInput}
            />
          </View>
          {user && wallet && wallet.pct > 0 ? (
            <Text style={[sty.labelSm, { textAlign: 'center' }]}>
              {target < minBid ? `Giá tối thiểu ${vnd(minBid)}` : extraNeed > 0 ? `Trừ thêm ${vnd(extraNeed)} từ ví` : 'Không trừ thêm tiền từ ví'}
            </Text>
          ) : null}
          <TouchableOpacity
            style={[sty.bidBtn, (busy || target < minBid) && { opacity: 0.6 }]}
            disabled={busy || target < minBid}
            onPress={() => placeBid()}
            activeOpacity={0.9}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Gavel size={20} color="#fff" strokeWidth={2} />}
            <Text style={sty.bidBtnText}>{user ? `Đặt giá ${vnd(target)}` : 'Đăng nhập để ra giá'}</Text>
          </TouchableOpacity>
        </View>
      ) : !showSellerBar && endedNote ? (
        <View style={[sty.bottomBar, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={[sty.note, { textAlign: 'center' }]}>{endedNote}</Text>
          {isWinner && order?.id ? (
            <TouchableOpacity
              style={sty.bidBtn}
              onPress={() =>
                winnerNeedsCheckout
                  ? router.push({ pathname: '/checkout', params: { orderId: order.id } })
                  : router.push({ pathname: '/orders/[id]', params: { id: order.id } })
              }
              activeOpacity={0.9}
            >
              <Text style={sty.bidBtnText}>{winnerNeedsCheckout ? (order.paymentStatus === 'PAID' ? 'Nhập địa chỉ nhận hàng' : 'Thanh toán ngay') : 'Xem đơn hàng'}</Text>
            </TouchableOpacity>
          ) : null}
          {isWinner ? (
            <TouchableOpacity style={[sty.outlineBtn, { alignItems: 'center' }]} disabled={chatBusy} onPress={() => void chatWith({ sellerId: auction.sellerId })}>
              <Text style={sty.outlineBtnText}>{chatBusy ? 'Đang mở tin nhắn…' : 'Nhắn tin với shop'}</Text>
            </TouchableOpacity>
          ) : null}
          {isOwn && ended && auction.winnerId ? (
            <TouchableOpacity style={sty.bidBtn} disabled={chatBusy} onPress={() => void chatWith({ buyerId: auction.winnerId! })} activeOpacity={0.9}>
              <Text style={sty.bidBtnText}>{chatBusy ? 'Đang mở tin nhắn…' : 'Nhắn tin với người thắng'}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : showSellerBar ? (
        <View style={[sty.bottomBar, { paddingBottom: insets.bottom + 16 }]}>
          <TouchableOpacity style={sty.bidBtn} onPress={endNow} activeOpacity={0.9}>
            <Gavel size={20} color="#fff" strokeWidth={2} />
            <Text style={sty.bidBtnText}>{hasBids ? `Kết thúc phiên · chốt ${vnd(currentBid)}` : 'Kết thúc phiên'}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <TopupSheet
        visible={Boolean(topup)}
        required={topup?.required ?? 0}
        reason="Cần đủ tiền trong Ví của tôi để ra giá. Tiền được giữ trong phiên; không thắng sẽ được hoàn lại."
        action="ra giá"
        onClose={() => setTopup(null)}
        onPaid={() => {
          const value = topup?.amount;
          setTopup(null);
          if (value) void placeBid(value);
        }}
      />
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: 'rgba(255,248,245,0.97)',
    shadowColor: '#231A11',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 10,
  },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  iconBtnSm: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: fonts.serifSemi, fontSize: 22, color: ed.onSurface, lineHeight: 28 },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: ed.error, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  liveText: { fontFamily: fonts.bold, fontSize: 11.5, color: '#fff' },
  labelSm: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant },
  labelMd: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface, letterSpacing: 0.3 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: ed.onSurfaceVariant },
  note: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: ed.onSurfaceVariant },

  gallery: { borderRadius: 12, overflow: 'hidden', backgroundColor: ed.card, ...edShadow },
  timerPill: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(35,26,17,0.85)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  timerText: { fontFamily: fonts.semi, fontSize: 14, color: '#fff', letterSpacing: 0.5, fontVariant: ['tabular-nums'] },
  condPill: { position: 'absolute', bottom: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  condText: { fontFamily: fonts.semi, fontSize: 12, color: ed.onSurface },
  imgDots: { position: 'absolute', bottom: 18, right: 14, flexDirection: 'row', gap: 6 },
  imgDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  imgDotActive: { width: 20, backgroundColor: '#fff' },

  card: { backgroundColor: ed.card, borderRadius: 12, padding: 16, ...edShadow },
  cardTitle: { fontFamily: fonts.semi, fontSize: 16, color: ed.onSurface },
  brand: { fontFamily: fonts.semi, fontSize: 14, letterSpacing: 1.2, color: ed.primary },
  title: { fontFamily: fonts.serifSemi, fontSize: 22, lineHeight: 30, color: ed.onSurface, marginTop: 4 },
  divider: { height: 1, backgroundColor: 'rgba(219,193,185,0.5)' },
  shopAvatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: ed.surfaceContainer },
  repPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: ed.surfaceLow, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },

  countPill: { backgroundColor: ed.card, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  bigPrice: { fontFamily: fonts.serif, fontSize: 32, color: ed.primary, letterSpacing: -0.3, lineHeight: 40 },
  leaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(255,255,255,0.8)', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  leaderAvatar: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', backgroundColor: ed.primaryFixed, alignItems: 'center', justifyContent: 'center' },
  leadTag: { backgroundColor: ed.tertiaryFixed, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 2 },
  leadTagText: { fontFamily: fonts.semi, fontSize: 12, color: ed.onTertiaryFixed },

  walletRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: ed.surfaceLow, borderRadius: 12, paddingVertical: 10 },
  walletCell: { flex: 1, alignItems: 'center', gap: 2 },
  walletVal: { fontFamily: fonts.bold, fontSize: 15, color: ed.onSurface },
  vDivider: { width: 1, height: 28, backgroundColor: 'rgba(219,193,185,0.6)' },

  bidRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, gap: 10 },
  bidRowBorder: { borderTopWidth: 1, borderTopColor: 'rgba(219,193,185,0.4)' },
  bidDot: { width: 8, height: 8, borderRadius: 4 },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: ed.card,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
    shadowColor: '#231A11',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -6 },
    elevation: 12,
  },
  stepChip: { flex: 1, minHeight: 38, borderRadius: 99, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: ed.surfaceLow, borderWidth: 1, borderColor: 'rgba(219,193,185,0.6)' },
  stepChipActive: { backgroundColor: ed.primaryFixed, borderColor: 'rgba(151,66,38,0.3)' },
  stepText: { fontFamily: fonts.semi, fontSize: 13, color: ed.onSurface },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: 'rgba(219,193,185,0.6)', borderRadius: 12, paddingHorizontal: 12, height: 42 },
  customInput: { flex: 1, fontFamily: fonts.semi, fontSize: 15, color: ed.onSurface, paddingVertical: 0, textAlign: 'right' },
  bidBtn: { minHeight: 48, borderRadius: 12, backgroundColor: ed.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  bidBtnText: { fontFamily: fonts.semi, fontSize: 15, color: '#fff', letterSpacing: 0.3 },
  outlineBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 99, borderWidth: 1, borderColor: ed.onSurface },
  outlineBtnText: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
});
