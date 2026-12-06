import { useCallback, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { conversationsApi, type ConversationSummary } from '@/api/rewore';
import { EmptyState, LoadingState } from '@/components/StateViews';
import { colors, typography } from '@/components/theme';
import { FadeInUp, PressableScale, softShadow } from '@/components/motion';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl } from '@/utils/rewore';

const timeAgo = (iso: string) => {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ`;
  return `${Math.floor(hours / 24)} ngày`;
};

/** Hộp thư: các cuộc trò chuyện với shop / người mua. */
export function ChatListScreen() {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.terracotta} />}
      >
        <Text style={styles.title}>Tin nhắn</Text>
        {!user ? (
          <EmptyState title="Đăng nhập để nhắn tin" body="Trò chuyện trực tiếp với shop về món đồ bạn quan tâm." />
        ) : loading ? (
          <LoadingState />
        ) : items.length === 0 ? (
          <EmptyState title="Chưa có cuộc trò chuyện" body='Bấm "Nhắn shop" ở trang sản phẩm để bắt đầu.' />
        ) : (
          items.map((item, i) => {
            const avatar = imageUrl(item.product?.images?.[0]) ?? imageUrl(item.otherUser.avatar);
            return (
              <FadeInUp key={item.id} index={i}>
              <PressableScale style={styles.row} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}>
                {avatar ? <Image source={{ uri: avatar }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback]}><Text style={styles.initial}>{item.otherUser.name.slice(0, 1).toUpperCase()}</Text></View>}
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.line}>
                    <Text style={[styles.name, item.unread > 0 && styles.bold]} numberOfLines={1}>
                      {item.otherUser.name}
                    </Text>
                    <Text style={styles.time}>{timeAgo(item.lastMessageAt)}</Text>
                  </View>
                  {item.product ? <Text style={styles.product} numberOfLines={1}>{item.product.title}</Text> : null}
                  <Text style={[styles.preview, item.unread > 0 && styles.bold]} numberOfLines={1}>
                    {item.lastMessage?.body ?? 'Bắt đầu cuộc trò chuyện'}
                  </Text>
                </View>
                {item.unread > 0 ? (
                  <View style={styles.unread}>
                    <Text style={styles.unreadText}>{item.unread > 9 ? '9+' : item.unread}</Text>
                  </View>
                ) : null}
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
  content: { padding: 18, gap: 10, paddingBottom: 40 },
  title: { fontFamily: typography.heading, fontSize: 30, color: colors.ink, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 20, padding: 12, ...softShadow },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.ivory },
  avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFDBD0' },
  initial: { color: colors.terracotta, fontWeight: '900', fontSize: 18 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  name: { color: colors.ink, fontWeight: '600', flex: 1 },
  bold: { fontWeight: '900', color: colors.ink },
  time: { color: colors.muted, fontSize: 11 },
  product: { color: colors.terracotta, fontSize: 12 },
  preview: { color: colors.muted, fontSize: 13 },
  unread: { backgroundColor: colors.terracotta, borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  unreadText: { color: '#fff', fontSize: 11, fontWeight: '800' },
});
