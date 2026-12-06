import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, Copy, Crown, MessageCircle, X } from 'lucide-react-native';
import {
  sellerSubscriptionApi,
  type SellerPaymentInstruction,
  type SellerSubscriptionData,
  type SellerSubscriptionHistoryRow,
} from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { copyText, dateTime, errorText, vnd } from '@/utils/rewore';
import { Btn, Card, Notice, SellerStackHeader, k } from './kit';

const SUBTITLE: Record<number, string> = {
  1: 'Linh hoạt dùng thử đầy đủ quyền lợi trong 30 ngày',
  3: 'Lựa chọn cân đối cho Shop mở phiên đấu giá đều đặn',
  6: 'Ổn định lịch Drop, ưu tiên kinh doanh dài hạn',
  12: 'Trọn 1 năm vận hành Shop chuyên nghiệp trên sàn',
};
const BADGE: Record<number, string> = { 3: 'Phổ biến', 12: 'Cả năm' };
const HISTORY_UI: Record<string, { label: string; bg: string; fg: string }> = {
  APPROVED: { label: 'ĐÃ DUYỆT', bg: '#E7EFD9', fg: '#3D4A22' },
  REJECTED: { label: 'TỪ CHỐI', bg: '#FFDAD6', fg: '#93000A' },
  PENDING: { label: 'CHỜ DUYỆT', bg: '#FFF1E0', fg: '#7B4A10' },
};
const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN') : '—');

