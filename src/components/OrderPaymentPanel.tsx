import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ordersApi, type Order, type OrderPaymentInfo } from '@/api/rewore';
import { AppButton } from '@/components/AppButton';
import { colors } from '@/components/theme';
import { copyText, errorText, vnd } from '@/utils/rewore';

/** Người mua chuyển khoản thẳng cho người bán: mã VietQR của shop + nút "Tôi đã chuyển khoản". */
export function OrderPaymentPanel({ order, onChanged }: { order: Order; onChanged?: (order: Order) => void }) {
  const [info, setInfo] = useState<OrderPaymentInfo | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [markedAt, setMarkedAt] = useState<string | null>(order.buyerMarkedPaidAt ?? null);

  useEffect(() => {
    let alive = true;
    ordersApi
      .paymentInfoFor(order.id)
      .then((res) => alive && setInfo(res.data))
      .catch((err) => alive && setError(errorText(err, 'Không tải được thông tin thanh toán.')));
    return () => {
      alive = false;
    };
  }, [order.id]);

  const markPaid = async () => {
    setBusy(true);
    try {
      const res = await ordersApi.buyerPaid(order.id);
      setMarkedAt(res.data.buyerMarkedPaidAt ?? new Date().toISOString());
      onChanged?.(res.data);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (error && !info) return <Text style={styles.error}>{error}</Text>;
  if (!info) return <Text style={styles.muted}>Đang tải mã thanh toán...</Text>;

  return (
    <View style={styles.wrap}>
      <Text style={styles.lead}>
        Chuyển khoản trực tiếp cho <Text style={styles.bold}>{info.shopName}</Text>. Quét mã bằng app ngân hàng, số tiền và nội dung đã điền sẵn.
      </Text>
      {info.qrUrl ? <Image source={{ uri: info.qrUrl }} style={styles.qr} resizeMode="contain" /> : null}
      <View style={styles.rows}>
        <Row label="Ngân hàng" value={info.bankName || '—'} />
        <Row label="Số tài khoản" value={info.accountNumber || '—'} onCopy={info.accountNumber ? () => copyText(info.accountNumber, 'Đã chép số tài khoản') : undefined} />
        <Row label="Chủ tài khoản" value={info.accountName || '—'} />
        <Row label="Số tiền" value={vnd(info.amount)} strong />
        <Row label="Nội dung" value={info.transferContent} mono onCopy={() => copyText(info.transferContent, 'Đã chép nội dung')} />
      </View>
      {markedAt ? (
        <Text style={styles.done}>Bạn đã báo chuyển khoản. Người bán kiểm tra tài khoản và xác nhận để gửi hàng.</Text>
      ) : (
        <AppButton title="Tôi đã chuyển khoản" onPress={markPaid} loading={busy} />
      )}
      <Text style={styles.muted}>Kiểm tra kỹ tên chủ tài khoản trong app ngân hàng trước khi chuyển.</Text>
    </View>
  );
}

function Row({ label, value, onCopy, strong, mono }: { label: string; value: string; onCopy?: () => void; strong?: boolean; mono?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Pressable onPress={onCopy} disabled={!onCopy} style={styles.rowValueWrap}>
        <Text style={[styles.rowValue, strong && styles.strong, mono && styles.mono]} numberOfLines={1}>
          {value}
        </Text>
        {onCopy ? <Text style={styles.copy}>Sao chép</Text> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  lead: { color: colors.ink, lineHeight: 20 },
  bold: { fontWeight: '800' },
  qr: { width: 220, height: 260, alignSelf: 'center', backgroundColor: '#fff', borderRadius: 12 },
  rows: { gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  rowLabel: { color: colors.muted, fontSize: 13 },
  rowValueWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  rowValue: { color: colors.ink, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  strong: { color: colors.terracottaDark, fontWeight: '900' },
  mono: { fontFamily: 'monospace' },
  copy: { color: colors.terracotta, fontWeight: '700', fontSize: 12 },
  done: { color: colors.sage, fontWeight: '700', lineHeight: 20 },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  error: { color: colors.danger },
});
