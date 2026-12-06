import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { walletApi, type WalletInfo } from '@/api/rewore';
import { colors } from '@/components/theme';
import { copyText, errorText, vnd } from '@/utils/rewore';

type Props = {
  visible: boolean;
  /** Số dư tối thiểu cần có để làm tiếp việc đang dở. */
  required: number;
  reason?: string;
  /** Việc sẽ tự làm tiếp sau khi nạp xong, vd "đăng món", "ra giá". */
  action?: string;
  onClose: () => void;
  onPaid: () => void;
};

/** Thiếu tiền trong ví: hiện QR nạp đúng số còn thiếu, tự phát hiện khi tiền vào rồi làm tiếp. */
export function TopupSheet(props: Props) {
  // Mỗi lần mở là một lần nạp mới: gắn key để trạng thái luôn bắt đầu lại từ đầu.
  if (!props.visible) return null;
  return <TopupSheetInner key={props.required} {...props} />;
}

function TopupSheetInner({ visible, required, reason = 'Số dư ví không đủ.', action = 'tiếp tục', onClose, onPaid }: Props) {
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [balance, setBalance] = useState(0);
  const [error, setError] = useState('');
  const [paid, setPaid] = useState(false);
  const fired = useRef(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const base = await walletApi.get();
        const shortfall = Math.max(required - base.data.balance, 0);
        const amount = Math.max(Math.ceil(shortfall / 1000) * 1000, base.data.minTopup);
        const withQr = await walletApi.get(amount);
        if (!alive) return;
        setBalance(base.data.balance);
        setInfo(withQr.data);
      } catch (err) {
        if (alive) setError(errorText(err, 'Không tải được mã nạp tiền.'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, required]);

  useEffect(() => {
    if (!visible || !info) return;
    const timer = setInterval(async () => {
      try {
        const res = await walletApi.balance();
        setBalance(res.data.balance);
        if (res.data.balance >= required && !fired.current) {
          fired.current = true;
          setPaid(true);
          setTimeout(onPaid, 1200);
        }
      } catch {
        /* thử lại lần sau */
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [visible, info, required, onPaid]);

  const topup = info?.topup;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={paid ? undefined : onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          {paid ? (
            <View style={styles.center}>
              <Text style={styles.check}>✓</Text>
              <Text style={styles.title}>Nạp tiền thành công</Text>
              <Text style={styles.muted}>Đang {action} cho bạn...</Text>
            </View>
          ) : (
            <>
              <View style={styles.header}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Nạp thêm tiền vào ví</Text>
                  <Text style={styles.muted}>{reason}</Text>
                </View>
                <Pressable onPress={onClose} hitSlop={12}>
                  <Text style={styles.close}>✕</Text>
                </Pressable>
              </View>
              {error ? (
                <Text style={styles.error}>{error}</Text>
              ) : !topup ? (
                <ActivityIndicator color={colors.terracotta} style={{ marginVertical: 30 }} />
              ) : !topup.configured ? (
                <Text style={styles.error}>Sàn chưa cấu hình tài khoản nhận tiền. Hãy liên hệ admin.</Text>
              ) : (
                <>
                  <View style={styles.summary}>
                    <Text style={styles.muted}>Số dư {vnd(balance)}</Text>
                    <Text style={styles.muted}>Cần tối thiểu {vnd(required)}</Text>
                  </View>
                  {topup.qrUrl ? <Image source={{ uri: topup.qrUrl }} style={styles.qr} resizeMode="contain" /> : null}
                  <Text style={styles.amount}>{vnd(topup.amount)}</Text>
                  <Text style={styles.muted}>
                    {topup.bankName} · {topup.accountNumber}
                  </Text>
                  <Pressable onPress={() => copyText(topup.transferContent, 'Đã chép nội dung')}>
                    <Text style={styles.memo}>
                      Nội dung: {topup.transferContent} <Text style={styles.copy}>Sao chép</Text>
                    </Text>
                  </Pressable>
                  <Text style={[styles.muted, { textAlign: 'center' }]}>Chuyển khoản xong, hệ thống tự nhận tiền và {action} cho bạn.</Text>
                </>
              )}
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 10, paddingBottom: 34 },
  header: { flexDirection: 'row', gap: 12 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  close: { fontSize: 20, color: colors.muted },
  summary: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.ivory, padding: 12, borderRadius: 14 },
  qr: { width: 220, height: 260, alignSelf: 'center', backgroundColor: '#fff', borderRadius: 12 },
  amount: { textAlign: 'center', fontSize: 24, fontWeight: '900', color: colors.terracottaDark },
  memo: { textAlign: 'center', color: colors.ink, fontWeight: '700' },
  copy: { color: colors.terracotta },
  error: { color: colors.danger, marginVertical: 12 },
  center: { alignItems: 'center', gap: 8, paddingVertical: 24 },
  check: { fontSize: 44, color: colors.sage, fontWeight: '900' },
});
