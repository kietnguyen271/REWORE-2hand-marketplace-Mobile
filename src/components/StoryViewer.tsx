import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { storiesApi, type StoryGroup } from '@/api/stories';
import { colors } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { imageUrl, vnd } from '@/utils/rewore';

const DURATION = 5000;

/** Xem tin (story) của một shop: tự chuyển sau 5 giây, chạm trái/phải để lùi/tiến. */
export function StoryViewer({ group, onClose }: { group: StoryGroup | null; onClose: () => void }) {
  if (!group) return null;
  return <Viewer key={group.authorId} group={group} onClose={onClose} />;
}

function Viewer({ group, onClose }: { group: StoryGroup; onClose: () => void }) {
  const user = useAuthStore((state) => state.user);
  const [index, setIndex] = useState(0);
  const story = group.stories[index];

  useEffect(() => {
    if (user && story && !story.viewedByMe) void storiesApi.view(story.id).catch(() => undefined);
    const timer = setTimeout(() => {
      if (index < group.stories.length - 1) setIndex(index + 1);
      else onClose();
    }, DURATION);
    return () => clearTimeout(timer);
  }, [index, story, group.stories.length, onClose, user]);

  if (!story) return null;
  const media = imageUrl(story.mediaUrl) ?? imageUrl(story.product?.images?.[0]);
  const openTarget = () => {
    onClose();
    if (story.auctionId) router.push({ pathname: '/auctions/[id]', params: { id: story.auctionId } });
    else if (story.productId) router.push({ pathname: '/products/[id]', params: { id: story.productId } });
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.progress}>
          {group.stories.map((s, i) => (
            <View key={s.id} style={[styles.bar, i <= index && styles.barDone]} />
          ))}
        </View>
        <View style={styles.header}>
          <Text style={styles.author}>{group.author.shopName ?? group.author.name}</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.close}>✕</Text>
          </Pressable>
        </View>
        <View style={styles.stage}>
          {media ? <Image source={{ uri: media }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
          <Pressable style={styles.left} onPress={() => setIndex(Math.max(0, index - 1))} />
          <Pressable style={styles.right} onPress={() => (index < group.stories.length - 1 ? setIndex(index + 1) : onClose())} />
        </View>
        <View style={styles.footer}>
          {story.caption ? <Text style={styles.caption}>{story.caption}</Text> : null}
          {story.sublabel ? <Text style={styles.sub}>{story.sublabel}</Text> : null}
          {story.productId || story.auctionId ? (
            <Pressable style={styles.cta} onPress={openTarget}>
              <Text style={styles.ctaText}>
                {story.ctaText ?? (story.auctionId ? 'Vào phiên đấu giá' : 'Xem món')}
                {story.product ? ` · ${vnd(story.product.price)}` : ''}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111' },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingTop: 8 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)' },
  barDone: { backgroundColor: '#fff' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10 },
  author: { color: '#fff', fontWeight: '800' },
  close: { color: '#fff', fontSize: 22 },
  stage: { flex: 1, flexDirection: 'row' },
  left: { flex: 1 },
  right: { flex: 2 },
  footer: { padding: 16, gap: 6 },
  caption: { color: '#fff', fontSize: 18, fontWeight: '700' },
  sub: { color: '#ddd' },
  cta: { backgroundColor: colors.terracotta, borderRadius: 999, paddingVertical: 12, alignItems: 'center', marginTop: 6 },
  ctaText: { color: '#fff', fontWeight: '800' },
});
