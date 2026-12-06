import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { CheckCircle2, Copy, X } from 'lucide-react-native';
import { walletApi, type WalletInfo } from '@/api/rewore';
import { ed } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { copyText, errorText, vnd } from '@/utils/rewore';

type Props = {
  visible: boolean;
  /** Số dư khả dụng tối thiểu cần có để làm tiếp việc đang dở. */
  required: number;
  reason?: string;
  /** Việc sẽ tự làm tiếp sau khi nạp xong, vd "đăng món", "ra giá". */
  action?: string;
  onClose: () => void;
  onPaid: () => void;
};

const QUICK_AMOUNTS = [50000, 100000, 200000, 500000];

/**
 * Thiếu tiền trong ví (giống TopupModal bên web): chọn mức → quét VietQR → bấm "Tôi đã chuyển khoản"
 * để gửi Admin duyệt → khi ví đủ tiền thì tự làm tiếp việc đang dở.
 */
export function TopupSheet(props: Props) {
  // Mỗi lần mở là một lần nạp mới: gắn key để trạng thái luôn bắt đầu lại từ đầu.
  if (!props.visible) return null;
  return <TopupSheetInner key={props.required} {...props} />;
}

function TopupSheetInner({ visible, required, reason = 'Số dư ví không đủ.', action = 'tiếp tục', onClose, onPaid }: Props) {
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [available, setAvailable] = useState(0);
  const [selected, setSelected] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ amount: number; transferCode: string; conversationId?: string | null } | null>(null);
  const [paid, setPaid] = useState(false);
  const fired = useRef(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const base = await walletApi.get();
        const avail = base.data.available ?? base.data.balance;
        const shortfall = Math.max(required - avail, 0);
        const amount = Math.max(Math.ceil(shortfall / 1000) * 1000, base.data.minTopup);
        const withQr = await walletApi.get(amount);
        if (!alive) return;
        setAvailable(avail);
        setSelected(amount);
        setInfo(withQr.data);
      } catch (err) {
        if (alive) setError(errorText(err, 'Không tải được mã nạp tiền.'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [visible, required]);

  // Mỗi 3 giây kiểm tra ví; Admin duyệt cộng tiền đủ là tự làm tiếp.
  useEffect(() => {
    if (!visible || !info) return;
    const timer = setInterval(async () => {
      try {
        const res = await walletApi.balance();
        const avail = res.data.available ?? res.data.balance;
        setAvailable(avail);
        if (avail >= required && !fired.current) {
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

  const changeAmount = async (amount: number) => {
    if (!info) return;
    const clamped = Math.max(Math.round(amount), info.minTopup);
    setSelected(clamped);
    setSubmitted(null);
    setError('');
    try {
      const withQr = await walletApi.get(clamped);
      setInfo(withQr.data);
    } catch {
      setError('Không cập nhật được mã QR cho số tiền mới.');
    }
  };

  const reportTransferred = async () => {
    const topup = info?.topup;
    if (!topup || topup.amount <= 0) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await walletApi.requestTopup(topup.amount, note.trim() || undefined);
      setSubmitted({ amount: topup.amount, transferCode: res.data.transferCode, conversationId: res.conversationId ?? info?.adminConversationId ?? null });
    } catch (err) {
      setError(errorText(err, 'Không thể gửi yêu cầu xác nhận nạp tiền.'));
    } finally {
      setSubmitting(false);
    }
  };

  const openAdminChat = (conversationId?: string | null) => {
    onClose();
    if (conversationId) router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    else router.push('/(tabs)/cart');
  };

  const topup = info?.topup;
  const minTopup = info?.minTopup ?? 0;
  const quick = QUICK_AMOUNTS.filter((v) => v >= minTopup);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={paid ? undefined : onClose}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable onPress={() => undefined}>
            <ScrollView style={styles.sheet} contentContainerStyle={{ gap: 10, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
              {paid ? (
                <View style={styles.center}>
                  <CheckCircle2 size={46} color={ed.tertiary} strokeWidth={2} />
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
                    <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityLabel="Đóng">
                      <X size={20} color={ed.outline} />
                    </TouchableOpacity>
                  </View>
                  {!info && !error ? (
                    <ActivityIndicator color={ed.primary} style={{ marginVertical: 30 }} />
                  ) : topup && !topup.configured ? (
                    <Text style={styles.error}>Sàn chưa cấu hình tài khoản nhận tiền. Hãy liên hệ admin.</Text>
                  ) : topup ? (
                    <>
                      <View style={styles.summary}>
                        <Text style={styles.muted}>Khả dụng {vnd(available)}</Text>
                        <Text style={styles.muted}>Cần tối thiểu {vnd(required)}</Text>
                      </View>
                      {quick.length ? (
                        <View style={styles.quickRow}>
                          {quick.map((v) => (
                            <TouchableOpacity key={v} style={[styles.quick, selected === v && styles.quickOn]} onPress={() => void changeAmount(v)}>
                              <Text style={[styles.quickText, selected === v && { color: '#fff' }]}>{vnd(v)}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      ) : null}
                      {topup.qrUrl ? <Image source={{ uri: topup.qrUrl }} style={styles.qr} resizeMode="contain" /> : null}
                      <Text style={styles.amount}>{vnd(topup.amount)}</Text>
                      <View style={styles.infoBox}>
                        <Row label="Ngân hàng" value={topup.bankName} />
                        <Row label="Số tài khoản" value={topup.accountNumber} onCopy={() => void copyText(topup.accountNumber, 'Đã chép số tài khoản')} />
                        <Row label="Chủ tài khoản" value={topup.accountName} />
                        <Row label="Nội dung" value={topup.transferContent} accent onCopy={() => void copyText(topup.transferContent, 'Đã chép nội dung')} />
                      </View>
                      {error ? <Text style={styles.error}>{error}</Text> : null}
                      {submitted ? (
                        <View style={styles.submitted}>
                          <Text style={styles.submittedTitle}>Đã gửi xác nhận nạp {vnd(submitted.amount)} cho Admin</Text>
                          <Text style={styles.submittedText}>Mã CK {submitted.transferCode}. Khi Admin duyệt, cửa sổ này tự {action} cho bạn.</Text>
                          <View style={{ flexDirection: 'row', gap: 10 }}>
                            <TouchableOpacity style={[styles.primary, { flex: 1, backgroundColor: '#5C4106' }]} onPress={() => openAdminChat(submitted.conversationId)}>
                              <Text style={styles.primaryText}>Mở chat với Admin</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.secondary, { flex: 1 }]} onPress={onClose}>
                              <Text style={styles.secondaryText}>Đóng tạm</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      ) : (
                        <>
                          <TextInput value={note} onChangeText={setNote} maxLength={200} placeholder="Ghi chú chuyển khoản (tuỳ chọn)" placeholderTextColor={ed.outline} style={styles.input} />
                          <TouchableOpacity style={[styles.primary, submitting && { opacity: 0.6 }]} disabled={submitting} onPress={() => void reportTransferred()}>
                            {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Tôi đã chuyển khoản</Text>}
                          </TouchableOpacity>
                          <Text style={[styles.muted, { textAlign: 'center' }]}>Quét QR, chuyển đúng nội dung rồi bấm nút trên để gửi Admin duyệt.</Text>
                        </>
                      )}
                    </>
                  ) : (
                    <Text style={styles.error}>{error}</Text>
                  )}
                </>
              )}
            </ScrollView>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

function Row({ label, value, accent, onCopy }: { label: string; value: string; accent?: boolean; onCopy?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
      <Text style={styles.muted}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        <Text style={[styles.value, accent && { color: ed.primary }]} numberOfLines={1}>{value}</Text>
        {onCopy ? (
          <TouchableOpacity onPress={onCopy} hitSlop={8} accessibilityLabel={`Chép ${label.toLowerCase()}`}>
            <Copy size={14} color={ed.primary} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: 640 },
  header: { flexDirection: 'row', gap: 12 },
  title: { fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface },
  muted: { fontFamily: fonts.body, color: ed.outline, fontSize: 12.5, lineHeight: 18 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: ed.surface, padding: 12, borderRadius: 14 },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quick: { borderRadius: 12, borderWidth: 1.5, borderColor: ed.surfaceVariant, paddingHorizontal: 12, paddingVertical: 8 },
  quickOn: { backgroundColor: ed.primary, borderColor: ed.primary },
  quickText: { fontFamily: fonts.bold, fontSize: 12.5, color: ed.onSurface },
  qr: { width: 210, height: 250, alignSelf: 'center', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: ed.surfaceVariant },
  amount: { textAlign: 'center', fontFamily: fonts.extra, fontSize: 24, color: ed.primary },
  infoBox: { backgroundColor: ed.surface, borderRadius: 14, padding: 12, gap: 7 },
  value: { fontFamily: fonts.bold, fontSize: 13, color: ed.onSurface, flexShrink: 1 },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1.5, borderColor: ed.surfaceVariant, paddingHorizontal: 14, fontFamily: fonts.body, fontSize: 14, color: ed.onSurface },
  primary: { minHeight: 48, borderRadius: 99, backgroundColor: ed.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
  secondary: { minHeight: 48, borderRadius: 99, borderWidth: 1, borderColor: ed.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontFamily: fonts.bold, fontSize: 14, color: ed.onSurfaceVariant },
  submitted: { backgroundColor: '#FFF8E6', borderRadius: 14, borderWidth: 1, borderColor: '#D6C28F', padding: 12, gap: 8 },
  submittedTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: '#5C4106' },
  submittedText: { fontFamily: fonts.body, fontSize: 12.5, color: '#5C4106', lineHeight: 18 },
  error: { fontFamily: fonts.medium, color: ed.error, marginVertical: 8 },
  center: { alignItems: 'center', gap: 8, paddingVertical: 24 },
});
