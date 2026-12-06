import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ordersApi, type Order, type OrderPaymentInfo } from '@/api/rewore';
import { ed } from '@/components/editorial';
import { fonts } from '@/components/theme';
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
        <TouchableOpacity style={[styles.btn, busy && { opacity: 0.7 }]} onPress={markPaid} disabled={busy} activeOpacity={0.9}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Tôi đã chuyển khoản</Text>}
        </TouchableOpacity>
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
  wrap: { gap: 12 },
  lead: { fontFamily: fonts.body, fontSize: 14, color: ed.onSurface, lineHeight: 21 },
  bold: { fontFamily: fonts.bold },
  qr: { width: 220, height: 260, alignSelf: 'center', backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: ed.outlineVariant },
  rows: { gap: 8, backgroundColor: ed.surfaceLow, borderRadius: 14, padding: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  rowLabel: { fontFamily: fonts.medium, color: ed.onSurfaceVariant, fontSize: 13 },
  rowValueWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  rowValue: { fontFamily: fonts.semi, color: ed.onSurface, fontSize: 14, flexShrink: 1, textAlign: 'right' },
  strong: { fontFamily: fonts.serif, color: ed.primary, fontSize: 16 },
  mono: { fontFamily: 'monospace' },
  copy: { fontFamily: fonts.bold, color: ed.primary, fontSize: 12 },
  btn: { minHeight: 48, borderRadius: 99, backgroundColor: ed.primary, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.semi, fontSize: 15, color: '#fff' },
  done: { fontFamily: fonts.semi, color: ed.tertiary, lineHeight: 20 },
  muted: { fontFamily: fonts.body, color: ed.outline, fontSize: 12, lineHeight: 18 },
  error: { fontFamily: fonts.medium, color: ed.error },
});