export function SellerPremiumScreen() {
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [history, setHistory] = useState<SellerSubscriptionHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [months, setMonths] = useState(3);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [payment, setPayment] = useState<SellerPaymentInstruction | null>(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const synced = useRef(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mySeq = seq.current;
    try {
      const res = await sellerSubscriptionApi.get();
      if (mySeq !== seq.current) return null;
      setSub(res.data);
      setHistory(res.history ?? []);
      if (res.data.pendingRequest && res.data.pendingPaymentInstruction) {
        setRequestId(res.data.pendingRequest.id);
        setPayment(res.data.pendingPaymentInstruction);
        if (!synced.current) {
          setMonths(res.data.pendingRequest.durationMonths);
          synced.current = true;
        }
      } else {
        setRequestId(null);
        setPayment(null);
      }
      return res.data;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  // Khi mã QR đang mở: kiểm tra mỗi 5 giây để biết Admin/SePay đã kích hoạt gói chưa (giống web).
  useEffect(() => {
    if (!requestId || !payment) return;
    const t = setInterval(async () => {
      const latest = await load();
      if (latest?.effectivePlan === 'PREMIUM' && !latest.pendingRequest) {
        setPayment(null);
        setRequestId(null);
        setFeedback({ type: 'ok', text: 'Gói Premium của shop đã được kích hoạt thành công!' });
      }
    }, 5000);
    return () => clearInterval(t);
  }, [requestId, payment, load]);

  const premium = sub?.effectivePlan === 'PREMIUM';
  const expiresAt = sub?.subscriptionExpiresAt ?? sub?.expiresAt ?? null;
  const monthly = sub?.premiumMonthlyPrice ?? sub?.monthlyPriceVnd ?? 75000;
  const options = sub?.durationPricing ?? [1, 3, 6, 12].map((m) => ({ months: m, amount: monthly * m, label: `${m} tháng` }));
  const selected = options.find((o) => o.months === months) ?? options[0];
  const pending = sub?.pendingRequest ?? null;
  const pendingReported = Boolean(pending?.note?.trim());
  const freeLimit = sub?.monthlyFreeProductLimit ?? 25;
  const freeUsed = sub?.monthlyUsedCount ?? 0;
  const auctionLimit = sub?.monthlyAuctionLimit ?? 4;
  const auctionsUsed = sub?.monthlyAuctionsUsed ?? 0;

  const createQr = async (m = months) => {
    const mySeq = ++seq.current;
    setBusy(true);
    setFeedback(null);
    setChatId(null);
    try {
      const res = await sellerSubscriptionApi.createRequest(m);
      if (mySeq !== seq.current) return;
      setRequestId(res.data.id);
      setPayment(res.paymentInstruction);
      await load();
    } catch (err) {
      if (mySeq === seq.current) setFeedback({ type: 'err', text: errorText(err, 'Không thể tạo mã QR thanh toán.') });
    } finally {
      if (mySeq === seq.current) setBusy(false);
    }
  };

  const selectMonths = (m: number) => {
    setMonths(m);
    if (payment && pending && !pendingReported && m !== pending.durationMonths) void createQr(m);
  };

  const report = async () => {
    if (!requestId || reporting) return;
    setReporting(true);
    setFeedback(null);
    try {
      const res = await sellerSubscriptionApi.reportPayment(requestId, note.trim() || undefined);
      if (res.conversationId) setChatId(res.conversationId);
      setFeedback({ type: 'ok', text: res.message });
      setNote('');
      await load();
    } catch (err) {
      setFeedback({ type: 'err', text: errorText(err, 'Không thể gửi báo cáo cho Admin.') });
    } finally {
      setReporting(false);
    }
  };

  const cancelPlan = () =>
    Alert.alert('Huỷ gói Premium', 'Bạn chắc chắn muốn hủy gói Premium về lại gói FREE ngay lập tức?', [
      { text: 'Không', style: 'cancel' },
      {
        text: 'Huỷ gói',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            const res = await sellerSubscriptionApi.cancelPlan();
            setFeedback({ type: 'ok', text: res.message });
            await load();
          } catch (err) {
            setFeedback({ type: 'err', text: errorText(err, 'Không thể hủy gói Premium.') });
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  if (loading) {
    return (
      <View style={k.root}>
        <SellerStackHeader title="Gói Premium" fallback="/seller/more" />
        <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} />
      </View>
    );
  }

  return (
    <View style={k.root}>
      <SellerStackHeader title="Gói Premium" fallback="/seller/more" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {/* Gói hiện tại */}
        <LinearGradient colors={premium ? ['#3A2A12', '#7A5A1E'] : ['#974226', '#B65A3C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Crown size={20} color={premium ? '#F6D77A' : '#fff'} />
            <Text style={s.heroKicker}>{premium ? 'SELLER PRO · PREMIUM' : 'GÓI FREE'}</Text>
          </View>
          <Text style={s.heroTitle}>{premium ? `Hết hạn ${fmtDate(expiresAt)}` : 'Vô thời hạn'}</Text>
          <Text style={s.heroBody}>
            {premium
              ? `Đăng bán không giới hạn · Đấu giá ${auctionsUsed}/${auctionLimit} phiên tháng này. Mua thêm bất kỳ lúc nào — thời hạn tự cộng dồn.`
              : `Đang dùng gói cơ bản (${freeUsed}/${freeLimit} sản phẩm tháng này). Nâng cấp để mở bán không giới hạn & mở phiên Đấu giá.`}
          </Text>
          {!premium ? (
            <View style={s.bar}>
              <View style={[s.barFill, { width: `${Math.min(100, Math.round((freeUsed / Math.max(1, freeLimit)) * 100))}%` }]} />
            </View>
          ) : null}
        </LinearGradient>

        {feedback ? <Notice tone={feedback.type === 'ok' ? 'ok' : 'error'}>{feedback.text}</Notice> : null}
        {chatId ? <Btn title="Xem tin nhắn với Admin" variant="secondary" icon={<MessageCircle size={16} color={ed.onSurface} />} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: chatId } })} /> : null}

        {/* So sánh quyền lợi */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Benefit title="FREE" items={[`Đăng tối đa ${freeLimit} món/tháng`, 'Nhắn tin với người mua', 'Quản lý đơn & ví']} minus={['Không mở được Đấu giá', 'Không có huy hiệu SELLER PRO']} />
          <Benefit title="PREMIUM" highlight items={['Đăng không giới hạn', `Tối đa ${auctionLimit} phiên Đấu giá/tháng`, 'Huy hiệu SELLER PRO', 'Thanh toán VietQR, Admin kích hoạt nhanh']} />
        </View>

        {/* Chọn gói */}
        <Text style={k.sectionTitle}>{premium ? 'Mua thêm / cộng dồn gói' : 'Nâng cấp gói mới'}</Text>
        {options.map((o) => {
          const on = o.months === selected.months;
          return (
            <TouchableOpacity key={o.months} style={[s.option, on && s.optionOn]} onPress={() => selectMonths(o.months)} activeOpacity={0.9}>
              <View style={[s.radio, on && s.radioOn]}>{on ? <Check size={12} color="#fff" strokeWidth={3} /> : null}</View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={s.optionTitle}>{o.label}</Text>
                  {BADGE[o.months] ? <Text style={s.optionBadge}>{BADGE[o.months]}</Text> : null}
                </View>
                <Text style={k.muted}>{SUBTITLE[o.months] ?? `Sử dụng đặc quyền Premium trong ${o.label}`}</Text>
              </View>
              <Text style={s.optionPrice}>{vnd(o.amount)}</Text>
            </TouchableOpacity>
          );
        })}

        {pending ? (
          <Text style={k.muted}>
            Yêu cầu hiện tại: <Text style={k.strong}>Premium {pending.durationMonths} tháng</Text> · {pendingReported ? 'ĐÃ BÁO CÁO ADMIN' : 'chờ chuyển khoản'}
            {premium && expiresAt ? ` · (+${pending.durationMonths} tháng cộng dồn vào hạn ${fmtDate(expiresAt)})` : ''}
          </Text>
        ) : null}

        {!pending || selected.months !== pending.durationMonths ? (
          <Btn
            title={busy ? 'Đang tạo mã VietQR...' : premium ? `Mua thêm +${selected.label} · ${vnd(selected.amount)}` : `Chọn gói ${selected.label} · Tạo mã VietQR`}
            loading={busy}
            onPress={() => createQr(selected.months)}
          />
        ) : null}

        {/* Thông tin chuyển khoản */}
        {payment ? (
          <Card>
            <Text style={k.sectionTitle}>Chuyển khoản VietQR</Text>
            <Text style={k.muted}>Quét mã bằng app ngân hàng. Sau khi chuyển, bấm “Báo cáo đã chuyển khoản” để Admin kiểm tra và kích hoạt gói.</Text>
            {payment.qrUrl ? <Image source={{ uri: payment.qrUrl }} style={s.qr} resizeMode="contain" /> : null}
            <InfoRow label="Ngân hàng" value={payment.bankName} />
            <InfoRow label="Số tài khoản" value={payment.accountNumber} copy />
            <InfoRow label="Chủ tài khoản" value={payment.accountName} />
            <InfoRow label="Số tiền" value={vnd(payment.amount)} copyValue={String(payment.amount)} copy />
            <InfoRow label="Nội dung CK" value={payment.transferContent} copy />
            {pendingReported ? (
              <Notice tone="ok">Bạn đã báo cáo chuyển khoản. Admin sẽ kiểm tra và kích hoạt gói — trang này tự cập nhật.</Notice>
            ) : null}
            <TextInput style={[k.input, { minHeight: 70, textAlignVertical: 'top' }]} value={note} onChangeText={setNote} placeholder="Ví dụ: Đã CK từ Vietcombank - Nguyễn Văn A" placeholderTextColor={ed.outline} multiline />
            <Btn title={reporting ? 'Đang gửi báo cáo...' : pendingReported ? 'Gửi cập nhật ghi chú cho Admin' : 'Báo cáo đã chuyển khoản cho Admin'} loading={reporting} onPress={report} />
          </Card>
        ) : null}

        {premium ? <Btn title="Huỷ gói Premium" variant="danger" onPress={cancelPlan} disabled={busy} /> : null}

        {/* Lịch sử */}
        <Text style={k.sectionTitle}>Lịch sử nâng cấp</Text>
        {history.length === 0 ? (
          <Text style={k.muted}>Chưa có giao dịch nâng cấp gói Premium nào.</Text>
        ) : (
          history.map((h) => {
            const ui = HISTORY_UI[h.status] ?? HISTORY_UI.PENDING;
            return (
              <View key={h.id} style={s.hist}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.optionTitle}>Premium {h.durationMonths} tháng · {vnd(h.amount ?? 0)}</Text>
                  <Text style={k.muted}>{dateTime(h.createdAt)}{h.paymentReference ? ` · ${h.paymentReference}` : ''}</Text>
                  {h.rejectedReason ? <Text style={[k.muted, { color: ed.error }]}>Lý do: {h.rejectedReason}</Text> : null}
                </View>
                <View style={[k.pill, { backgroundColor: ui.bg }]}>
                  <Text style={[k.pillText, { color: ui.fg }]}>{h.status === 'PENDING' && h.note?.trim() ? 'ĐÃ BÁO CÁO' : ui.label}</Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );

  function InfoRow({ label, value, copy, copyValue }: { label: string; value: string; copy?: boolean; copyValue?: string }) {
    return (
      <View style={s.info}>
        <Text style={[k.muted, { width: 100 }]}>{label}</Text>
        <Text style={[s.infoValue, { flex: 1 }]} selectable>{value}</Text>
        {copy ? (
          <TouchableOpacity hitSlop={8} onPress={() => { void copyText(copyValue ?? value, `Đã sao chép ${label.toLowerCase()}`); }}>
            <Copy size={16} color={ed.primary} />
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }
}

function Benefit({ title, items, minus = [], highlight }: { title: string; items: string[]; minus?: string[]; highlight?: boolean }) {
  return (
    <View style={[s.benefit, highlight && { borderColor: ed.primary, backgroundColor: ed.surfaceLow }]}>
      <Text style={[s.benefitTitle, highlight && { color: ed.primary }]}>{title}</Text>
      {items.map((t) => (
        <View key={t} style={s.benefitRow}>
          <Check size={13} color={ed.tertiary} strokeWidth={3} />
          <Text style={s.benefitText}>{t}</Text>
        </View>
      ))}
      {minus.map((t) => (
        <View key={t} style={s.benefitRow}>
          <X size={13} color={ed.outline} strokeWidth={3} />
          <Text style={[s.benefitText, { color: ed.outline }]}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, gap: 8 },
  heroKicker: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.2, color: '#fff' },
  heroTitle: { fontFamily: fonts.serifSemi, fontSize: 26, color: '#fff' },
  heroBody: { fontFamily: fonts.body, fontSize: 13, color: 'rgba(255,255,255,0.88)', lineHeight: 19 },
  bar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden', marginTop: 4 },
  barFill: { height: 6, backgroundColor: '#fff' },
  benefit: { flex: 1, borderRadius: 16, borderWidth: 1, borderColor: ed.outlineVariant, backgroundColor: ed.card, padding: 12, gap: 6 },
  benefitTitle: { fontFamily: fonts.extra, fontSize: 13, letterSpacing: 1, color: ed.onSurface },
  benefitRow: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  benefitText: { flex: 1, fontFamily: fonts.body, fontSize: 12, color: ed.onSurfaceVariant, lineHeight: 16 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: ed.card, borderRadius: 16, padding: 14, borderWidth: 1.5, borderColor: 'transparent', ...edShadow },
  optionOn: { borderColor: ed.primary },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: ed.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: ed.primary, borderColor: ed.primary },
  optionTitle: { fontFamily: fonts.bold, fontSize: 14.5, color: ed.onSurface },
  optionBadge: { fontFamily: fonts.bold, fontSize: 10.5, color: ed.onPrimaryFixedVariant, backgroundColor: ed.primaryFixed, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
  optionPrice: { fontFamily: fonts.extra, fontSize: 15, color: ed.primary },
  qr: { width: 220, height: 220, alignSelf: 'center', borderRadius: 12, backgroundColor: '#fff' },
  info: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: ed.surfaceVariant },
  infoValue: { fontFamily: fonts.semi, fontSize: 13.5, color: ed.onSurface },
  hist: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: ed.card, borderRadius: 14, padding: 12, ...edShadow },
});
