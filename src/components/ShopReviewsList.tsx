import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Star } from 'lucide-react-native';
import { usersApi, type ShopReviews } from '@/api/rewore';
import { ed, edShadow, timeAgo } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { splitReviewComment } from '@/screens/buyer/ReviewScreen';

/** Điểm trung bình + nhận xét mới nhất của một shop (từ đánh giá đơn hoàn tất). */
export function ShopReviewsList({ sellerId }: { sellerId: string }) {
  const [data, setData] = useState<ShopReviews | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    usersApi
      .reviews(sellerId, 20)
      .then((res) => setData(res.data))
      .catch(() => setError(true));
  }, [sellerId]);

  if (error) return <Text style={sty.muted}>Không tải được đánh giá.</Text>;
  if (!data) return <ActivityIndicator color={ed.primary} style={{ marginTop: 20 }} />;
  if (data.count === 0) {
    return (
      <View style={[sty.card, { alignItems: 'center', gap: 6, paddingVertical: 24 }]}>
        <Text style={sty.title}>Chưa có đánh giá</Text>
        <Text style={[sty.muted, { textAlign: 'center' }]}>Đánh giá của shop sẽ hiện sau khi người mua nhận hàng và hoàn tất đơn.</Text>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={[sty.card, { flexDirection: 'row', alignItems: 'center', gap: 16 }]}>
        <Text style={sty.avg}>{data.average.toFixed(1)}</Text>
        <View style={{ gap: 4 }}>
          <Stars value={Math.round(data.average)} size={18} />
          <Text style={sty.muted}>{data.count} đánh giá</Text>
        </View>
      </View>
      {data.items.map((r) => {
        const { tags, text } = splitReviewComment(r.comment);
        return (
          <View key={r.id} style={[sty.card, { gap: 8 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={sty.name}>{r.reviewerName}</Text>
              <Text style={sty.muted}>{timeAgo(r.createdAt)}</Text>
            </View>
            <Stars value={r.rating} size={14} />
            {tags.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {tags.map((t) => (
                  <View key={t} style={sty.tag}>
                    <Text style={sty.tagText}>{t}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {text ? <Text style={sty.body}>{text}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

function Stars({ value, size }: { value: number; size: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} color={n <= value ? ed.primaryContainer : ed.outlineVariant} fill={n <= value ? ed.primaryContainer : 'transparent'} strokeWidth={1.6} />
      ))}
    </View>
  );
}

const sty = StyleSheet.create({
  card: { backgroundColor: ed.card, borderRadius: 18, padding: 16, ...edShadow },
  avg: { fontFamily: fonts.serif, fontSize: 40, color: ed.primary },
  title: { fontFamily: fonts.serifSemi, fontSize: 18, color: ed.onSurface },
  name: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
  muted: { fontFamily: fonts.medium, fontSize: 12.5, color: ed.onSurfaceVariant },
  body: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: ed.onSurface },
  tag: { backgroundColor: ed.primaryFixed, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3 },
  tagText: { fontFamily: fonts.medium, fontSize: 11.5, color: ed.onPrimaryFixedVariant },
});
