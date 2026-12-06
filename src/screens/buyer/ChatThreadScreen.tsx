import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { conversationsApi, type ChatMessage, type ConversationDetail } from '@/api/rewore';
import { LoadingState } from '@/components/StateViews';
import { colors } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';

const timeOnly = (iso: string) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/** Màn nhắn tin của một cuộc trò chuyện; tự lấy tin mới mỗi 4 giây. */
export function ChatThreadScreen({ id }: { id: string }) {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const [detail, setDetail] = useState<ConversationDetail['conversation'] | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const lastAt = useRef<string | undefined>(undefined);

  const fetchMessages = useCallback(
    async (incremental: boolean) => {
      try {
        const res = await conversationsApi.messages(id, incremental ? lastAt.current : undefined);
        setDetail(res.data.conversation);
        const incoming = res.data.messages;
        if (incoming.length) {
          lastAt.current = incoming[incoming.length - 1].createdAt;
          setMessages((prev) => {
            if (!incremental) return incoming;
            const ids = new Set(prev.map((m) => m.id));
            return [...prev, ...incoming.filter((m) => !ids.has(m.id))];
          });
        }
      } catch (err) {
        if (!incremental) show(errorText(err, 'Không tải được tin nhắn.'), 'error');
      } finally {
        setLoading(false);
      }
    },
    [id, show]
  );

  useEffect(() => {
    void fetchMessages(false);
    const timer = setInterval(() => void fetchMessages(true), 4000);
    return () => clearInterval(timer);
  }, [fetchMessages]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const res = await conversationsApi.send(id, body);
      setText('');
      setMessages((prev) => [...prev, res.data]);
      lastAt.current = res.data.createdAt;
    } catch (err) {
      show(errorText(err, 'Không gửi được tin nhắn.'), 'error');
    } finally {
      setSending(false);
    }
  };

  const product = detail?.product;
  const cover = imageUrl(product?.images?.[0]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <Text style={styles.name} numberOfLines={1}>
          {detail?.otherUser.name ?? 'Tin nhắn'}
        </Text>
      </View>
      {product ? (
        <Pressable style={styles.product} onPress={() => router.push(`/products/${product.id}`)}>
          {cover ? <Image source={{ uri: cover }} style={styles.thumb} /> : <View style={styles.thumb} />}
          <View style={{ flex: 1 }}>
            <Text style={styles.productTitle} numberOfLines={1}>
              {product.title}
            </Text>
            <Text style={styles.productPrice}>{vnd(product.price)}</Text>
          </View>
        </Pressable>
      ) : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {loading ? (
          <LoadingState />
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            renderItem={({ item }) => {
              const mine = item.senderId === user?.id;
              return (
                <View style={[styles.bubbleWrap, mine && styles.mineWrap]}>
                  <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                    <Text style={[styles.body, mine && styles.bodyMine]}>{item.body}</Text>
                    <Text style={[styles.time, mine && styles.timeMine]}>{timeOnly(item.createdAt)}</Text>
                  </View>
                </View>
              );
            }}
          />
        )}
        <View style={styles.composer}>
          <TextInput value={text} onChangeText={setText} placeholder="Nhập tin nhắn..." placeholderTextColor="#A79A90" style={styles.input} multiline />
          <Pressable onPress={send} disabled={sending || !text.trim()} style={[styles.send, (sending || !text.trim()) && { opacity: 0.5 }]}>
            <Text style={styles.sendText}>Gửi</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  back: { fontSize: 32, color: colors.ink, lineHeight: 34 },
  name: { fontSize: 17, fontWeight: '800', color: colors.ink, flex: 1 },
  product: { flexDirection: 'row', alignItems: 'center', gap: 10, margin: 12, padding: 10, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  thumb: { width: 44, height: 44, borderRadius: 10, backgroundColor: colors.ivory },
  productTitle: { color: colors.ink, fontWeight: '700' },
  productPrice: { color: colors.terracottaDark, fontWeight: '800', fontSize: 13 },
  list: { padding: 12, gap: 6 },
  bubbleWrap: { flexDirection: 'row' },
  mineWrap: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '78%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  mine: { backgroundColor: colors.terracotta, borderBottomRightRadius: 4 },
  theirs: { backgroundColor: colors.card, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.line },
  body: { color: colors.ink, lineHeight: 20 },
  bodyMine: { color: '#fff' },
  time: { color: colors.muted, fontSize: 10, marginTop: 2, alignSelf: 'flex-end' },
  timeMine: { color: '#FFE3D8' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.paper },
  input: { flex: 1, minHeight: 42, maxHeight: 110, borderRadius: 21, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 10, color: colors.ink, backgroundColor: '#fff' },
  send: { backgroundColor: colors.terracotta, borderRadius: 21, paddingHorizontal: 16, height: 42, justifyContent: 'center' },
  sendText: { color: '#fff', fontWeight: '800' },
});
