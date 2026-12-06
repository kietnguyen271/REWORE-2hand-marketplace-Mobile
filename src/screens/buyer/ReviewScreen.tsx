/**
 * Đánh giá sản phẩm — theo bản Stitch: thẻ món, chấm sao, điểm nổi bật, nhận xét 500 ký tự, nút gửi cố định.
 * Chỉ người mua của đơn đã hoàn tất mới gửi được, mỗi đơn một lần; đã gửi thì hiện lại đánh giá của mình.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Leaf, Star } from 'lucide-react-native';
import { REVIEW_TAGS, ordersApi, sellerDisplayName, type Order, type OrderReview, type ReviewTag } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { ORDER_STATUS_VI, dateTime, errorText, imageUrl, vnd } from '@/utils/rewore';

const RATING_TEXT: Record<number, string> = { 1: 'Tệ', 2: 'Không hài lòng', 3: 'Bình thường', 4: 'Hài lòng', 5: 'Tuyệt vời' };
const MAX = 500;

/** Server lưu điểm nổi bật ở dòng đầu comment: "Điểm nổi bật: a, b". */
export const splitReviewComment = (comment?: string | null) => {
  const lines = (comment ?? '').split('\n');
  const prefix = 'Điểm nổi bật:';
  if (lines[0]?.startsWith(prefix)) {
    return { tags: lines[0].slice(prefix.length).split(',').map((t) => t.trim()).filter(Boolean), text: lines.slice(1).join('\n').trim() };
  }
  return { tags: [] as string[], text: (comment ?? '').trim() };
};

