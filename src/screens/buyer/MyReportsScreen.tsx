import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, Ban, CheckCircle2, Flag, Hourglass, Package, ReceiptText, UserRound } from 'lucide-react-native';
import { reportsApi, sellerDisplayName, type SellerReport } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { dateTime, errorText } from '@/utils/rewore';

// Nhãn giống tab "Báo cáo của tôi" bên web.
const STATUS_UI: Record<string, { label: string; bg: string; fg: string; icon: typeof Flag }> = {
  OPEN: { label: 'Đang xử lý', bg: '#FFF1E0', fg: '#7B4A10', icon: Hourglass },
  RESOLVED: { label: 'Đã xử lý', bg: '#E7EFD9', fg: '#3D4A22', icon: CheckCircle2 },
  DISMISSED: { label: 'Đã bỏ qua', bg: ed.surfaceVariant, fg: ed.onSurfaceVariant, icon: Ban },
};
const ACTION_LABEL: Record<string, string> = { WARN: 'Cảnh cáo người bán', SUSPEND: 'Tạm khoá người bán', DISMISS: 'Không vi phạm' };
const TARGET_LABEL: Record<string, string> = { USER: 'Người dùng', PRODUCT: 'Sản phẩm', ORDER: 'Đơn hàng' };
const TARGET_ICON: Record<string, typeof Flag> = { USER: UserRound, PRODUCT: Package, ORDER: ReceiptText };

type Filter = 'ALL' | 'OPEN' | 'RESOLVED' | 'DISMISSED';

