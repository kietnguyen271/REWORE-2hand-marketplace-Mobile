import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Copy,
  CreditCard,
  Landmark,
  MessageCircle,
  QrCode,
  ReceiptText,
  Wallet,
  X,
} from 'lucide-react-native';
import { walletApi, type WalletInfo } from '@/api/rewore';
import { BankPicker } from '@/components/BankPicker';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { hasSellerAccess, useAuthStore } from '@/stores/authStore';
import { copyText, errorText, vnd } from '@/utils/rewore';

// Giống WalletPanel bên web: nạp tiền thủ công qua VietQR → bấm "Tôi đã chuyển khoản" → Admin duyệt cộng ví;
// rút tiền về ngân hàng → Admin chuyển lại.
const PRESETS = [50000, 100000, 200000, 500000];
const TYPE_LABEL: Record<string, string> = {
  TOPUP: 'Nạp tiền',
  LISTING_FEE: 'Phí đăng bán',
  LISTING_REFUND: 'Hoàn phí đăng bán',
  WITHDRAWAL: 'Rút tiền',
  WITHDRAWAL_REFUND: 'Hoàn tiền rút',
  AUCTION_FORFEIT: 'Mất cọc đấu giá',
  AUCTION_COMPENSATION: 'Bồi thường đấu giá',
  AUCTION_HOLD: 'Giữ tiền cược đấu giá',
  AUCTION_REFUND: 'Hoàn tiền cược đấu giá',
  AUCTION_PAYMENT: 'Trả tiền đấu giá',
  AUCTION_SALE: 'Bán đấu giá',
};
const WITHDRAW_STATUS = {
  PENDING: { label: 'Chờ chuyển khoản', bg: '#FFF2DE', fg: '#8B4C09' },
  COMPLETED: { label: 'Đã chuyển', bg: '#E6EFD2', fg: '#3F4B25' },
  REJECTED: { label: 'Bị từ chối', bg: '#FFDAD6', fg: '#93000A' },
} as const;
const TOPUP_STATUS = {
  PENDING: { label: 'Chờ Admin duyệt', bg: '#FFF2DE', fg: '#8B4C09' },
  APPROVED: { label: 'Đã cộng ví', bg: '#E6EFD2', fg: '#3F4B25' },
  REJECTED: { label: 'Bị từ chối', bg: '#FFDAD6', fg: '#93000A' },
} as const;

const fmt = (n: number) => new Intl.NumberFormat('vi-VN').format(n);
const formatTime = (iso: string) => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const timeOnly = (iso: string) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Hôm nay';
  if (d.toDateString() === yesterday.toDateString()) return 'Hôm qua';
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
};

const openChat = (conversationId?: string | null) =>
  conversationId ? router.push({ pathname: '/chat/[id]', params: { id: conversationId } }) : router.push('/(tabs)/cart');

