/**
 * Tin nhắn — theo bản Stitch: tiêu đề + ô tìm kiếm, tab lọc, thẻ hội thoại có avatar, giờ, chấm chưa đọc,
 * thẻ sản phẩm đang hỏi và tin nhắn cuối (in đậm khi chưa đọc). Dữ liệu thật từ /api/conversations, tự làm mới 15 giây.
 */
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Image, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Headset, MessageCircle, Search, X } from 'lucide-react-native';
import { conversationsApi, type ConversationSummary } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

type Filter = 'all' | 'unread' | 'product' | 'customers' | 'support';

// Hội thoại với admin (kênh hỗ trợ, không gắn sản phẩm).
const isSupport = (c: ConversationSummary) => c.otherUser.role === 'ADMIN';

/** 10:42 hôm nay · Hôm qua · 3 ngày trước · 02/11 */
const timeLabel = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = d.getTime();
  if (t >= startToday) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const days = Math.ceil((startToday - t) / 86400000);
  if (days <= 1) return 'Hôm qua';
  if (days < 7) return `${days} ngày trước`;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export function ChatListScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const res = await conversationsApi.list();
      setItems(res.data);
    } catch (err) {
      show(errorText(err, 'Không tải được tin nhắn.'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [show, user]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => void load(), 15000);
      return () => clearInterval(timer);
    }, [load])
  );

  const unreadCount = items.filter((c) => c.unread > 0).length;
  const hasCustomers = items.some((c) => c.role === 'seller');
  const hasSupport = items.some(isSupport);

  const filters = useMemo(() => {
    const list: { key: Filter; label: string }[] = [
      { key: 'all', label: 'Tất cả' },
      { key: 'unread', label: unreadCount ? `Chưa đọc (${unreadCount})` : 'Chưa đọc' },
      { key: 'product', label: 'Về sản phẩm' },
    ];
    if (hasCustomers) list.push({ key: 'customers', label: 'Khách hỏi shop' });
    if (hasSupport) list.push({ key: 'support', label: 'Hỗ trợ REWORE' });
    return list;
  }, [unreadCount, hasCustomers, hasSupport]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((c) => {
      if (filter === 'unread' && !c.unread) return false;
      if (filter === 'product' && !c.product) return false;
      if (filter === 'customers' && c.role !== 'seller') return false;
      if (filter === 'support' && !isSupport(c)) return false;
      if (!q) return true;
      return [c.otherUser.name, c.product?.title, c.lastMessage?.body].some((v) => v?.toLowerCase().includes(q));
    });
  }, [items, filter, query]);

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />

      {/* Tiêu đề + tìm kiếm + lọc */}
      <View style={[sty.header, { paddingTop: insets.top + 12 }]}>
        <Text style={sty.title}>Tin nhắn</Text>
        {user ? (
          <>
            <View style={sty.searchBox}>
              <Search size={19} color={ed.onSurfaceVariant} strokeWidth={2} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Tìm cuộc trò chuyện, tên shop hoặc sản phẩm..."
                placeholderTextColor="rgba(85,67,61,0.7)"
                style={sty.searchInput}
                returnKeyType="search"
              />
              {query ? (
                <TouchableOpacity onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Xoá tìm kiếm">
                  <X size={17} color={ed.onSurfaceVariant} strokeWidth={2} />
                </TouchableOpacity>
              ) : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 14, paddingBottom: 2 }}>
              {filters.map((f) => {
                const active = f.key === filter;
                return (
                  <TouchableOpacity key={f.key} style={[sty.pill, active && sty.pillActive]} onPress={() => setFilter(f.key)} activeOpacity={0.85}>
                    <Text style={[sty.pillText, active && sty.pillTextActive]}>{f.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingTop: 16, gap: 12, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          user ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
              tintColor={ed.primary}
            />
          ) : undefined
        }
      >
        {!user ? (
          <Empty
            title="Đăng nhập để nhắn tin"
            body="Trò chuyện trực tiếp với shop về món đồ bạn quan tâm."
            action="Đăng nhập"
            onAction={() => router.push('/login')}
          />
        ) : loading ? (
          <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} />
        ) : items.length === 0 ? (
          <Empty title="Chưa có cuộc trò chuyện" body='Bấm "Nhắn tin" ở trang sản phẩm hoặc trang shop để bắt đầu.' action="Khám phá sản phẩm" onAction={() => router.push('/explore')} />
        ) : visible.length === 0 ? (
          <Empty title="Không có cuộc trò chuyện phù hợp" body={query ? 'Thử từ khoá khác nhé.' : 'Các cuộc trò chuyện thuộc mục này sẽ hiện ở đây.'} />
        ) : (
          visible.map((c) => {
            const unread = c.unread > 0;
            const support = isSupport(c);
            const avatar = imageUrl(c.otherUser.avatar);
            const thumb = imageUrl(c.product?.images?.[0]);
            const mine = c.lastMessage?.senderId === user.id;
            const sold = c.product && (c.product.availabilityStatus === 'sold' || c.product.status === 'SOLD');
            return (
              <TouchableOpacity key={c.id} style={sty.card} activeOpacity={0.9} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.id } })}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
                  <View>
                    {avatar ? (
                      <Image source={{ uri: avatar }} style={sty.avatar} />
                    ) : (
                      <View style={[sty.avatar, sty.avatarFallback, support && { backgroundColor: ed.tertiaryFixed }]}>
                        {support ? <Headset size={22} color={ed.onTertiaryFixedVariant} strokeWidth={2} /> : <Text style={sty.initial}>{c.otherUser.name.charAt(0).toUpperCase()}</Text>}
                      </View>
                    )}
                    {unread ? <View style={sty.onlineDot} /> : null}
                  </View>

                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                        <Text style={[sty.name, unread && sty.nameUnread]} numberOfLines={1}>
                          {support ? 'Hỗ trợ REWORE' : c.otherUser.name}
                        </Text>
                        {c.role === 'seller' ? (
                          <View style={sty.roleTag}>
                            <Text style={sty.roleTagText}>Khách</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={[sty.time, unread && { color: ed.primary, fontFamily: fonts.semi }]}>{timeLabel(c.lastMessageAt)}</Text>
                        {unread ? (
                          <View style={sty.badge}>
                            <Text style={sty.badgeText}>Mới</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>

                    {c.product ? (
                      <View style={sty.productTag}>
                        {thumb ? <Image source={{ uri: thumb }} style={sty.productThumb} /> : <View style={[sty.productThumb, { backgroundColor: ed.surfaceContainer }]} />}
                        <Text style={sty.productText} numberOfLines={1}>
                          {c.product.title} · {sold ? 'Đã bán' : vnd(c.product.price)}
                        </Text>
                      </View>
                    ) : null}

                    <Text style={[sty.preview, unread && sty.previewUnread]} numberOfLines={1}>
                      {c.lastMessage ? `${mine ? 'Bạn: ' : ''}${c.lastMessage.body}` : 'Bắt đầu cuộc trò chuyện'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

function Empty({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, gap: 10 }}>
      <View style={sty.emptyIcon}>
        <MessageCircle size={28} color={ed.onSurfaceVariant} strokeWidth={1.8} />
      </View>
      <Text style={sty.emptyTitle}>{title}</Text>
      <Text style={sty.emptyBody}>{body}</Text>
      {action && onAction ? (
        <TouchableOpacity style={sty.emptyBtn} onPress={onAction} activeOpacity={0.9}>
          <Text style={sty.emptyBtnText}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: 'rgba(255,248,245,0.97)',
    shadowColor: '#231A11',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
    zIndex: 10,
  },
  title: { fontFamily: fonts.serif, fontSize: 32, lineHeight: 40, color: ed.onSurface },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, backgroundColor: ed.card, borderRadius: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: ed.outlineVariant, ...edShadow, shadowOpacity: 0.04, elevation: 1 },
  searchInput: { flex: 1, minHeight: 44, fontFamily: fonts.body, fontSize: 14, color: ed.onSurface },
  pill: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 99, backgroundColor: ed.card, borderWidth: 1, borderColor: 'rgba(219,193,185,0.6)' },
  pillActive: { backgroundColor: ed.primary, borderColor: ed.primary },
  pillText: { fontFamily: fonts.semi, fontSize: 13.5, color: ed.onSurfaceVariant, letterSpacing: 0.3 },
  pillTextActive: { color: '#fff' },

  card: { backgroundColor: ed.card, borderRadius: 16, padding: 16, ...edShadow },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: ed.surfaceContainer },
  avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: ed.primaryFixed },
  initial: { fontFamily: fonts.serif, fontSize: 19, color: ed.primary },
  onlineDot: { position: 'absolute', right: -1, bottom: -1, width: 14, height: 14, borderRadius: 7, backgroundColor: ed.primary, borderWidth: 2, borderColor: ed.card },
  name: { fontFamily: fonts.medium, fontSize: 15, color: ed.onSurface, flexShrink: 1 },
  nameUnread: { fontFamily: fonts.bold },
  roleTag: { backgroundColor: ed.secondaryContainer, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 1 },
  roleTagText: { fontFamily: fonts.semi, fontSize: 10.5, color: '#4D463B' },
  time: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 7, backgroundColor: ed.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.bold, fontSize: 10.5, color: '#fff' },
  productTag: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', maxWidth: '100%', marginTop: 8, backgroundColor: ed.surfaceLow, borderRadius: 8, padding: 6, paddingRight: 10 },
  productThumb: { width: 28, height: 28, borderRadius: 4 },
  productText: { fontFamily: fonts.medium, fontSize: 12, color: ed.onSurfaceVariant, flexShrink: 1 },
  preview: { fontFamily: fonts.body, fontSize: 14, color: ed.onSurfaceVariant, marginTop: 8 },
  previewUnread: { fontFamily: fonts.semi, color: ed.onSurface },

  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: ed.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: fonts.serifSemi, fontSize: 18, color: ed.onSurface, textAlign: 'center' },
  emptyBody: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: ed.onSurfaceVariant, textAlign: 'center', maxWidth: 260 },
  emptyBtn: { marginTop: 6, backgroundColor: ed.primary, borderRadius: 99, paddingHorizontal: 22, paddingVertical: 11 },
  emptyBtnText: { fontFamily: fonts.semi, fontSize: 14, color: '#fff' },
});
