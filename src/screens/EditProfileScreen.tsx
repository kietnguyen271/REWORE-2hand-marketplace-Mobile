import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Camera, CheckCircle2, ImagePlus, Trash2 } from 'lucide-react-native';
import { usersApi, type UploadFile } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { imageAssetToFile } from '@/utils/images';
import { errorText, imageUrl } from '@/utils/rewore';

// Giống form "Chỉnh sửa hồ sơ" bên web (profile → Cài đặt) và giới hạn của PUT /api/users/:id.
const NAME_MAX = 80;
const PHONE_MAX = 20;
const ADDRESS_MAX = 300;
const BIO_MAX = 300;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

type EditableUser = {
  id: string;
  name?: string;
  email: string;
  avatar?: string | null;
  bio?: string | null;
  phone?: string | null;
  address?: string | null;
  isVerified?: boolean;
};

const mergeUser = (data: object) =>
  useAuthStore.setState((s) => ({ user: s.user ? ({ ...s.user, ...data } as unknown as typeof s.user) : s.user }));

export function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user) as EditableUser | null;
  const show = useToastStore((s) => s.show);
  const initial = { name: user?.name ?? '', phone: user?.phone ?? '', address: user?.address ?? '', bio: user?.bio ?? '' };
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  if (!user) {
    return (
      <View style={[sty.root, { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }]}>
        <Text style={sty.title}>Bạn chưa đăng nhập</Text>
        <TouchableOpacity style={sty.saveBtn} onPress={() => router.replace('/(auth)/login')}>
          <Text style={sty.saveText}>Đăng nhập</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => form[k].trim() !== initial[k].trim());
  const set = (key: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [key]: v }));

  const goBack = () => {
    const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));
    if (!dirty) return leave();
    Alert.alert('Bỏ thay đổi?', 'Những gì bạn vừa sửa chưa được lưu.', [
      { text: 'Ở lại', style: 'cancel' },
      { text: 'Bỏ thay đổi', style: 'destructive', onPress: leave },
    ]);
  };

  const uploadAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    if (asset.fileSize && asset.fileSize > MAX_AVATAR_BYTES) return show('Ảnh tối đa 5MB.', 'error');
    setAvatarBusy(true);
    try {
      // Trên web expo-image-picker trả sẵn File; trên điện thoại gửi {uri,name,type} qua FormData.
      const file = (Platform.OS === 'web' && asset.file ? asset.file : imageAssetToFile(asset)) as unknown as UploadFile;
      const res = await usersApi.uploadAvatar(file);
      mergeUser(res.data);
      show(res.message || 'Đã cập nhật ảnh đại diện.', 'success');
    } catch (err) {
      show(errorText(err, 'Không tải ảnh lên được.'), 'error');
    } finally {
      setAvatarBusy(false);
    }
  };

  const pickFrom = async (source: 'library' | 'camera') => {
    const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return show(source === 'camera' ? 'Cần quyền camera để chụp ảnh.' : 'Cần quyền truy cập ảnh.', 'error');
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85 };
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled && result.assets[0]) await uploadAsset(result.assets[0]);
  };

  const removeAvatar = () =>
    Alert.alert('Xoá ảnh đại diện?', 'Hồ sơ sẽ hiện chữ cái đầu của tên.', [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Xoá ảnh',
        style: 'destructive',
        onPress: async () => {
          setAvatarBusy(true);
          try {
            const res = await usersApi.removeAvatar();
            mergeUser({ ...res.data, avatar: null });
            show(res.message || 'Đã xoá ảnh đại diện.', 'success');
          } catch (err) {
            show(errorText(err, 'Không xoá được ảnh.'), 'error');
          } finally {
            setAvatarBusy(false);
          }
        },
      },
    ]);

  const changeAvatar = () => {
    if (Platform.OS === 'web') return void pickFrom('library');
    Alert.alert('Ảnh đại diện', 'JPG, PNG hoặc WEBP, tối đa 5MB.', [
      { text: 'Chụp ảnh', onPress: () => void pickFrom('camera') },
      { text: 'Chọn từ thư viện', onPress: () => void pickFrom('library') },
      { text: 'Huỷ', style: 'cancel' },
    ]);
  };

  const save = async () => {
    const name = form.name.trim();
    if (name.length < 2) return show('Tên tối thiểu 2 ký tự.', 'error');
    setSaving(true);
    try {
      const res = await usersApi.update(user.id, {
        name,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        bio: form.bio.trim() || null,
      });
      mergeUser(res.data);
      show('Đã lưu thay đổi.', 'success');
      if (router.canGoBack()) router.back();
    } catch (err) {
      show(errorText(err, 'Không lưu được hồ sơ.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const avatar = user.avatar ? imageUrl(user.avatar) : null;
  const initialLetter = (form.name || user.name || user.email).trim().charAt(0).toUpperCase();

  return (
    <View style={sty.root}>
      <StatusBar barStyle="dark-content" />
      <View style={[sty.header, { paddingTop: insets.top + 6 }]}>
        <TouchableOpacity style={sty.iconBtn} onPress={goBack} accessibilityLabel="Quay lại">
          <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={sty.title}>Chỉnh sửa hồ sơ</Text>
        <View style={sty.iconBtn} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120, gap: 18 }} keyboardShouldPersistTaps="handled">
          {/* Ảnh đại diện */}
          <View style={{ alignItems: 'center', gap: 6 }}>
            <View>
              {avatar ? (
                <Image source={{ uri: avatar }} style={sty.avatar} />
              ) : (
                <View style={[sty.avatar, { alignItems: 'center', justifyContent: 'center', backgroundColor: ed.primaryFixed }]}>
                  <Text style={sty.avatarInitial}>{initialLetter}</Text>
                </View>
              )}
              <TouchableOpacity style={sty.cameraBtn} onPress={changeAvatar} disabled={avatarBusy} accessibilityLabel="Đổi ảnh đại diện">
                {avatarBusy ? <ActivityIndicator size="small" color="#fff" /> : <Camera size={16} color="#fff" strokeWidth={2.2} />}
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <TouchableOpacity style={sty.linkBtn} onPress={changeAvatar} disabled={avatarBusy}>
                <ImagePlus size={15} color={ed.primary} strokeWidth={2} />
                <Text style={sty.linkText}>Đổi ảnh đại diện</Text>
              </TouchableOpacity>
              {avatar ? (
                <TouchableOpacity style={sty.linkBtn} onPress={removeAvatar} disabled={avatarBusy}>
                  <Trash2 size={15} color={ed.onSurfaceVariant} strokeWidth={2} />
                  <Text style={[sty.linkText, { color: ed.onSurfaceVariant }]}>Xoá ảnh</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={sty.hint}>JPG, PNG hoặc WEBP, tối đa 5MB.</Text>
          </View>

          {/* Thông tin cá nhân */}
          <View style={sty.card}>
            <Text style={sty.cardTitle}>Thông tin cá nhân</Text>
            <Field label="Tên hiển thị" value={form.name} onChange={set('name')} max={NAME_MAX} autoCapitalize="words" />
            <Field label="Giới thiệu" value={form.bio} onChange={set('bio')} max={BIO_MAX} multiline counter placeholder="Vài dòng về bạn" />
          </View>

          {/* Liên hệ & nhận hàng */}
          <View style={sty.card}>
            <Text style={sty.cardTitle}>Liên hệ & nhận hàng</Text>
            <View style={{ gap: 6 }}>
              <Text style={sty.label}>Email</Text>
              <View style={sty.readonlyRow}>
                <Text style={sty.readonlyText} numberOfLines={1}>{user.email}</Text>
                {user.isVerified ? (
                  <View style={sty.verifiedChip}>
                    <CheckCircle2 size={13} color={ed.onTertiaryFixedVariant} strokeWidth={2.2} />
                    <Text style={sty.verifiedText}>Đã xác thực</Text>
                  </View>
                ) : null}
              </View>
              <Text style={sty.hint}>Email dùng để đăng nhập, không đổi được.</Text>
            </View>
            <Field label="Số điện thoại" value={form.phone} onChange={set('phone')} max={PHONE_MAX} keyboardType="phone-pad" placeholder="0901 234 567" />
            <Field label="Địa chỉ nhận hàng" value={form.address} onChange={set('address')} max={ADDRESS_MAX} multiline placeholder="Số nhà, đường, phường, quận, tỉnh/thành" hint="Tự điền sẵn khi bạn thanh toán đơn hàng." />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[sty.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[sty.saveBtn, (!dirty || saving) && { opacity: 0.55 }]} onPress={save} disabled={!dirty || saving} activeOpacity={0.9}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={sty.saveText}>{dirty ? 'Lưu thay đổi' : 'Chưa có thay đổi'}</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  max,
  multiline,
  counter,
  placeholder,
  hint,
  keyboardType,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  multiline?: boolean;
  counter?: boolean;
  placeholder?: string;
  hint?: string;
  keyboardType?: 'phone-pad';
  autoCapitalize?: 'words';
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={sty.label}>{label}</Text>
        {counter ? <Text style={sty.hint}>{value.length}/{max}</Text> : null}
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        maxLength={max}
        multiline={multiline}
        placeholder={placeholder}
        placeholderTextColor={ed.outline}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize ?? 'sentences'}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[sty.input, focused && { borderColor: ed.onSurface }, multiline && { minHeight: 84, textAlignVertical: 'top', paddingTop: 12 }]}
      />
      {hint ? <Text style={sty.hint}>{hint}</Text> : null}
    </View>
  );
}

const sty = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 8, backgroundColor: 'rgba(255,248,245,0.97)', ...edShadow, shadowOpacity: 0.04 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface },
  avatar: { width: 92, height: 92, borderRadius: 46, backgroundColor: ed.surfaceContainer },
  avatarInitial: { fontFamily: fonts.serif, fontSize: 36, color: ed.primary },
  cameraBtn: { position: 'absolute', right: -2, bottom: -2, width: 34, height: 34, borderRadius: 17, backgroundColor: ed.primaryContainer, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: ed.surface },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 99 },
  linkText: { fontFamily: fonts.semi, fontSize: 13.5, color: ed.primary },
  card: { backgroundColor: ed.card, borderRadius: 16, padding: 18, gap: 16, ...edShadow },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, color: ed.onSurface },
  label: { fontFamily: fonts.semi, fontSize: 13, color: ed.onSurfaceVariant },
  hint: { fontFamily: fonts.body, fontSize: 12, color: ed.outline },
  input: { minHeight: 48, borderWidth: 1, borderColor: ed.outlineVariant, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: ed.surface, fontFamily: fonts.body, fontSize: 15, color: ed.onSurface },
  readonlyRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingHorizontal: 14, backgroundColor: ed.surfaceLow },
  readonlyText: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: ed.onSurfaceVariant },
  verifiedChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: ed.tertiaryFixed, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  verifiedText: { fontFamily: fonts.semi, fontSize: 11.5, color: ed.onTertiaryFixedVariant },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: ed.surface, ...edShadow, shadowOffset: { width: 0, height: -6 } },
  saveBtn: { minHeight: 50, borderRadius: 99, backgroundColor: ed.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },
});