export function MyReportsScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const [reports, setReports] = useState<SellerReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');

  const load = useCallback(async () => {
    try {
      const res = await reportsApi.mine({ limit: 50 });
      setReports(res.data);
      setError('');
    } catch (err) {
      setError(errorText(err, 'Không tải được báo cáo.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (user) void load();
    }, [load, user])
  );

  const count = (s: Filter) => (s === 'ALL' ? reports.length : reports.filter((r) => r.status === s).length);
  const filters: { id: Filter; label: string }[] = [
    { id: 'ALL', label: 'Tất cả' },
    { id: 'OPEN', label: 'Đang xử lý' },
    { id: 'RESOLVED', label: 'Đã xử lý' },
    { id: 'DISMISSED', label: 'Đã bỏ qua' },
  ];
  const visible = filter === 'ALL' ? reports : reports.filter((r) => r.status === filter);

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />
      <View style={[sty.header, { paddingTop: insets.top + 6 }]}>
        <TouchableOpacity style={sty.iconBtn} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))} accessibilityLabel="Quay lại">
          <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={sty.title}>Khiếu nại của tôi</Text>
        <View style={sty.iconBtn} />
      </View>
      <Text style={sty.sub}>Theo dõi các khiếu nại bạn đã gửi và kết quả xử lý từ đội ngũ REWORE.</Text>

      <View style={sty.filters}>
        {filters.map((f) => (
          <TouchableOpacity key={f.id} style={[sty.chip, filter === f.id && sty.chipOn]} onPress={() => setFilter(f.id)}>
            <Text style={[sty.chipText, filter === f.id && sty.chipTextOn]}>
              {f.label}
              {count(f.id) ? ` (${count(f.id)})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 12 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={ed.primary} />}
          ListEmptyComponent={
            <View style={sty.empty}>
              <Flag size={40} color={ed.outlineVariant} strokeWidth={1.5} />
              <Text style={sty.emptyTitle}>{error || 'Chưa có báo cáo nào'}</Text>
              {!error ? <Text style={sty.emptySub}>Gặp vấn đề với đơn hàng? Mở Đơn hàng của tôi và bấm Khiếu nại trên đơn đó.</Text> : null}
              {!error ? (
                <TouchableOpacity style={sty.primaryBtn} onPress={() => router.push('/orders')}>
                  <Text style={sty.primaryText}>Đơn hàng của tôi</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          }
          renderItem={({ item }) => <ReportCard report={item} />}
        />
      )}
    </View>
  );
}

function ReportCard({ report }: { report: SellerReport }) {
  const status = STATUS_UI[report.status] ?? STATUS_UI.OPEN;
  const StatusIcon = status.icon;
  const target = report.targetType ?? 'USER';
  const TargetIcon = TARGET_ICON[target] ?? Flag;
  const open =
    report.targetId && target === 'ORDER'
      ? () => router.push({ pathname: '/orders/[id]', params: { id: report.targetId! } })
      : report.targetId && target === 'PRODUCT'
        ? () => router.push({ pathname: '/products/[id]', params: { id: report.targetId! } })
        : null;

  return (
    <View style={sty.card}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TargetIcon size={14} color={ed.outline} strokeWidth={2} />
            <Text style={sty.meta}>{TARGET_LABEL[target]?.toUpperCase()} · {dateTime(report.createdAt)}</Text>
          </View>
          <Text style={sty.reason}>{report.reason}</Text>
        </View>
        <View style={[sty.status, { backgroundColor: status.bg }]}>
          <StatusIcon size={13} color={status.fg} strokeWidth={2.2} />
          <Text style={[sty.statusText, { color: status.fg }]}>{status.label}</Text>
        </View>
      </View>
      {report.description ? <Text style={sty.desc}>{report.description}</Text> : null}
      {report.seller ? <Text style={sty.meta}>Người bán: {sellerDisplayName(report.seller)}</Text> : null}
      {open ? (
        <TouchableOpacity style={sty.link} onPress={open}>
          <Text style={sty.linkText}>Xem {TARGET_LABEL[target]?.toLowerCase()}</Text>
          <ArrowRight size={14} color={ed.primary} strokeWidth={2.2} />
        </TouchableOpacity>
      ) : null}
      {report.status !== 'OPEN' && (report.resolutionAction || report.resolutionNote) ? (
        <View style={sty.resolution}>
          {report.resolutionAction ? <Text style={sty.resolutionTitle}>Kết quả: {ACTION_LABEL[report.resolutionAction] ?? report.resolutionAction}</Text> : null}
          {report.resolutionNote ? <Text style={sty.desc}>{report.resolutionNote}</Text> : null}
          <Text style={sty.meta}>Cập nhật: {dateTime(report.updatedAt)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 2 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface },
  sub: { fontFamily: fonts.body, fontSize: 13, color: ed.outline, textAlign: 'center', paddingHorizontal: 28, marginBottom: 10 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
  chip: { borderRadius: 99, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: ed.card, borderWidth: 1, borderColor: ed.outlineVariant },
  chipOn: { backgroundColor: ed.primary, borderColor: ed.primary },
  chipText: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.onSurfaceVariant },
  chipTextOn: { color: '#fff' },
  card: { backgroundColor: ed.card, borderRadius: 16, padding: 16, gap: 8, ...edShadow },
  meta: { fontFamily: fonts.medium, fontSize: 11.5, color: ed.outline },
  reason: { fontFamily: fonts.semi, fontSize: 15, color: ed.onSurface, lineHeight: 21 },
  desc: { fontFamily: fonts.body, fontSize: 13.5, color: ed.onSurfaceVariant, lineHeight: 19 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  statusText: { fontFamily: fonts.semi, fontSize: 11.5 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 2 },
  linkText: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.primary },
  resolution: { backgroundColor: ed.surface, borderRadius: 12, borderWidth: 1, borderColor: ed.outlineVariant, padding: 12, gap: 4 },
  resolutionTitle: { fontFamily: fonts.semi, fontSize: 13.5, color: ed.tertiary },
  empty: { alignItems: 'center', gap: 10, paddingTop: 50, paddingHorizontal: 28 },
  emptyTitle: { fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface, textAlign: 'center' },
  emptySub: { fontFamily: fonts.body, fontSize: 13.5, color: ed.outline, textAlign: 'center', lineHeight: 19 },
  primaryBtn: { backgroundColor: ed.primary, borderRadius: 99, paddingHorizontal: 20, paddingVertical: 12, marginTop: 6 },
  primaryText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
});
