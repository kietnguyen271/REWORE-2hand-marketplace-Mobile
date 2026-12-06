import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { walletApi, type WalletInfo } from '@/api/rewore';
import { AppButton } from '@/components/AppButton';
import { BankPicker } from '@/components/BankPicker';
import { LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { colors, typography } from '@/components/theme';
import { BrandGradient, FadeInUp, softShadow } from '@/components/motion';
import { hasSellerAccess, useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { copyText, errorText, vnd } from '@/utils/rewore';

const PRESETS = [50000, 100000, 200000, 500000];
const TYPE_LABEL: Record<string, string> = {
  TOPUP: 'Nạp tiền',
  LISTING_FEE: 'Phí đăng bán',
  LISTING_REFUND: 'Hoàn phí đăng bán',
  WITHDRAWAL: 'Rút tiền',
  WITHDRAWAL_REFUND: 'Hoàn tiền rút',
  AUCTION_FORFEIT: 'Mất cọc đấu giá',
  AUCTION_COMPENSATION: 'Bồi thường đấu giá',
  AUCTION_PAYMENT: 'Trả tiền đấu giá',
  AUCTION_SALE: 'Bán đấu giá',
};
const WITHDRAW_STATUS: Record<string, string> = { PENDING: 'Đang xử lý', COMPLETED: 'Thành công', REJECTED: 'Bị từ chối' };
const timeLabel = (iso: string) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }).format(new Date(iso));