export function WalletScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const isSeller = hasSellerAccess(user);
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [mode, setMode] = useState<'topup' | 'withdraw'>('topup');
  const [amount, setAmount] = useState(0); // số tiền đã xác nhận (đang hiện QR)
  const [draft, setDraft] = useState(0);
  const [custom, setCustom] = useState('');
  const [topupNote, setTopupNote] = useState('');
  const [submitted, setSubmitted] = useState<{ amount: number; transferCode: string; conversationId?: string | null } | null>(null);
  const [baseline, setBaseline] = useState(0);
  const [success, setSuccess] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ text: string; conversationId?: string | null } | null>(null);
  const [withdrawInput, setWithdrawInput] = useState('');
  const [bankForm, setBankForm] = useState({ bankName: '', accountNumber: '', accountName: '' });
  const [bankEditing, setBankEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (value?: number) => {
    try {
      const res = await walletApi.get(value);
      setInfo(res.data);
      return res.data;
    } catch (err) {
      setError(errorText(err, 'Không tải được ví.'));
      return null;
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(amount || undefined);
    }, [load, amount])
  );

  // Đang mở QR nạp tiền: hỏi server mỗi 4 giây, Admin duyệt cộng tiền là báo thành công ngay.
  const waiting = mode === 'topup' && amount > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      walletApi
        .get(amount)
        .then((res) => {
          setInfo(res.data);
          if (res.data.balance > baseline) {
            setSuccess(res.data.balance - baseline);
            setAmount(0);
            setDraft(0);
            setCustom('');
            setTopupNote('');
            setSubmitted(null);
          }
        })
        .catch(() => undefined);
    }, 4000);
    return () => clearInterval(timer);
  }, [waiting, amount, baseline]);

  const switchMode = (m: 'topup' | 'withdraw') => {
    setMode(m);
    setError('');
    setNotice(null);
  };

  const pickAmount = (value: number) => {
    setError('');
    setDraft(value);
    setCustom(fmt(value));
  };

  const typeAmount = (text: string) => {
    const digits = text.replace(/[^\d]/g, '');
    setError('');
    setDraft(Number(digits) || 0);
    setCustom(digits ? fmt(Number(digits)) : '');
  };

  const startTopup = () => {
    if (!info) return;
    if (!draft || draft < info.minTopup) return setError(`Nạp tối thiểu ${vnd(info.minTopup)}.`);
    setError('');
    setNotice(null);
    setSuccess(0);
    setSubmitted(null);
    setBaseline(info.balance);
    setAmount(draft);
  };

  const closeTopup = () => {
    setAmount(0);
    setSubmitted(null);
    setError('');
  };

  const reportTransferred = async () => {
    if (!info || amount <= 0) return;
    setBusy(true);
    setError('');
    try {
      const res = await walletApi.requestTopup(amount, topupNote.trim() || undefined);
      const convId = res.conversationId ?? info.adminConversationId ?? null;
      setSubmitted({ amount, transferCode: res.data.transferCode, conversationId: convId });
      setNotice({ text: res.message, conversationId: convId });
      void load(amount);
    } catch (err) {
      setError(errorText(err, 'Không thể gửi yêu cầu xác nhận chuyển khoản.'));
    } finally {
      setBusy(false);
    }
  };

  const withdrawError = (() => {
    if (!info) return 'Đang tải ví...';
    const usingForm = !info.withdrawBank.configured || bankEditing;
    const b = usingForm ? bankForm : info.withdrawBank;
    if (!b.bankName.trim() || b.bankName.trim().length < 2) return 'Chọn ngân hàng nhận tiền';
    if (!/^[0-9]{6,25}$/.test(b.accountNumber.replace(/\s+/g, ''))) return 'Nhập số tài khoản hợp lệ (6–25 chữ số)';
    if (b.accountName.trim().length < 2) return 'Nhập đầy đủ tên chủ tài khoản';
    const value = Number(withdrawInput.replace(/[^\d]/g, '')) || 0;
    const spendable = info.available ?? info.balance;
    if (value < info.minWithdraw) return `Nhập số tiền rút tối thiểu ${vnd(info.minWithdraw)}`;
    if (value > spendable) return spendable < info.balance ? `Số tiền vượt quá mức khả dụng (${vnd(spendable)})` : 'Số tiền vượt quá số dư ví hiện tại';
    return '';
  })();

  const submitWithdraw = async () => {
    if (!info || withdrawError) return setError(withdrawError);
    const value = Number(withdrawInput.replace(/[^\d]/g, ''));
    const usingForm = !info.withdrawBank.configured || bankEditing;
    setBusy(true);
    setError('');
    setNotice(null);
    try {
      const res = await walletApi.withdraw(
        value,
        usingForm
          ? { bankName: bankForm.bankName.trim(), accountNumber: bankForm.accountNumber.replace(/\s+/g, ''), accountName: bankForm.accountName.trim().toUpperCase() }
          : undefined
      );
      setBankEditing(false);
      setWithdrawInput('');
      setNotice({ text: res.message, conversationId: res.conversationId ?? info.adminConversationId ?? null });
      void load();
    } catch (err) {
      setError(errorText(err, 'Không thể gửi yêu cầu rút tiền.'));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={[sty.header, { paddingTop: insets.top + 6 }]}>
      <TouchableOpacity style={sty.iconBtn} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))} accessibilityLabel="Quay lại">
        <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
      </TouchableOpacity>
      <Text style={sty.title}>Ví của tôi</Text>
      <View style={sty.iconBtn} />
    </View>
  );

  if (!info) {
    return (
      <View style={sty.root}>
        <StatusBar barStyle="dark-content" />
        {header}
        <View style={{ alignItems: 'center', gap: 12, marginTop: 60, paddingHorizontal: 30 }}>
          {error ? <AlertCircle size={30} color={ed.error} /> : <ActivityIndicator color={ed.primary} />}
          <Text style={sty.muted}>{error || 'Đang tải ví...'}</Text>
          {error ? (
            <TouchableOpacity style={sty.primaryBtn} onPress={() => { setError(''); void load(); }}>
              <Text style={sty.primaryText}>Thử lại</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  }

  const topup = info.topup;
  const bank = info.withdrawBank;
  const held = info.heldInAuctions ?? info.locked ?? 0;
  const totalIn = info.transactions.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const totalOut = info.transactions.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);
  const depositPercent = info.depositPercent ?? 0;
  const subtitle = isSeller
    ? `Ví dùng để trả phí sàn ${info.feePercent}% khi đăng bán. Tiền bán hàng người mua chuyển thẳng vào tài khoản ngân hàng của bạn.`
    : depositPercent >= 100
      ? 'Ra giá đấu giá: tiền được trừ từ ví và giữ trong phiên; bị vượt giá vẫn giữ, ra giá tiếp chỉ nộp thêm phần chênh. Hết phiên người thua được hoàn lại.'
      : depositPercent > 0
        ? `Ví dùng làm tiền cọc khi ra giá đấu giá (${depositPercent}% giá ra). Không thắng sẽ được hoàn lại khi phiên kết thúc.`
        : 'Ví lưu số dư của bạn: nạp tiền bằng QR và rút về ngân hàng khi cần.';
  const showBankForm = !bank.configured || bankEditing;

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />
      {header}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(amount || undefined); }} tintColor={ed.primary} />}
        >
          {/* Số dư */}
          <LinearGradient colors={['#392E25', '#4A3426', '#974226']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={sty.hero}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Wallet size={15} color="#FFDBD0" strokeWidth={2.2} />
              <Text style={sty.heroLabel}>SỐ DƯ VÍ</Text>
            </View>
            <Text style={sty.heroBalance}>{vnd(info.balance)}</Text>
            <Text style={sty.heroSub}>{subtitle}</Text>
            {held > 0 ? (
              <View style={sty.heldChip}>
                <Text style={sty.heldText}>Đang giữ cược trong đấu giá {vnd(held)} · khả dụng {vnd(info.available ?? info.balance)}</Text>
              </View>
            ) : null}
            <View style={sty.tiles}>
              {(['topup', 'withdraw'] as const).map((key) => {
                const active = mode === key;
                const Icon = key === 'topup' ? CreditCard : Banknote;
                return (
                  <TouchableOpacity key={key} style={[sty.tile, active && sty.tileActive]} onPress={() => switchMode(key)} activeOpacity={0.85}>
                    <View style={[sty.tileIcon, active && { backgroundColor: ed.primaryFixed }]}>
                      <Icon size={20} color={active ? ed.primary : '#fff'} strokeWidth={2} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[sty.tileTitle, active && { color: ed.onSurface }]}>{key === 'topup' ? 'Nạp tiền' : 'Rút tiền'}</Text>
                      <Text style={[sty.tileSub, active && { color: ed.outline }]}>{key === 'topup' ? 'Quét QR, Admin duyệt' : 'Về ngân hàng'}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 18, marginTop: 12 }}>
              <Text style={sty.heroStat}>Đã nạp: <Text style={sty.heroStatStrong}>{vnd(totalIn)}</Text></Text>
              <Text style={sty.heroStat}>Đã chi: <Text style={sty.heroStatStrong}>{vnd(totalOut)}</Text></Text>
            </View>
          </LinearGradient>

          {success > 0 ? (
            <View style={sty.successBox}>
              <CheckCircle2 size={34} color={ed.tertiary} strokeWidth={2} />
              <Text style={sty.successTitle}>Nạp tiền thành công</Text>
              <Text style={sty.successText}>Ví của bạn vừa được cộng <Text style={{ fontFamily: fonts.bold }}>{vnd(success)}</Text>.</Text>
              <TouchableOpacity style={sty.secondaryBtn} onPress={() => setSuccess(0)}>
                <Text style={sty.secondaryText}>Xong</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Thẻ thao tác */}
          <View style={sty.card}>
            {notice ? (
              <View style={sty.notice}>
                <Text style={sty.noticeText}>{notice.text}</Text>
                <TouchableOpacity style={sty.noticeBtn} onPress={() => openChat(notice.conversationId)}>
                  <MessageCircle size={14} color="#fff" strokeWidth={2.2} />
                  <Text style={sty.noticeBtnText}>Mở tin nhắn với Admin</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            {error && amount === 0 ? (
              <View style={sty.errorBox}>
                <AlertCircle size={16} color="#93000A" strokeWidth={2.2} />
                <Text style={sty.errorText}>{error}</Text>
              </View>
            ) : null}

            {mode === 'topup' ? (
              <>
                <View>
                  <Text style={sty.cardTitle}>Nạp tiền vào ví</Text>
                  <Text style={sty.muted}>Chọn nhanh một mức hoặc nhập số khác (tối thiểu {vnd(info.minTopup)}).</Text>
                </View>
                {!topup.configured ? (
                  <Text style={sty.warn}>Sàn chưa cấu hình tài khoản nhận tiền. Liên hệ admin.</Text>
                ) : (
                  <>
                    <View style={sty.presets}>
                      {PRESETS.map((v) => (
                        <TouchableOpacity key={v} style={[sty.preset, draft === v && sty.presetOn]} onPress={() => pickAmount(v)}>
                          <Text style={[sty.presetText, draft === v && { color: '#fff' }]}>{vnd(v)}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TextInput
                      value={custom}
                      onChangeText={typeAmount}
                      keyboardType="number-pad"
                      placeholder="Nhập số khác"
                      placeholderTextColor={ed.outline}
                      style={sty.input}
                      onSubmitEditing={startTopup}
                    />
                    <TouchableOpacity style={[sty.primaryBtn, draft <= 0 && { opacity: 0.45 }]} disabled={draft <= 0} onPress={startTopup}>
                      <QrCode size={18} color="#fff" strokeWidth={2} />
                      <Text style={sty.primaryText}>Tạo mã QR nạp tiền</Text>
                    </TouchableOpacity>
                    <View style={sty.hintBox}>
                      <QrCode size={26} color={ed.outlineVariant} strokeWidth={1.6} />
                      <Text style={[sty.muted, { flex: 1 }]}>Chọn số tiền rồi bấm Tạo mã QR. Chuyển khoản xong nhớ bấm “Tôi đã chuyển khoản” để Admin duyệt.</Text>
                    </View>
                  </>
                )}
                {info.topupRequests && info.topupRequests.length > 0 ? (
                  <View style={{ gap: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={sty.sectionLabel}>YÊU CẦU NẠP GẦN ĐÂY</Text>
                      <TouchableOpacity onPress={() => openChat(info.adminConversationId)}>
                        <Text style={sty.link}>Nhắn tin Admin</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={sty.list}>
                      {info.topupRequests.map((item, i) => {
                        const st = TOPUP_STATUS[item.status];
                        return (
                          <View key={item.id} style={[sty.listRow, i > 0 && sty.listBorder]}>
                            <View style={{ flex: 1 }}>
                              <Text style={sty.rowAmount}>{vnd(item.amount)}</Text>
                              <Text style={sty.muted} numberOfLines={1}>
                                {item.transferCode} · {formatTime(item.createdAt)}
                                {item.status === 'REJECTED' && item.note ? ` · ${item.note}` : ''}
                              </Text>
                            </View>
                            <View style={[sty.chip, { backgroundColor: st.bg }]}><Text style={[sty.chipText, { color: st.fg }]}>{st.label}</Text></View>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </>
            ) : (
              <>
                <View>
                  <Text style={sty.cardTitle}>Rút tiền về ngân hàng</Text>
                  <Text style={sty.muted}>
                    Tối thiểu {vnd(info.minWithdraw)} mỗi lần · Khả dụng: <Text style={{ fontFamily: fonts.bold, color: ed.onSurface }}>{vnd(info.available ?? info.balance)}</Text>
                  </Text>
                </View>
                {showBankForm ? (
                  <View style={sty.bankForm}>
                    <Text style={sty.sectionLabel}>TÀI KHOẢN NHẬN TIỀN <Text style={{ color: ed.primary }}>(bắt buộc)</Text></Text>
                    <BankPicker value={bankForm.bankName} onChange={(v) => setBankForm({ ...bankForm, bankName: v })} />
                    <TextInput
                      value={bankForm.accountNumber}
                      onChangeText={(v) => setBankForm({ ...bankForm, accountNumber: v.replace(/[^\d]/g, '') })}
                      keyboardType="number-pad"
                      maxLength={25}
                      placeholder="Số tài khoản (6–25 số)"
                      placeholderTextColor={ed.outline}
                      style={sty.input}
                    />
                    <TextInput
                      value={bankForm.accountName}
                      onChangeText={(v) => setBankForm({ ...bankForm, accountName: v.toUpperCase() })}
                      autoCapitalize="characters"
                      maxLength={80}
                      placeholder="Tên chủ tài khoản"
                      placeholderTextColor={ed.outline}
                      style={sty.input}
                    />
                    {bank.configured ? (
                      <TouchableOpacity onPress={() => setBankEditing(false)}>
                        <Text style={sty.link}>Dùng lại tài khoản đã lưu</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : (
                  <View style={sty.bankBox}>
                    <View style={sty.bankIcon}><Landmark size={20} color={ed.primary} strokeWidth={2} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={sty.sectionLabel}>CHUYỂN VỀ</Text>
                      <Text style={sty.bankName}>{bank.bankName} · {bank.accountNumber}</Text>
                      <Text style={sty.muted} numberOfLines={1}>{bank.accountName}</Text>
                    </View>
                    <TouchableOpacity
                      style={sty.smallBtn}
                      onPress={() => {
                        setBankForm({ bankName: bank.bankName, accountNumber: bank.accountNumber, accountName: bank.accountName });
                        setBankEditing(true);
                      }}
                    >
                      <Text style={sty.smallBtnText}>Đổi</Text>
                    </TouchableOpacity>
                  </View>
                )}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TextInput
                    value={withdrawInput}
                    onChangeText={(v) => {
                      const d = v.replace(/[^\d]/g, '');
                      setWithdrawInput(d ? fmt(Number(d)) : '');
                    }}
                    keyboardType="number-pad"
                    placeholder={`Số tiền (tối thiểu ${fmt(info.minWithdraw)})`}
                    placeholderTextColor={ed.outline}
                    style={[sty.input, { flex: 1 }]}
                  />
                  <TouchableOpacity style={sty.smallBtn} onPress={() => setWithdrawInput(fmt(Math.floor(info.available ?? info.balance)))}>
                    <Text style={sty.smallBtnText}>Rút hết</Text>
                  </TouchableOpacity>
                </View>
                {withdrawError && withdrawInput ? <Text style={sty.warn}>Cần hoàn tất trước khi gửi: {withdrawError}</Text> : null}
                <TouchableOpacity style={[sty.primaryBtn, (busy || Boolean(withdrawError)) && { opacity: 0.5 }]} disabled={busy || Boolean(withdrawError)} onPress={submitWithdraw}>
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={sty.primaryText}>Gửi yêu cầu rút</Text>}
                </TouchableOpacity>
                <Text style={sty.muted}>Tiền bị trừ khỏi ví ngay khi gửi và tin nhắn tự động được gửi tới Admin. Admin chuyển khoản lại rồi xác nhận; nếu bị từ chối, tiền được hoàn vào ví.</Text>
                {info.withdrawals.length > 0 ? (
                  <View style={sty.list}>
                    {info.withdrawals.map((item, i) => {
                      const st = WITHDRAW_STATUS[item.status];
                      return (
                        <View key={item.id} style={[sty.listRow, i > 0 && sty.listBorder]}>
                          <View style={{ flex: 1 }}>
                            <Text style={sty.rowAmount}>{vnd(item.amount)}</Text>
                            <Text style={sty.muted} numberOfLines={1}>
                              {item.bankName} {item.accountNumber} · {formatTime(item.createdAt)}
                              {item.status === 'REJECTED' && item.note ? ` · ${item.note}` : ''}
                            </Text>
                          </View>
                          <View style={[sty.chip, { backgroundColor: st.bg }]}><Text style={[sty.chipText, { color: st.fg }]}>{st.label}</Text></View>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </>
            )}
          </View>

          {/* Lịch sử */}
          <View style={[sty.card, { padding: 0, gap: 0, overflow: 'hidden' }]}>
            <View style={sty.historyHead}>
              <Text style={sty.cardTitle}>Lịch sử giao dịch</Text>
              <View style={[sty.chip, { backgroundColor: ed.surfaceHigh }]}><Text style={[sty.chipText, { color: ed.onSurfaceVariant }]}>{info.transactions.length} giao dịch</Text></View>
            </View>
            {info.transactions.length === 0 ? (
              <View style={{ alignItems: 'center', gap: 6, paddingVertical: 36 }}>
                <ReceiptText size={38} color={ed.outlineVariant} strokeWidth={1.5} />
                <Text style={sty.rowAmount}>Chưa có giao dịch nào</Text>
                <Text style={sty.muted}>Nạp tiền để thấy lịch sử giao dịch tại đây.</Text>
              </View>
            ) : (
              info.transactions.map((tx, i) => {
                const positive = tx.amount >= 0;
                const newDay = i === 0 || new Date(info.transactions[i - 1].createdAt).toDateString() !== new Date(tx.createdAt).toDateString();
                const w = tx.type === 'WITHDRAWAL' ? info.withdrawals.find((x) => x.id === tx.refId) : undefined;
                const state = w?.status === 'PENDING' ? { label: 'Đang xử lý', color: '#8B4C09' } : w?.status === 'REJECTED' ? { label: 'Bị từ chối', color: ed.error } : { label: 'Thành công', color: ed.tertiary };
                return (
                  <View key={tx.id}>
                    {newDay ? <Text style={sty.dayLabel}>{dayLabel(tx.createdAt).toUpperCase()}</Text> : null}
                    <View style={sty.txRow}>
                      <View style={[sty.txIcon, { backgroundColor: positive ? ed.tertiaryFixed : ed.primaryFixed }]}>
                        {positive ? <CreditCard size={17} color={ed.onTertiaryFixedVariant} /> : <Banknote size={17} color={ed.primary} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={sty.txTitle}>{TYPE_LABEL[tx.type] ?? tx.type}</Text>
                        <Text style={sty.muted} numberOfLines={1}>
                          <Text style={{ color: state.color, fontFamily: fonts.semi }}>{state.label}</Text> · {timeOnly(tx.createdAt)}
                          {tx.note ? ` · ${tx.note}` : ''}
                        </Text>
                      </View>
                      <Text style={[sty.txAmount, { color: positive ? ed.tertiary : ed.onSurface }]}>{positive ? '+' : '−'}{vnd(Math.abs(tx.amount))}</Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* QR nạp tiền */}
      <Modal visible={waiting} transparent animationType="slide" onRequestClose={closeTopup}>
        <View style={sty.backdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView style={sty.sheet} contentContainerStyle={{ gap: 12, paddingBottom: insets.bottom + 20 }} keyboardShouldPersistTaps="handled">
              <TouchableOpacity style={sty.closeBtn} onPress={closeTopup} accessibilityLabel="Đóng">
                <X size={20} color={ed.outline} />
              </TouchableOpacity>
              <View style={{ alignItems: 'center', gap: 4 }}>
                <View style={[sty.chip, { backgroundColor: ed.primaryFixed }]}><Text style={[sty.chipText, { color: ed.onPrimaryFixedVariant }]}>Nạp tiền vào ví</Text></View>
                <Text style={sty.sheetTitle}>Quét mã để chuyển khoản</Text>
                <Text style={sty.sheetAmount}>{vnd(amount)}</Text>
              </View>
              {topup.qrUrl ? <Image source={{ uri: topup.qrUrl }} style={sty.qr} resizeMode="contain" /> : null}
              <View style={sty.infoBox}>
                <InfoRow label="Ngân hàng" value={topup.bankName} />
                <InfoRow label="Số tài khoản" value={topup.accountNumber} mono onCopy={() => void copyText(topup.accountNumber, 'Đã chép số tài khoản')} />
                <InfoRow label="Chủ tài khoản" value={topup.accountName} />
                <InfoRow label="Nội dung" value={topup.transferContent} mono accent onCopy={() => void copyText(topup.transferContent, 'Đã chép nội dung')} />
              </View>
              {error ? (
                <View style={sty.errorBox}>
                  <AlertCircle size={16} color="#93000A" strokeWidth={2.2} />
                  <Text style={sty.errorText}>{error}</Text>
                </View>
              ) : null}
              {submitted ? (
                <View style={sty.submittedBox}>
                  <Text style={sty.submittedTitle}>Đã gửi xác nhận nạp {vnd(submitted.amount)} cho Admin!</Text>
                  <Text style={sty.submittedText}>Mã CK: <Text style={{ fontFamily: fonts.bold }}>{submitted.transferCode}</Text> · Khi Admin duyệt, số dư ví tự cập nhật tại đây.</Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity style={[sty.primaryBtn, { flex: 1, backgroundColor: '#5C4106' }]} onPress={() => { closeTopup(); openChat(submitted.conversationId); }}>
                      <Text style={sty.primaryText}>Mở tin nhắn Admin</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[sty.secondaryBtn, { flex: 1 }]} onPress={closeTopup}>
                      <Text style={sty.secondaryText}>Đóng</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <>
                  <Text style={sty.pulseHint}>Chuyển khoản đúng nội dung, xong bấm “Tôi đã chuyển khoản” để báo Admin duyệt.</Text>
                  <TextInput
                    value={topupNote}
                    onChangeText={setTopupNote}
                    maxLength={250}
                    placeholder="Ghi chú chuyển khoản (tuỳ chọn)"
                    placeholderTextColor={ed.outline}
                    style={sty.input}
                  />
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity style={[sty.secondaryBtn, { flex: 1 }]} onPress={closeTopup}>
                      <Text style={sty.secondaryText}>Huỷ</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[sty.primaryBtn, { flex: 1.4 }, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => void reportTransferred()}>
                      {busy ? <ActivityIndicator color="#fff" /> : <Text style={sty.primaryText}>Tôi đã chuyển khoản</Text>}
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

function InfoRow({ label, value, mono, accent, onCopy }: { label: string; value: string; mono?: boolean; accent?: boolean; onCopy?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <Text style={sty.muted}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        <Text style={[sty.infoValue, mono && { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }, accent && { color: ed.primary }]} numberOfLines={1}>{value}</Text>
        {onCopy ? (
          <TouchableOpacity onPress={onCopy} hitSlop={8} accessibilityLabel={`Chép ${label.toLowerCase()}`}>
            <Copy size={15} color={ed.primary} strokeWidth={2} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 6 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface },
  hero: { borderRadius: 24, padding: 20, overflow: 'hidden', ...edShadow, shadowOpacity: 0.25 },
  heroLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.6, color: '#FFDBD0' },
  heroBalance: { fontFamily: fonts.extra, fontSize: 36, color: '#fff', marginTop: 6 },
  heroSub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 18, color: 'rgba(255,238,225,0.85)', marginTop: 6 },
  heldChip: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, marginTop: 8 },
  heldText: { fontFamily: fonts.semi, fontSize: 11, color: '#FFEEE1' },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 16 },
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 10, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  tileActive: { backgroundColor: '#fff', borderColor: '#fff' },
  tileIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.15)' },
  tileTitle: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
  tileSub: { fontFamily: fonts.body, fontSize: 10.5, color: 'rgba(255,255,255,0.75)' },
  heroStat: { fontFamily: fonts.body, fontSize: 12, color: 'rgba(255,238,225,0.85)' },
  heroStatStrong: { fontFamily: fonts.bold, color: '#fff' },
  successBox: { backgroundColor: '#EEF4DF', borderRadius: 20, padding: 18, alignItems: 'center', gap: 6 },
  successTitle: { fontFamily: fonts.serifSemi, fontSize: 20, color: '#3D4A22' },
  successText: { fontFamily: fonts.body, fontSize: 14, color: '#3D4A22' },
  card: { backgroundColor: ed.card, borderRadius: 20, padding: 16, gap: 14, ...edShadow },
  cardTitle: { fontFamily: fonts.serifSemi, fontSize: 19, color: ed.onSurface },
  muted: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: ed.outline },
  warn: { fontFamily: fonts.medium, fontSize: 12.5, color: '#8B4C09' },
  link: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.primary },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.8, color: ed.outline },
  notice: { backgroundColor: '#E6EFD2', borderRadius: 14, padding: 12, gap: 8 },
  noticeText: { fontFamily: fonts.medium, fontSize: 13, color: '#3F4B25', lineHeight: 18 },
  noticeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#3F4B25', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  noticeBtnText: { fontFamily: fonts.semi, fontSize: 12, color: '#fff' },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFDAD6', borderRadius: 14, padding: 12 },
  errorText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: '#93000A' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  preset: { width: '47.5%', borderRadius: 16, borderWidth: 2, borderColor: ed.surfaceVariant, backgroundColor: ed.surface, paddingVertical: 12, alignItems: 'center' },
  presetOn: { backgroundColor: ed.primary, borderColor: ed.primary },
  presetText: { fontFamily: fonts.bold, fontSize: 14, color: ed.onSurface },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: ed.surfaceVariant, backgroundColor: ed.surface, paddingHorizontal: 14, fontFamily: fonts.semi, fontSize: 15, color: ed.onSurface },
  primaryBtn: { minHeight: 48, borderRadius: 99, backgroundColor: ed.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 },
  primaryText: { fontFamily: fonts.bold, fontSize: 14, color: '#fff' },
  secondaryBtn: { minHeight: 48, borderRadius: 99, borderWidth: 1, borderColor: ed.outlineVariant, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  secondaryText: { fontFamily: fonts.bold, fontSize: 14, color: ed.onSurfaceVariant },
  hintBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: ed.outlineVariant, backgroundColor: ed.surface, padding: 12 },
  list: { borderRadius: 14, borderWidth: 1, borderColor: ed.surfaceVariant, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#fff' },
  listBorder: { borderTopWidth: 1, borderTopColor: ed.surfaceVariant },
  rowAmount: { fontFamily: fonts.bold, fontSize: 14, color: ed.onSurface },
  chip: { borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontFamily: fonts.semi, fontSize: 11 },
  bankForm: { borderRadius: 16, borderWidth: 1, borderColor: ed.surfaceVariant, backgroundColor: ed.surface, padding: 12, gap: 10 },
  bankBox: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, borderColor: ed.surfaceVariant, backgroundColor: ed.surface, padding: 12 },
  bankIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: ed.primaryFixed, alignItems: 'center', justifyContent: 'center' },
  bankName: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
  smallBtn: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: ed.outlineVariant, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  smallBtnText: { fontFamily: fonts.semi, fontSize: 13, color: ed.primary },
  historyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: ed.surfaceVariant },
  dayLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.8, color: ed.outline, backgroundColor: ed.surface, paddingHorizontal: 16, paddingVertical: 7 },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  txIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontFamily: fonts.semi, fontSize: 14, color: ed.onSurface },
  txAmount: { fontFamily: fonts.bold, fontSize: 14 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, maxHeight: '92%' },
  closeBtn: { position: 'absolute', right: 0, top: 0, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 22, color: ed.onSurface, marginTop: 4 },
  sheetAmount: { fontFamily: fonts.extra, fontSize: 28, color: ed.primary },
  qr: { width: 230, height: 270, alignSelf: 'center', borderRadius: 16, borderWidth: 1, borderColor: ed.surfaceVariant, backgroundColor: '#fff' },
  infoBox: { backgroundColor: ed.surface, borderRadius: 16, borderWidth: 1, borderColor: ed.surfaceVariant, padding: 14, gap: 9 },
  infoValue: { fontFamily: fonts.bold, fontSize: 13.5, color: ed.onSurface, flexShrink: 1 },
  pulseHint: { fontFamily: fonts.medium, fontSize: 12, color: '#8B4C09', textAlign: 'center' },
  submittedBox: { backgroundColor: '#FFF8E6', borderRadius: 16, borderWidth: 1, borderColor: '#D6C28F', padding: 14, gap: 8 },
  submittedTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: '#5C4106' },
  submittedText: { fontFamily: fonts.body, fontSize: 12.5, color: '#5C4106', lineHeight: 18 },
});
