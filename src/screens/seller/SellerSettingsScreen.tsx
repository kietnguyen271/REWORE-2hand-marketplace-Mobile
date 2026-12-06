import { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, sellerApi, type SellerShopProfile } from '@/api/rewore';
import { BankPicker } from '@/components/BankPicker';
import { ed } from '@/components/editorial';
import { useToastStore } from '@/stores/toastStore';
import { errorText } from '@/utils/rewore';
import { Btn, Card, Field, Notice, SellerStackHeader, k } from './kit';

type Form = { shopName: string; bio: string; pickupAddress: string; bankName: string; bankAccountName: string; bankAccountNumber: string };
const fromProfile = (p: SellerShopProfile): Form => ({
  shopName: p.shopName ?? '',
  bio: p.user?.bio ?? '',
  pickupAddress: p.pickupAddress === 'Chưa cập nhật' ? '' : p.pickupAddress ?? '',
  bankName: p.bankName ?? '',
  bankAccountName: p.bankAccountName ?? '',
  bankAccountNumber: p.bankAccountNumber ?? '',
});

export function SellerSettingsScreen() {
  const insets = useSafeAreaInsets();
  const show = useToastStore((s) => s.show);
  const [profile, setProfile] = useState<SellerShopProfile | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  useFocusEffect(
    useCallback(() => {
      sellerApi
        .shopProfile()
        .then((r) => {
          setProfile(r.data);
          setForm((f) => f ?? fromProfile(r.data));
        })
        .catch((err) => setMessage({ type: 'error', text: errorText(err, 'Không tải được thông tin cửa hàng.') }))
        .finally(() => setLoading(false));
    }, [])
  );

  const canEdit = profile?.canEdit ?? false;
  const set = (key: keyof Form, v: string) => setForm((f) => (f ? { ...f, [key]: v } : f));
  const err = (key: keyof Form) => fieldErrors[key]?.[0];

  const save = async () => {
    if (!form || !canEdit) return;
    if (form.shopName.trim().length < 2) return setFieldErrors({ shopName: ['Tên shop tối thiểu 2 ký tự.'] });
    setSaving(true);
    setMessage(null);
    setFieldErrors({});
    try {
      const res = await sellerApi.updateShopProfile({
        shopName: form.shopName.trim(),
        bio: form.bio.trim(),
        pickupAddress: form.pickupAddress.trim(),
        bankName: form.bankName,
        bankAccountName: form.bankAccountName.trim().toUpperCase(),
        bankAccountNumber: form.bankAccountNumber.replace(/\s/g, ''),
      });
      setProfile(res.data);
      setForm(fromProfile(res.data));
      setMessage({ type: 'ok', text: res.message || 'Đã lưu cài đặt cửa hàng.' });
      show('Đã lưu cài đặt cửa hàng.', 'success');
    } catch (e) {
      if (e instanceof ApiError) {
        setFieldErrors(e.errors ?? {});
        setMessage({ type: 'error', text: e.message });
      } else setMessage({ type: 'error', text: 'Không thể lưu cài đặt. Vui lòng thử lại.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={k.root}>
      <SellerStackHeader title="Cài đặt shop" fallback="/seller/more" />
      {loading || !form ? (
        loading ? <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} /> : <View style={{ padding: 16 }}>{message ? <Notice tone="error">{message.text}</Notice> : null}</View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 110 }} keyboardShouldPersistTaps="handled">
            <Text style={k.muted}>Cấu hình hồ sơ cửa hàng, địa chỉ lấy hàng và tài khoản nhận tiền.</Text>
            {!canEdit ? <Notice>Chỉ chủ shop mới được chỉnh sửa thông tin cửa hàng.</Notice> : null}
            {message ? <Notice tone={message.type === 'ok' ? 'ok' : 'error'}>{message.text}</Notice> : null}
            <Card>
              <Text style={k.sectionTitle}>Hồ sơ cửa hàng</Text>
              <Field label="Tên shop" value={form.shopName} onChangeText={(v) => set('shopName', v)} maxLength={80} editable={canEdit} error={err('shopName')} />
              <Field label="Giới thiệu / slogan" value={form.bio} onChangeText={(v) => set('bio', v)} maxLength={300} multiline editable={canEdit} counter={`${form.bio.length}/300`} error={err('bio')} />
              <Field label="Địa chỉ lấy hàng" value={form.pickupAddress} onChangeText={(v) => set('pickupAddress', v)} placeholder="Địa chỉ shipper đến lấy hàng" editable={canEdit} error={err('pickupAddress')} />
            </Card>
            <Card>
              <Text style={k.sectionTitle}>Tài khoản nhận tiền</Text>
              <Text style={k.muted}>Người mua chuyển khoản thẳng vào tài khoản này khi đặt hàng (mã VietQR tạo theo thông tin bên dưới).</Text>
              <BankPicker value={form.bankName} onChange={(v) => canEdit && set('bankName', v)} />
              {err('bankName') ? <Text style={k.error}>{err('bankName')}</Text> : null}
              <Field label="Số tài khoản" value={form.bankAccountNumber} onChangeText={(v) => set('bankAccountNumber', v.replace(/[^\d\s]/g, ''))} keyboardType="number-pad" editable={canEdit} error={err('bankAccountNumber')} />
              <Field label="Tên chủ tài khoản" value={form.bankAccountName} onChangeText={(v) => set('bankAccountName', v)} autoCapitalize="characters" placeholder="NGUYEN VAN A" editable={canEdit} error={err('bankAccountName')} />
            </Card>
            <Card>
              <Text style={k.sectionTitle}>Gói Seller Premium</Text>
              <Text style={k.muted}>Quản lý gói, chuyển khoản VietQR; gói kích hoạt khi sàn nhận được tiền.</Text>
              <Btn title="Mở trang Premium" variant="secondary" onPress={() => router.push('/seller/premium')} />
            </Card>
          </ScrollView>
          {canEdit ? (
            <View style={{ padding: 16, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: ed.surfaceVariant, backgroundColor: ed.surface }}>
              <Btn title="Lưu cài đặt" onPress={save} loading={saving} />
            </View>
          ) : null}
        </KeyboardAvoidingView>
      )}
    </View>
  );
}