export function ReviewScreen({ orderId }: { orderId: string }) {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [order, setOrder] = useState<Order | null>(null);
  const [existing, setExisting] = useState<OrderReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rating, setRating] = useState(5);
  const [tags, setTags] = useState<ReviewTag[]>([]);
  const [comment, setComment] = useState('');

  useEffect(() => {
    Promise.all([ordersApi.get(orderId), ordersApi.review(orderId)])
      .then(([orderRes, reviewRes]) => {
        setOrder(orderRes.data);
        setExisting(reviewRes.data);
      })
      .catch((err) => show(errorText(err, 'Không tải được đơn hàng.'), 'error'))
      .finally(() => setLoading(false));
  }, [orderId, show]);

  const toggleTag = (tag: ReviewTag) => setTags((list) => (list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]));

  const submit = async () => {
    setSubmitting(true);
    try {
      const res = await ordersApi.createReview(orderId, { rating, tags, comment: comment.trim() || undefined });
      setExisting(res.data);
      show(res.message || 'Cảm ơn bạn đã đánh giá!', 'success');
    } catch (err) {
      show(errorText(err, 'Không gửi được đánh giá.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !order) {
    return (
      <View style={[sty.root, { alignItems: 'center', justifyContent: 'center', gap: 14 }]}>
        {loading ? (
          <ActivityIndicator color={ed.primary} />
        ) : (
          <>
            <Text style={sty.labelMd}>Không tìm thấy đơn hàng</Text>
            <TouchableOpacity style={sty.outlineBtn} onPress={() => router.back()}>
              <Text style={sty.outlineBtnText}>Quay lại</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  const isBuyer = order.buyerId === user?.id;
  const canReview = isBuyer && order.status === 'COMPLETED' && !existing;
  const cover = imageUrl(order.product?.images?.[0]);
  const shown = existing ? splitReviewComment(existing.comment) : null;
  const value = existing?.rating ?? rating;

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />
      <View style={[sty.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={sty.iconBtn} onPress={() => router.back()} accessibilityLabel="Quay lại">
          <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={sty.headerTitle}>Đánh giá sản phẩm</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 110 + insets.bottom }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* Món hàng */}
          <View style={sty.card}>
            <View style={sty.shopRow}>
              <Text style={sty.labelMd} numberOfLines={1}>{sellerDisplayName(order.seller, 'Shop')}</Text>
              <View style={sty.statusChip}>
                <Text style={sty.statusChipText}>{ORDER_STATUS_VI[order.status] ?? order.status}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
              {cover ? <Image source={{ uri: cover }} style={sty.thumb} /> : <View style={[sty.thumb, { backgroundColor: ed.surfaceContainer }]} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                {order.product?.brand ? <Text style={sty.brand}>{order.product.brand.toUpperCase()}</Text> : null}
                <Text style={sty.itemTitle} numberOfLines={2}>{order.product?.title ?? 'Sản phẩm'}</Text>
                {order.product?.size ? <Text style={[sty.labelSm, { marginTop: 4 }]}>Size {order.product.size}</Text> : null}
                <Text style={sty.itemPrice}>{vnd(order.totalPrice)}</Text>
              </View>
            </View>
          </View>

          {!isBuyer || (order.status !== 'COMPLETED' && !existing) ? (
            <View style={sty.infoBox}>
              <Text style={sty.infoText}>
                {!isBuyer ? 'Chỉ người mua của đơn này mới đánh giá được.' : 'Đơn hoàn tất rồi mới đánh giá được. Nhận hàng xong, bấm "Đã nhận hàng, hoàn tất" trong đơn để mở đánh giá.'}
              </Text>
            </View>
          ) : null}

          {/* Sao */}
          <View style={[sty.card, { alignItems: 'center', paddingVertical: 20 }]}>
            <Text style={sty.cardTitle}>{existing ? 'Đánh giá của bạn' : 'Chất lượng sản phẩm'}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }} accessibilityRole="radiogroup">
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity key={n} disabled={!canReview} onPress={() => setRating(n)} accessibilityLabel={`${n} sao`} hitSlop={4}>
                  <Star size={36} color={n <= value ? ed.primaryContainer : ed.outlineVariant} fill={n <= value ? ed.primaryContainer : 'transparent'} strokeWidth={1.6} />
                </TouchableOpacity>
              ))}
            </View>
            <Text style={sty.ratingLabel}>{RATING_TEXT[value]}</Text>
            {existing ? <Text style={[sty.labelSm, { marginTop: 4 }]}>Gửi lúc {dateTime(existing.createdAt)}</Text> : null}
          </View>

          {/* Điểm nổi bật */}
          {existing ? (
            shown?.tags.length ? (
              <View style={{ gap: 10 }}>
                <Text style={[sty.labelMd, { paddingHorizontal: 4 }]}>Điểm nổi bật</Text>
                <View style={sty.tagWrap}>
                  {shown.tags.map((t) => (
                    <View key={t} style={[sty.tag, sty.tagOn]}>
                      <Text style={[sty.tagText, sty.tagTextOn]}>{t}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null
          ) : canReview ? (
            <View style={{ gap: 10 }}>
              <Text style={[sty.labelMd, { paddingHorizontal: 4 }]}>Điểm nổi bật</Text>
              <View style={sty.tagWrap}>
                {REVIEW_TAGS.map((t) => {
                  const on = tags.includes(t);
                  return (
                    <TouchableOpacity key={t} style={[sty.tag, on && sty.tagOn]} onPress={() => toggleTag(t)} activeOpacity={0.85}>
                      <Text style={[sty.tagText, on && sty.tagTextOn]}>{t}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Nhận xét */}
          {existing ? (
            shown?.text ? (
              <View style={sty.card}>
                <Text style={[sty.labelMd, { marginBottom: 8 }]}>Nhận xét chi tiết</Text>
                <Text style={sty.body}>{shown.text}</Text>
              </View>
            ) : null
          ) : canReview ? (
            <View style={[sty.card, { gap: 8 }]}>
              <Text style={sty.labelMd}>Nhận xét chi tiết</Text>
              <TextInput
                value={comment}
                onChangeText={(v) => setComment(v.slice(0, MAX))}
                maxLength={MAX}
                multiline
                placeholder="Chia sẻ cảm nhận về chất vải, phom dáng và độ mới của sản phẩm..."
                placeholderTextColor={ed.outline}
                style={sty.textarea}
              />
              <Text style={[sty.labelSm, { textAlign: 'right' }]}>{comment.length}/{MAX}</Text>
            </View>
          ) : null}

          <View style={sty.ecoBox}>
            <Leaf size={18} color={ed.tertiary} strokeWidth={2} style={{ marginTop: 1 }} />
            <Text style={sty.ecoText}>
              {existing
                ? 'Cảm ơn bạn! Đánh giá hiện trên trang shop với tên rút gọn, giúp cộng đồng REWORE mua sắm an tâm hơn.'
                : 'Đánh giá hiện công khai trên trang shop với tên rút gọn của bạn, giúp cộng đồng REWORE mua sắm an tâm hơn.'}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[sty.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
        {canReview ? (
          <TouchableOpacity style={[sty.primaryBtn, submitting && { opacity: 0.7 }]} onPress={submit} disabled={submitting} activeOpacity={0.9}>
            {submitting ? <ActivityIndicator color="#fff" /> : <Text style={sty.primaryBtnText}>Gửi đánh giá</Text>}
          </TouchableOpacity>
        ) : existing ? (
          <TouchableOpacity style={sty.primaryBtn} onPress={() => router.push({ pathname: '/shops/[sellerId]', params: { sellerId: order.sellerId } })} activeOpacity={0.9}>
            <Text style={sty.primaryBtnText}>Xem trang shop</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={sty.primaryBtn} onPress={() => router.back()} activeOpacity={0.9}>
            <Text style={sty.primaryBtnText}>Quay lại đơn hàng</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 10,
    backgroundColor: ed.surfaceLow,
    shadowColor: '#231A11',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 10,
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: fonts.serif, fontSize: 22, color: ed.onSurface },

  card: { backgroundColor: ed.card, borderRadius: 18, padding: 16, ...edShadow },
  cardTitle: { fontFamily: fonts.serifSemi, fontSize: 22, color: ed.onSurface },
  shopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingBottom: 12, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(219,193,185,0.4)' },
  statusChip: { backgroundColor: ed.surfaceContainer, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 2 },
  statusChipText: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant },
  thumb: { width: 80, height: 96, borderRadius: 12 },
  brand: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1, color: ed.onSurfaceVariant },
  itemTitle: { fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 21, color: ed.onSurface, marginTop: 2 },
  itemPrice: { fontFamily: fonts.serifSemi, fontSize: 22, color: ed.primary, marginTop: 6 },

  ratingLabel: { fontFamily: fonts.semi, fontSize: 14, color: ed.primary, letterSpacing: 0.5, marginTop: 10 },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, borderWidth: 1, borderColor: ed.outlineVariant, backgroundColor: ed.card },
  tagOn: { backgroundColor: ed.primaryFixed, borderColor: 'rgba(151,66,38,0.2)' },
  tagText: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant },
  tagTextOn: { color: ed.onPrimaryFixedVariant },
  textarea: { minHeight: 110, borderRadius: 12, borderWidth: 1, borderColor: ed.outlineVariant, backgroundColor: ed.surface, padding: 14, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: ed.onSurface, textAlignVertical: 'top' },

  infoBox: { backgroundColor: '#FFF2DE', borderRadius: 16, borderWidth: 1, borderColor: '#F3CCA0', padding: 14 },
  infoText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 20, color: '#8B4C09' },
  ecoBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: 'rgba(218,233,181,0.4)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11 },
  ecoText: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19, color: ed.onTertiaryFixedVariant },

  labelMd: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface, letterSpacing: 0.3, flexShrink: 1 },
  labelSm: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: ed.onSurface },

  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: 'rgba(255,241,232,0.97)', shadowColor: '#231A11', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: -4 }, elevation: 10 },
  primaryBtn: { minHeight: 48, borderRadius: 99, backgroundColor: ed.primary, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { fontFamily: fonts.semi, fontSize: 15, color: '#fff', letterSpacing: 0.3 },
  outlineBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 99, borderWidth: 1, borderColor: ed.outlineVariant },
  outlineBtnText: { fontFamily: fonts.semi, fontSize: 13, color: ed.primary },
});
