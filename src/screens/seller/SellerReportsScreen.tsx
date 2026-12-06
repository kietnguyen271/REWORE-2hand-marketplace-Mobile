import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { sellerApi, type SellerSalesReport } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { dateTime, errorText, vnd } from '@/utils/rewore';
import { Card, Notice, SellerStackHeader, k } from './kit';

const RANGES = [3, 6, 12];
const monthLabel = (m: string) => {
  const [y, mo] = m.split('-');
  return mo ? `T${Number(mo)}/${y.slice(2)}` : m;
};

export function SellerReportsScreen() {
  const [months, setMonths] = useState(6);
  const [report, setReport] = useState<SellerSalesReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (m: number) => {
    try {
      const res = await sellerApi.reports(m);
      setReport(res.data);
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
      void load(months);
    }, [load, months])
  );

  const t = report?.totals;
  const maxGross = Math.max(1, ...(report?.monthly ?? []).map((m) => m.gross));

  return (
    <View style={k.root}>
      <SellerStackHeader title="Báo cáo doanh thu" fallback="/seller/more" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(months); }} tintColor={ed.primary} />}
      >
        <View style={s.ranges}>
          {RANGES.map((r) => (
            <TouchableOpacity key={r} style={[s.range, months === r && s.rangeOn]} onPress={() => { setLoading(true); setMonths(r); }}>
              <Text style={[s.rangeText, months === r && { color: '#fff' }]}>{r} tháng</Text>
            </TouchableOpacity>
          ))}
        </View>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {loading && !report ? (
          <ActivityIndicator color={ed.primary} style={{ marginTop: 30 }} />
        ) : report && t ? (
          <>
            <View style={s.grid}>
              <Kpi label="Doanh thu (giá hàng)" value={vnd(t.gross)} sub={`${t.orders} đơn hoàn tất`} />
              <Kpi label={`Phí sàn ${report.feeRate}%`} value={vnd(t.fee)} sub="Đã trừ vào tiền thanh toán" />
              <Kpi label="Tiền bạn nhận" value={vnd(t.net)} sub="Sau khi trừ phí sàn" accent />
              <Kpi label="Chờ sàn chuyển khoản" value={vnd(t.pendingPayout)} sub={`Đã chuyển ${vnd(t.paidOut)}`} />
            </View>

            <Card>
              <Text style={k.sectionTitle}>Theo tháng</Text>
              <View style={s.chart}>
                {report.monthly.map((m) => (
                  <View key={m.month} style={s.barCol}>
                    <Text style={s.barValue} numberOfLines={1}>{m.gross ? `${Math.round(m.gross / 1000)}k` : ''}</Text>
                    <View style={s.barTrack}>
                      <View style={[s.bar, { height: `${Math.max(m.gross ? 4 : 0, (m.gross / maxGross) * 100)}%` }]} />
                    </View>
                    <Text style={s.barLabel}>{monthLabel(m.month)}</Text>
                  </View>
                ))}
              </View>
              {report.monthly.map((m) => (
                <View key={m.month} style={s.row}>
                  <Text style={[k.body, { width: 60 }]}>{monthLabel(m.month)}</Text>
                  <Text style={[k.muted, { flex: 1 }]}>{m.orders} đơn · phí {vnd(m.fee)}</Text>
                  <Text style={s.rowValue}>{vnd(m.net)}</Text>
                </View>
              ))}
            </Card>

            <Card>
              <Text style={k.sectionTitle}>Sản phẩm bán chạy</Text>
              {report.topProducts.length === 0 ? (
                <Text style={k.muted}>Chưa có đơn hoàn tất trong khoảng này.</Text>
              ) : (
                report.topProducts.map((p, i) => (
                  <View key={p.productId} style={s.row}>
                    <Text style={s.rank}>{i + 1}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={k.body} numberOfLines={1}>{p.title}</Text>
                      <Text style={k.muted}>{p.orders} đơn</Text>
                    </View>
                    <Text style={s.rowValue}>{vnd(p.gross)}</Text>
                  </View>
                ))
              )}
            </Card>

            <Card>
              <Text style={k.sectionTitle}>Đối soát tiền thanh toán</Text>
              {report.recentSettled.length === 0 ? (
                <Text style={k.muted}>Chưa có đơn hoàn tất.</Text>
              ) : (
                report.recentSettled.map((o) => (
                  <View key={o.id} style={[s.row, { alignItems: 'flex-start' }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={k.body} numberOfLines={1}>{o.title}</Text>
                      <Text style={k.muted}>{dateTime(o.createdAt)} · giá {vnd(o.totalPrice)} · phí {vnd(o.platformFeeAmount)}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Text style={s.rowValue}>{vnd(o.sellerPayoutAmount)}</Text>
                      <Text style={[k.muted, { color: o.payoutPaidAt ? ed.tertiary : '#7B4A10' }]}>{o.payoutPaidAt ? 'Đã chuyển' : 'Chờ sàn chuyển khoản'}</Text>
                    </View>
                  </View>
                ))
              )}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Kpi({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <View style={[s.kpi, accent && { backgroundColor: ed.primary }]}>
      <Text style={[k.muted, accent && { color: 'rgba(255,255,255,0.85)' }]}>{label}</Text>
      <Text style={[s.kpiValue, accent && { color: '#fff' }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[s.kpiSub, accent && { color: 'rgba(255,255,255,0.8)' }]}>{sub}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  ranges: { flexDirection: 'row', gap: 8, backgroundColor: ed.surfaceLow, borderRadius: 99, padding: 4 },
  range: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 99 },
  rangeOn: { backgroundColor: ed.primary },
  rangeText: { fontFamily: fonts.semi, fontSize: 13, color: ed.onSurfaceVariant },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpi: { width: '48%', flexGrow: 1, backgroundColor: ed.card, borderRadius: 16, padding: 14, gap: 4, ...edShadow },
  kpiValue: { fontFamily: fonts.extra, fontSize: 19, color: ed.onSurface },
  kpiSub: { fontFamily: fonts.body, fontSize: 11.5, color: ed.outline },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 150, gap: 6, marginVertical: 4 },
  barCol: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  barValue: { fontFamily: fonts.medium, fontSize: 9.5, color: ed.outline },
  barTrack: { flex: 1, width: '70%', justifyContent: 'flex-end' },
  bar: { width: '100%', backgroundColor: ed.primaryContainer, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  barLabel: { fontFamily: fonts.medium, fontSize: 10, color: ed.onSurfaceVariant },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: ed.surfaceVariant },
  rowValue: { fontFamily: fonts.bold, fontSize: 13.5, color: ed.onSurface },
  rank: { width: 24, height: 24, borderRadius: 12, textAlign: 'center', lineHeight: 24, backgroundColor: ed.primaryFixed, color: ed.onPrimaryFixedVariant, fontFamily: fonts.bold, fontSize: 12, overflow: 'hidden' },
});
