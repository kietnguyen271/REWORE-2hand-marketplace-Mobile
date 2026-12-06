import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { notificationsApi, type AppNotification } from '@/api/rewore';
import { EmptyState, LoadingState } from '@/components/StateViews';
import { colors, typography } from '@/components/theme';
import { FadeInUp, PressableScale, softShadow } from '@/components/motion';
import { useToastStore } from '@/stores/toastStore';
import { errorText } from '@/utils/rewore';

const timeAgo = (iso: string) => {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
};

// Link của web -> màn hình trên mobile.
const mobileHref = (link: string | null): Href | null => {
  if (!link) return null;
  if (link.startsWith('/orders/')) return { pathname: '/orders/[id]', params: { id: link.split('/')[2] } };
  if (link.startsWith('/profile#orders') || link.startsWith('/orders')) return '/orders';
  if (link.includes('wallet')) return '/wallet';
  if (link.startsWith('/seller/orders')) return '/seller/orders';
  if (link.startsWith('/seller/inventory')) return '/seller/products';
  return null;
};

export function NotificationsScreen() {
  const show = useToastStore((state) => state.show);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await notificationsApi.list();
      setItems(res.data);
      setUnread(res.unread);
    } catch (err) {
      show(errorText(err, 'Không tải được thông báo.'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [show]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const open = (item: AppNotification) => {
    if (!item.readAt) {
      setItems((list) => list.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)));
      setUnread((n) => Math.max(0, n - 1));
      void notificationsApi.read(item.id).catch(() => undefined);
    }
    const href = mobileHref(item.link);
    if (href) router.push(href);
  };

  const readAll = async () => {
    setItems((list) => list.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    setUnread(0);
    await notificationsApi.readAll().catch(() => undefined);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.back}>‹</Text>
          </Pressable>
          <Text style={styles.title}>Thông báo</Text>
          {unread > 0 ? (
            <Pressable onPress={readAll}>
              <Text style={styles.readAll}>Đọc tất cả</Text>
            </Pressable>
          ) : null}
        </View>
        {loading ? (
          <LoadingState />
        ) : items.length === 0 ? (
          <EmptyState title="Chưa có thông báo" body="Đơn hàng, ví và duyệt sản phẩm sẽ báo ở đây." />
        ) : (
          items.map((item, i) => (
            <FadeInUp key={item.id} index={i}>
            <PressableScale style={[styles.row, !item.readAt && styles.unread]} onPress={() => open(item)}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
                <Text style={styles.time}>{timeAgo(item.createdAt)}</Text>
              </View>
              {!item.readAt ? <View style={styles.dot} /> : null}
            </PressableScale>
            </FadeInUp>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: 18, gap: 10, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { fontSize: 34, color: colors.ink, lineHeight: 36 },
  title: { fontFamily: typography.heading, fontSize: 28, color: colors.ink, flex: 1 },
  readAll: { color: colors.terracotta, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 20, padding: 14, ...softShadow },
  unread: { backgroundColor: '#FFF6EA' },
  itemTitle: { color: colors.ink, fontWeight: '800' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  time: { color: colors.muted, fontSize: 11 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.terracotta },
});