/** Ví của tôi: số dư, nạp tiền qua QR (tự cộng khi tiền về), rút về ngân hàng qua admin, lịch sử. */
export function WalletScreen() {
  const user = useAuthStore((state) => state.user);
  const show = useToastStore((state) => state.show);
  const isSeller = hasSellerAccess(user);
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [mode, setMode] = useState<'topup' | 'withdraw'>('topup');
  const [amount, setAmount] = useState(0);
  const [draft, setDraft] = useState(0);
  const [custom, setCustom] = useState('');
  const [baseline, setBaseline] = useState(0);
  const [success, setSuccess] = useState(0);
  const [withdrawInput, setWithdrawInput] = useState('');
  const [bank, setBank] = useState({ bankName: '', accountNumber: '', accountName: '' });
  const [editingBank, setEditingBank] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (value?: number) => {
    try {
      const res = await walletApi.get(value);
      setInfo(res.data);
      return res.data;
    } catch (err) {
      show(errorText(err, 'Không tải được ví.'), 'error');
      return null;
    } finally {
      setRefreshing(false);
    }
  }, [show]);

  useFocusEffect(
    useCallback(() => {
      void load(amount || undefined);
    }, [load, amount])
  );

  // Đang hiện QR: hỏi số dư mỗi 4 giây, tăng là tiền đã về.
  useEffect(() => {
    if (mode !== 'topup' || amount <= 0) return;
    const timer = setInterval(async () => {
      try {
        const res = await walletApi.balance();
        if (res.data.balance > baseline) {
          setSuccess(res.data.balance - baseline);
          setAmount(0);
          void load();
        }
      } catch {
        /* thử lại */
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [mode, amount, baseline, load]);

  const confirmTopup = async () => {
    const value = draft || Number(custom.replace(/[^\d]/g, ''));
    if (!info) return;
    if (value < info.minTopup) return show(`Nạp tối thiểu ${vnd(info.minTopup)}.`, 'error');
    setBaseline(info.balance);
    setSuccess(0);
    setAmount(value);
  };

  const withdraw = async () => {
    if (!info) return;
    const value = Number(withdrawInput.replace(/[^\d]/g, ''));
    const spendable = info.available ?? info.balance;
    if (value < info.minWithdraw) return show(`Rút tối thiểu ${vnd(info.minWithdraw)}.`, 'error');
    if (value > spendable) return show(spendable < info.balance ? `Đang giữ tiền cho đấu giá, chỉ rút được ${vnd(spendable)}.` : 'Số dư không đủ.', 'error');
    const needBank = !info.withdrawBank.configured || editingBank;
    if (needBank && (!bank.bankName || !bank.accountNumber.trim() || !bank.accountName.trim())) return show('Nhập đủ ngân hàng, số tài khoản, chủ tài khoản.', 'error');
    setBusy(true);
    try {
      const res = await walletApi.withdraw(value, needBank ? { bankName: bank.bankName, accountNumber: bank.accountNumber.trim(), accountName: bank.accountName.trim() } : undefined);
      show(res.message, 'success');
      setWithdrawInput('');
      setEditingBank(false);
      void load();
    } catch (err) {
      show(errorText(err, 'Không gửi được yêu cầu rút tiền.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!info) {
    return (
      <SafeAreaView style={styles.safe}>
        <LoadingState label="Đang tải ví..." />
      </SafeAreaView>
    );
  }

  const topup = info.topup;
  const showBankForm = !info.withdrawBank.configured || editingBank;
  const subtitle = isSeller
    ? `Ví dùng để trả phí sàn ${info.feePercent}% khi đăng bán.`
    : (info.depositPercent ?? 0) >= 100
      ? 'Ra giá đấu giá: tiền được giữ trong phiên, ra giá tiếp chỉ nộp thêm phần chênh. Không thắng sẽ được hoàn lại.'
      : 'Nạp tiền bằng QR và rút về ngân hàng khi cần.';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(amount || undefined); }} />}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.back}>‹</Text>
          </Pressable>
          <Text style={styles.title}>Ví của tôi</Text>
        </View>

        <FadeInUp>
        <BrandGradient style={styles.hero}>
          <Text style={styles.heroLabel}>SỐ DƯ VÍ</Text>
          <Text style={styles.heroBalance}>{vnd(info.balance)}</Text>
          <Text style={styles.heroSub}>{subtitle}</Text>
          {(info.locked ?? 0) > 0 ? <Text style={styles.heroLocked}>Đang giữ cho đấu giá {vnd(info.locked)} · khả dụng {vnd(info.available)}</Text> : null}
          <View style={styles.tiles}>
            {(['topup', 'withdraw'] as const).map((key) => (
              <Pressable key={key} style={[styles.tile, mode === key && styles.tileActive]} onPress={() => setMode(key)}>
                <Text style={[styles.tileTitle, mode === key && styles.tileTitleActive]}>{key === 'topup' ? 'Nạp tiền' : 'Rút tiền'}</Text>
                <Text style={[styles.tileSub, mode === key && styles.tileSubActive]}>{key === 'topup' ? 'Quét QR, cộng ví ngay' : 'Về tài khoản ngân hàng'}</Text>
              </Pressable>
            ))}
          </View>
        </BrandGradient>
        </FadeInUp>

        {success > 0 ? (
          <View style={styles.success}>
            <Text style={styles.successTitle}>Nạp tiền thành công</Text>
            <Text style={styles.successText}>+{vnd(success)} đã vào ví của bạn.</Text>
            <AppButton title="Xong" variant="secondary" onPress={() => setSuccess(0)} />
          </View>
        ) : null}

        {mode === 'topup' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Nạp tiền vào ví</Text>
            {!topup.configured ? (
              <Text style={styles.warn}>Sàn chưa cấu hình tài khoản nhận tiền. Liên hệ admin.</Text>
            ) : amount > 0 ? (
              <View style={{ gap: 8 }}>
                {topup.qrUrl ? <Image source={{ uri: topup.qrUrl }} style={styles.qr} resizeMode="contain" /> : null}
                <Text style={styles.amount}>{vnd(amount)}</Text>
                <Text style={styles.muted}>{topup.bankName} · {topup.accountNumber} · {topup.accountName}</Text>
                <Pressable onPress={() => copyText(topup.transferContent, 'Đã chép nội dung')}>
                  <Text style={styles.memo}>Nội dung: {topup.transferContent} <Text style={styles.copy}>Sao chép</Text></Text>
                </Pressable>
                <Text style={styles.muted}>Chuyển khoản xong, số dư tự cộng trong ít giây.</Text>
                <AppButton title="Huỷ" variant="secondary" onPress={() => setAmount(0)} />
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                <View style={styles.presets}>
                  {PRESETS.map((value) => (
                    <Pressable key={value} style={[styles.preset, draft === value && styles.presetActive]} onPress={() => { setDraft(value); setCustom(''); }}>
                      <Text style={[styles.presetText, draft === value && styles.presetTextActive]}>{vnd(value)}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={custom}
                  onChangeText={(v) => { setCustom(v.replace(/[^\d]/g, '') ? new Intl.NumberFormat('vi-VN').format(Number(v.replace(/[^\d]/g, ''))) : ''); setDraft(0); }}
                  keyboardType="number-pad"
                  placeholder={`Số khác (tối thiểu ${new Intl.NumberFormat('vi-VN').format(info.minTopup)})`}
                  placeholderTextColor="#A79A90"
                  style={styles.input}
                />
                <AppButton title="Xác nhận" onPress={confirmTopup} />
              </View>
            )}
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Rút tiền về ngân hàng</Text>
            <Text style={styles.muted}>Tối thiểu {vnd(info.minWithdraw)}. Admin chuyển khoản rồi xác nhận; bị từ chối thì tiền hoàn lại ví.</Text>
            {showBankForm ? (
              <View style={{ gap: 10 }}>
                <BankPicker value={bank.bankName} onChange={(v) => setBank({ ...bank, bankName: v })} />
                <TextField label="Số tài khoản" keyboardType="number-pad" value={bank.accountNumber} onChangeText={(v) => setBank({ ...bank, accountNumber: v })} />
                <TextField label="Chủ tài khoản" autoCapitalize="characters" value={bank.accountName} onChangeText={(v) => setBank({ ...bank, accountName: v.toUpperCase() })} />
                {info.withdrawBank.configured ? <AppButton title="Dùng tài khoản đã lưu" variant="ghost" onPress={() => setEditingBank(false)} /> : null}
              </View>
            ) : (
              <View style={styles.bankBox}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bankName}>{info.withdrawBank.bankName} · {info.withdrawBank.accountNumber}</Text>
                  <Text style={styles.muted}>{info.withdrawBank.accountName}</Text>
                </View>
                {!isSeller ? <AppButton title="Đổi" variant="ghost" onPress={() => setEditingBank(true)} /> : null}
              </View>
            )}
            <TextInput
              value={withdrawInput}
              onChangeText={(v) => setWithdrawInput(v.replace(/[^\d]/g, '') ? new Intl.NumberFormat('vi-VN').format(Number(v.replace(/[^\d]/g, ''))) : '')}
              keyboardType="number-pad"
              placeholder="Số tiền muốn rút"
              placeholderTextColor="#A79A90"
              style={styles.input}
            />
            <AppButton title="Gửi yêu cầu rút" onPress={withdraw} loading={busy} />
            {info.withdrawals.slice(0, 5).map((item) => (
              <View key={item.id} style={styles.txRow}>
                <Text style={styles.txTitle}>{vnd(item.amount)}</Text>
                <Text style={styles.muted}>{WITHDRAW_STATUS[item.status]} · {timeLabel(item.createdAt)}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Lịch sử giao dịch</Text>
          {info.transactions.length === 0 ? (
            <Text style={styles.muted}>Nạp tiền để thấy lịch sử tại đây.</Text>
          ) : (
            info.transactions.map((tx) => (
              <View key={tx.id} style={styles.txRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.txTitle}>{TYPE_LABEL[tx.type] ?? tx.type}</Text>
                  {tx.note ? <Text style={styles.muted} numberOfLines={1}>{tx.note}</Text> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.txAmount, tx.amount > 0 ? styles.plus : styles.minus]}>{tx.amount > 0 ? '+' : ''}{vnd(tx.amount)}</Text>
                  <Text style={styles.muted}>{timeLabel(tx.createdAt)}</Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  content: { padding: 18, gap: 14, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { fontSize: 34, color: colors.ink, lineHeight: 36 },
  title: { fontFamily: typography.heading, fontSize: 28, color: colors.ink },
  hero: { borderRadius: 26, padding: 22, gap: 6, ...softShadow },
  heroLabel: { color: '#FFDBD0', fontWeight: '800', fontSize: 11, letterSpacing: 1.5 },
  heroBalance: { color: '#fff', fontWeight: '900', fontSize: 36 },
  heroSub: { color: '#FFEEE1', fontSize: 12, lineHeight: 18 },
  heroLocked: { color: '#FFEEE1', fontSize: 11, fontWeight: '700' },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 10 },
  tile: { flex: 1, borderRadius: 16, padding: 12, backgroundColor: 'rgba(255,255,255,0.12)' },
  tileActive: { backgroundColor: '#fff' },
  tileTitle: { color: '#fff', fontWeight: '800' },
  tileTitleActive: { color: colors.terracottaDark },
  tileSub: { color: '#FFEEE1', fontSize: 11 },
  tileSubActive: { color: colors.muted },
  success: { backgroundColor: '#E6EFD2', borderRadius: 16, padding: 14, gap: 6 },
  successTitle: { color: '#3D4A22', fontWeight: '900', fontSize: 16 },
  successText: { color: '#3D4A22' },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 16, gap: 10, ...softShadow },
  cardTitle: { color: colors.ink, fontWeight: '800', fontSize: 17 },
  warn: { color: '#8B4C09' },
  qr: { width: 220, height: 260, alignSelf: 'center', backgroundColor: '#fff', borderRadius: 12 },
  amount: { textAlign: 'center', fontSize: 24, fontWeight: '900', color: colors.terracottaDark },
  memo: { textAlign: 'center', color: colors.ink, fontWeight: '700' },
  copy: { color: colors.terracotta },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { width: '48%', borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingVertical: 12, alignItems: 'center' },
  presetActive: { borderColor: colors.terracotta, backgroundColor: '#FFF1E8' },
  presetText: { color: colors.ink, fontWeight: '700' },
  presetTextActive: { color: colors.terracottaDark },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, color: colors.ink, backgroundColor: '#fff', fontWeight: '700' },
  bankBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.ivory, borderRadius: 14, padding: 12 },
  bankName: { color: colors.ink, fontWeight: '700' },
  txRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
  txTitle: { color: colors.ink, fontWeight: '700' },
  txAmount: { fontWeight: '900' },
  plus: { color: colors.sage },
  minus: { color: colors.ink },
});
