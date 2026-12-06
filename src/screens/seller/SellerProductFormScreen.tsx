import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { ImagePlus, Star, X } from 'lucide-react-native';
import {
  ApiError,
  authApi,
  productsApi,
  sellerApi,
  sellerSubscriptionApi,
  type ProductCondition,
  type ReputationInfo,
  type SellerSubscriptionData,
  type UploadFile,
} from '@/api/rewore';
import { TopupSheet } from '@/components/TopupSheet';
import { ed } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useToastStore } from '@/stores/toastStore';
import { errorText, imageUrl, vnd } from '@/utils/rewore';
import { imageAssetToFile } from '@/utils/images';
import { Btn, CATEGORY_OPTIONS, CONDITIONS, Card, Chips, Field, Notice, SellerStackHeader, digits, k, moneyInput, num } from './kit';

type Availability = 'available' | 'upcoming_drop';
type Slide = { kind: 'existing'; url: string } | { kind: 'new'; file: UploadFile };
type Errors = Partial<Record<'title' | 'description' | 'price' | 'category' | 'condition' | 'images', string>>;

const MAX_IMAGES = 10;
const MAX_BYTES = 5 * 1024 * 1024;
const parseTags = (v: string) =>
  v
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 10);

export function SellerProductFormScreen({ id }: { id?: string }) {
  const insets = useSafeAreaInsets();
  const show = useToastStore((s) => s.show);
  const [form, setForm] = useState({ title: '', description: '', price: '', category: '', condition: '' as ProductCondition | '', brand: '', size: '', color: '', tags: '' });
  const [availability, setAvailability] = useState<Availability>('available');
  const [lockedAvailability, setLockedAvailability] = useState(false);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(Boolean(id));
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [feeRate, setFeeRate] = useState(5);
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [reputation, setReputation] = useState<ReputationInfo | null>(null);
  const [topupFor, setTopupFor] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      sellerApi.stats().then((r) => setFeeRate(r.data.platformFees.rate)).catch(() => undefined);
      sellerSubscriptionApi.get().then((r) => setSub(r.data)).catch(() => undefined);
      authApi.reputation().then((r) => setReputation(r.data)).catch(() => undefined);
      if (!id) return;
      productsApi
        .get(id)
        .then((res) => {
          const p = res.data;
          setForm({
            title: p.title,
            description: p.description ?? '',
            price: num(p.price),
            category: p.category,
            condition: p.condition,
            brand: p.brand ?? '',
            size: p.size ?? '',
            color: p.color ?? '',
            tags: (p.tags ?? []).join(', '),
          });
          setAvailability(p.availabilityStatus === 'upcoming_drop' ? 'upcoming_drop' : 'available');
          setLockedAvailability(p.availabilityStatus !== 'available' && p.availabilityStatus !== 'upcoming_drop' && Boolean(p.availabilityStatus));
          setSlides((p.images ?? []).map((url) => ({ kind: 'existing' as const, url })));
        })
        .catch((err) => show(errorText(err, 'Không tải được sản phẩm.'), 'error'))
        .finally(() => setLoading(false));
    }, [id, show])
  );

  const set = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const price = Number(digits(form.price));
  const fee = Math.round((price * feeRate) / 100);
  const premium = sub?.effectivePlan === 'PREMIUM';
  const freeLimit = sub?.monthlyFreeProductLimit ?? 25;
  const freeUsed = sub?.monthlyUsedCount ?? 0;
  const freeRemaining = sub?.monthlyRemaining ?? Math.max(0, freeLimit - freeUsed);
  const freeLimitReached = !id && Boolean(sub && !premium && freeUsed >= freeLimit);
  const lowReputation = !id && reputation ? reputation.score < reputation.minToSell : false;

  const pickImages = async () => {
    const room = MAX_IMAGES - slides.length;
    if (room <= 0) return show(`Tối đa ${MAX_IMAGES} ảnh.`, 'info');
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return show('Cần quyền truy cập thư viện ảnh.', 'error');
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 0.85 });
    if (res.canceled) return;
    const ok = res.assets.filter((a) => !a.fileSize || a.fileSize <= MAX_BYTES);
    if (ok.length < res.assets.length) show('Một số ảnh lớn hơn 5MB đã bị bỏ qua.', 'info');
    setSlides((list) => [...list, ...ok.slice(0, room).map((a) => ({ kind: 'new' as const, file: imageAssetToFile(a) }))]);
    setErrors((e) => ({ ...e, images: undefined }));
  };

  const validate = () => {
    const next: Errors = {};
    if (form.title.trim().length < 3) next.title = 'Tên sản phẩm tối thiểu 3 ký tự.';
    if (form.description.trim().length < 10) next.description = 'Mô tả tối thiểu 10 ký tự.';
    if (!price || price <= 0) next.price = 'Giá phải là số dương.';
    if (!form.category) next.category = 'Chọn loại đồ.';
    if (!form.condition) next.condition = 'Chọn tình trạng sản phẩm.';
    if (!slides.length) next.images = 'Nên tải ít nhất 1 ảnh sản phẩm.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    setSubmitError('');
    if (!validate()) return;
    if (freeLimitReached) return setSubmitError('Bạn đã dùng hết lượt đăng miễn phí tháng này. Nâng cấp Premium để đăng không giới hạn.');
    setSubmitting(true);
    const base = {
      title: form.title.trim(),
      description: form.description.trim(),
      price,
      category: form.category,
      condition: form.condition as ProductCondition,
      images: slides.map((s) => (s.kind === 'existing' ? s.url : s.file)),
      brand: form.brand.trim(),
      size: form.size.trim(),
      color: form.color.trim(),
      tags: parseTags(form.tags),
    };
    try {
      if (id) {
        await productsApi.update(id, { ...base, ...(!lockedAvailability ? { availabilityStatus: availability } : {}) });
        show('Đã cập nhật sản phẩm.', 'success');
      } else {
        await productsApi.create({
          ...base,
          brand: base.brand || undefined,
          size: base.size || undefined,
          color: base.color || undefined,
          availabilityStatus: availability,
        });
        show('Đã đăng sản phẩm thành công.', 'success');
      }
      router.replace('/seller/products');
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) setTopupFor(fee);
      else setSubmitError(errorText(err, id ? 'Không thể cập nhật sản phẩm. Vui lòng thử lại.' : 'Không thể đăng sản phẩm. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  };

  const removeSlide = (i: number) =>
    Alert.alert('Bỏ ảnh', 'Bỏ ảnh này khỏi album?', [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Bỏ ảnh', style: 'destructive', onPress: () => setSlides((list) => list.filter((_, idx) => idx !== i)) },
    ]);
  const makeCover = (i: number) => setSlides((list) => [list[i], ...list.filter((_, idx) => idx !== i)]);

  return (
    <View style={k.root}>
      <SellerStackHeader title={id ? 'Sửa sản phẩm' : 'Đăng sản phẩm'} fallback="/seller/products" />
      {loading ? (
        <ActivityIndicator color={ed.primary} style={{ marginTop: 40 }} />
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
            {!id ? (
              premium ? (
                <Notice tone="ok">Gói Seller Premium: đăng sản phẩm không giới hạn.</Notice>
              ) : sub ? (
                <Notice tone={freeLimitReached ? 'error' : 'warn'} action="Nâng cấp Premium" onAction={() => router.push('/seller/premium')}>
                  {`Gói FREE: đã đăng ${freeUsed}/${freeLimit} món tháng này${freeLimitReached ? ' — đã hết lượt.' : ` (còn ${freeRemaining}).`}`}
                </Notice>
              ) : null
            ) : null}
            {reputation && !id ? (
              <Notice tone={lowReputation ? 'error' : 'ok'}>
                {`Điểm uy tín của bạn: ${reputation.score}. ${lowReputation ? `Bạn cần từ ${reputation.minToSell} điểm mới đăng bán được.` : `Đủ điều kiện đăng bán (tối thiểu ${reputation.minToSell} điểm).`}`}
              </Notice>
            ) : null}

            {/* Album ảnh */}
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={s.cardTitle}>Album ảnh</Text>
                <Text style={k.muted}>{slides.length}/{MAX_IMAGES}</Text>
              </View>
              <Text style={k.muted}>Tối đa 10 ảnh, mỗi ảnh ≤ 5MB. Chạm ảnh để đặt làm ảnh bìa.</Text>
              <View style={s.album}>
                {slides.map((sl, i) => (
                  <TouchableOpacity key={sl.kind === 'existing' ? sl.url : sl.file.uri} style={s.slide} activeOpacity={0.85} onPress={() => makeCover(i)}>
                    <Image source={{ uri: sl.kind === 'existing' ? imageUrl(sl.url) : sl.file.uri }} style={s.slideImg} />
                    {i === 0 ? (
                      <View style={s.cover}>
                        <Star size={10} color="#fff" fill="#fff" />
                        <Text style={s.coverText}>Bìa</Text>
                      </View>
                    ) : null}
                    <TouchableOpacity style={s.remove} onPress={() => removeSlide(i)} hitSlop={6}>
                      <X size={12} color="#fff" strokeWidth={3} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))}
                {slides.length < MAX_IMAGES ? (
                  <TouchableOpacity style={[s.slide, s.add]} onPress={pickImages}>
                    <ImagePlus size={22} color={ed.primary} />
                    <Text style={s.addText}>Thêm ảnh</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {errors.images ? <Text style={k.error}>{errors.images}</Text> : null}
            </Card>

            {/* Thông tin */}
            <Card>
              <Text style={s.cardTitle}>Thông tin sản phẩm</Text>
              <Field label="Tên sản phẩm" value={form.title} onChangeText={(v) => set('title', v)} placeholder="Ví dụ: Áo khoác bomber nâu gạch" error={errors.title} maxLength={120} />
              <Field
                label="Mô tả"
                value={form.description}
                onChangeText={(v) => set('description', v)}
                placeholder="Mô tả chất liệu, form dáng, tình trạng và lưu ý nhỏ nếu có"
                multiline
                error={errors.description}
                counter={`${form.description.length}/2000`}
                maxLength={2000}
              />
              <Field label="Giá bán (₫)" value={form.price} onChangeText={(v) => set('price', moneyInput(v))} keyboardType="number-pad" placeholder="0" error={errors.price} />
              {price > 0 ? (
                <Text style={k.muted}>
                  Phí sàn {feeRate}% = {vnd(fee)} · Bạn nhận ≈ <Text style={k.strong}>{vnd(price - fee)}</Text>
                </Text>
              ) : null}
              <Text style={k.label}>Danh mục</Text>
              <Chips options={CATEGORY_OPTIONS} value={form.category} onChange={(v) => set('category', v)} />
              {errors.category ? <Text style={k.error}>{errors.category}</Text> : null}
              <Text style={k.label}>Tình trạng</Text>
              <Chips options={CONDITIONS} value={form.condition} onChange={(v) => set('condition', v)} />
              {errors.condition ? <Text style={k.error}>{errors.condition}</Text> : null}
            </Card>

            <Card>
              <Text style={s.cardTitle}>Chi tiết thêm</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Thương hiệu" value={form.brand} onChangeText={(v) => set('brand', v)} placeholder="Không bắt buộc" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Size" value={form.size} onChangeText={(v) => set('size', v)} placeholder="S, M, 38..." />
                </View>
              </View>
              <Field label="Màu sắc" value={form.color} onChangeText={(v) => set('color', v)} placeholder="Kem, nâu, đen..." />
              <Field label="Thẻ tìm kiếm" value={form.tags} onChangeText={(v) => set('tags', v)} placeholder="đồ si, áo khoác, basic" hint="Cách nhau bằng dấu phẩy, tối đa 10 thẻ." />
              <Text style={k.label}>Loại mở bán</Text>
              {lockedAvailability ? (
                <Text style={k.muted}>Món đã bán hoặc đang được giữ nên không đổi loại mở bán được.</Text>
              ) : (
                <Chips
                  options={[
                    { value: 'available' as Availability, label: 'Đăng bán ngay' },
                    { value: 'upcoming_drop' as Availability, label: 'Sắp mở bán (Drop)' },
                  ]}
                  value={availability}
                  onChange={setAvailability}
                />
              )}
            </Card>

            {submitError ? <Notice tone="error">{submitError}</Notice> : null}
          </ScrollView>
          <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
            <Btn title="Huỷ" variant="ghost" onPress={() => router.back()} style={{ flex: 1 }} />
            <Btn
              title={id ? 'Lưu thay đổi' : availability === 'upcoming_drop' ? 'Đăng lịch Drop' : 'Đăng bán ngay'}
              onPress={submit}
              loading={submitting}
              disabled={freeLimitReached || lowReputation}
              style={{ flex: 2 }}
            />
          </View>
        </KeyboardAvoidingView>
      )}
      <TopupSheet
        visible={topupFor !== null}
        required={topupFor ?? 0}
        reason="Số dư ví không đủ để trả phí đăng bán."
        action="đăng món"
        onClose={() => setTopupFor(null)}
        onPaid={() => {
          setTopupFor(null);
          void submit();
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  cardTitle: { fontFamily: fonts.serifSemi, fontSize: 17, color: ed.onSurface },
  album: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slide: { width: 92, height: 92, borderRadius: 14, overflow: 'hidden', backgroundColor: ed.surfaceVariant },
  slideImg: { width: '100%', height: '100%' },
  cover: { position: 'absolute', left: 6, bottom: 6, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(151,66,38,0.92)', borderRadius: 99, paddingHorizontal: 7, paddingVertical: 2 },
  coverText: { fontFamily: fonts.bold, fontSize: 10, color: '#fff' },
  remove: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(35,26,17,0.7)', alignItems: 'center', justifyContent: 'center' },
  add: { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: ed.primaryFixedDim, backgroundColor: ed.surfaceLow },
  addText: { fontFamily: fonts.semi, fontSize: 11.5, color: ed.primary },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: ed.surface, borderTopWidth: 1, borderTopColor: ed.surfaceVariant },
});
