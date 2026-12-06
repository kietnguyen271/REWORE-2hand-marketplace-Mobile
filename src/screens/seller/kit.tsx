// Bộ khung UI dùng chung cho kênh người bán (seller) trên mobile — cùng bảng màu editorial với phần người mua.
import type { ReactNode } from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View, type TextInputProps, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import type { ProductCondition } from '@/api/rewore';
import { ed, edShadow } from '@/components/editorial';
import { fonts } from '@/components/theme';

export const CATEGORY_OPTIONS = [
  { value: 'Jackets', label: 'Áo khoác' },
  { value: 'Hoodies', label: 'Áo nỉ & áo len' },
  { value: 'Shirts', label: 'Áo thun & sơ mi' },
  { value: 'Dresses', label: 'Đầm & váy' },
  { value: 'Denim', label: 'Quần' },
  { value: 'Bags', label: 'Túi & balo' },
  { value: 'Accessories', label: 'Giày & phụ kiện' },
];

export const CONDITIONS: { value: ProductCondition; label: string }[] = [
  { value: 'NEW', label: 'Mới' },
  { value: 'LIKE_NEW', label: 'Như mới' },
  { value: 'GOOD', label: 'Tốt' },
  { value: 'FAIR', label: 'Khá' },
  { value: 'POOR', label: 'Cũ' },
];

export const PRODUCT_STATUS_UI: Record<string, { label: string; bg: string; fg: string }> = {
  ACTIVE: { label: 'Đang bán', bg: '#E7EFD9', fg: '#3D4A22' },
  PENDING_REVIEW: { label: 'Chờ duyệt', bg: '#FFF1E0', fg: '#7B4A10' },
  REJECTED: { label: 'Bị từ chối', bg: '#FFDAD6', fg: '#93000A' },
  SOLD: { label: 'Đã bán', bg: ed.secondaryContainer, fg: ed.onSecondaryContainer },
  AUCTION: { label: 'Đang đấu giá', bg: ed.primaryFixed, fg: ed.onPrimaryFixedVariant },
  HIDDEN: { label: 'Đã ẩn', bg: ed.surfaceVariant, fg: ed.onSurfaceVariant },
  INACTIVE: { label: 'Tạm ẩn', bg: ed.surfaceVariant, fg: ed.onSurfaceVariant },
  REMOVED: { label: 'Đã xoá', bg: ed.surfaceVariant, fg: ed.onSurfaceVariant },
};

export const digits = (v: string) => v.replace(/\D/g, '');
export const num = (v: number) => new Intl.NumberFormat('vi-VN').format(Math.round(v || 0));
export const moneyInput = (v: string) => (digits(v) ? num(Number(digits(v))) : '');

export function goBack(fallback: string = '/seller') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as never);
}

/** Đầu trang của tab seller: tiêu đề serif lớn + phụ đề, nút phải tuỳ chọn. */
export function SellerTabHeader({ kicker, title, sub, right }: { kicker?: string; title: string; sub?: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[k.tabHeader, { paddingTop: insets.top + 10 }]}>
      <StatusBar barStyle="dark-content" />
      <View style={{ flex: 1, gap: 2 }}>
        {kicker ? <Text style={k.kicker}>{kicker}</Text> : null}
        <Text style={k.tabTitle}>{title}</Text>
        {sub ? <Text style={k.tabSub}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** Đầu trang có nút quay lại (màn con trong stack seller). */
export function SellerStackHeader({ title, fallback, right }: { title: string; fallback?: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[k.stackHeader, { paddingTop: insets.top + 6 }]}>
      <StatusBar barStyle="dark-content" />
      <TouchableOpacity style={k.iconBtn} onPress={() => goBack(fallback)} accessibilityLabel="Quay lại">
        <ArrowLeft size={22} color={ed.onSurface} strokeWidth={2} />
      </TouchableOpacity>
      <Text style={k.stackTitle} numberOfLines={1}>{title}</Text>
      <View style={k.iconBtn}>{right}</View>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[k.card, style as ViewStyle]}>{children}</View>;
}

export function SectionTitle({ children, action, onAction }: { children: string; action?: string; onAction?: () => void }) {
  return (
    <View style={k.sectionRow}>
      <Text style={k.sectionTitle}>{children}</Text>
      {action ? (
        <TouchableOpacity onPress={onAction} hitSlop={8}>
          <Text style={k.sectionAction}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function Pill({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View style={[k.pill, { backgroundColor: bg }]}>
      <Text style={[k.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T | ''; onChange: (v: T) => void }) {
  return (
    <View style={k.chips}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <TouchableOpacity key={o.value} style={[k.chip, on && k.chipOn]} onPress={() => onChange(o.value)}>
            <Text style={[k.chipText, on && k.chipTextOn]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function Field({ label, hint, error, counter, style, ...input }: TextInputProps & { label: string; hint?: string; error?: string; counter?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={k.label}>{label}</Text>
        {counter ? <Text style={k.hint}>{counter}</Text> : null}
      </View>
      <TextInput
        placeholderTextColor={ed.outline}
        {...input}
        style={[k.input, input.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }, error ? { borderColor: ed.error } : null, style]}
      />
      {error ? <Text style={k.error}>{error}</Text> : hint ? <Text style={k.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Btn({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
  small,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: ViewStyle;
  small?: boolean;
}) {
  const bg = variant === 'primary' ? ed.primary : variant === 'danger' ? '#FFDAD6' : variant === 'secondary' ? ed.secondaryContainer : 'transparent';
  const fg = variant === 'primary' ? '#fff' : variant === 'danger' ? '#93000A' : variant === 'secondary' ? ed.onSurface : ed.primary;
  return (
    <TouchableOpacity
      style={[k.btn, small && k.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }, variant === 'ghost' && { borderWidth: 1, borderColor: ed.outlineVariant }, style]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
    >
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon}
      <Text style={[k.btnText, small && { fontSize: 13 }, { color: fg }]}>{title}</Text>
    </TouchableOpacity>
  );
}

export function Notice({ tone = 'warn', children, action, onAction }: { tone?: 'warn' | 'ok' | 'error' | 'info'; children: ReactNode; action?: string; onAction?: () => void }) {
  const c =
    tone === 'ok'
      ? { bg: '#F2F6E6', bd: '#BECC9B', fg: '#3D4A22' }
      : tone === 'error'
        ? { bg: '#FFF0EE', bd: '#E7B2AA', fg: '#93000A' }
        : tone === 'info'
          ? { bg: ed.surfaceLow, bd: ed.outlineVariant, fg: ed.onSurfaceVariant }
          : { bg: '#FFF2DE', bd: '#F3CCA0', fg: '#7B4A10' };
  return (
    <View style={[k.notice, { backgroundColor: c.bg, borderColor: c.bd }]}>
      {typeof children === 'string' ? <Text style={[k.noticeText, { color: c.fg }]}>{children}</Text> : children}
      {action ? (
        <TouchableOpacity onPress={onAction} hitSlop={6}>
          <Text style={[k.noticeAction]}>{action} →</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function Empty({ icon, title, body, action, onAction }: { icon?: ReactNode; title: string; body?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={k.empty}>
      {icon}
      <Text style={k.emptyTitle}>{title}</Text>
      {body ? <Text style={k.emptyBody}>{body}</Text> : null}
      {action ? <Btn title={action} onPress={onAction} style={{ marginTop: 6, paddingHorizontal: 22 }} /> : null}
    </View>
  );
}

export const k = StyleSheet.create({
  root: { flex: 1, backgroundColor: ed.surface },
  tabHeader: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 20, paddingBottom: 12 },
  kicker: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.4, color: ed.primary, textTransform: 'uppercase' },
  tabTitle: { fontFamily: fonts.serifSemi, fontSize: 28, color: ed.onSurface },
  tabSub: { fontFamily: fonts.body, fontSize: 13, color: ed.outline, lineHeight: 18 },
  stackHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 4 },
  stackTitle: { flex: 1, textAlign: 'center', fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: ed.card, borderRadius: 18, padding: 16, gap: 10, ...edShadow },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  sectionTitle: { fontFamily: fonts.serifSemi, fontSize: 19, color: ed.onSurface },
  sectionAction: { fontFamily: fonts.semi, fontSize: 13, color: ed.primary },
  pill: { alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 },
  pillText: { fontFamily: fonts.semi, fontSize: 11 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 99, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: ed.card, borderWidth: 1, borderColor: ed.outlineVariant },
  chipOn: { backgroundColor: ed.primary, borderColor: ed.primary },
  chipText: { fontFamily: fonts.semi, fontSize: 12.5, color: ed.onSurfaceVariant },
  chipTextOn: { color: '#fff' },
  label: { fontFamily: fonts.semi, fontSize: 13, color: ed.onSurface },
  hint: { fontFamily: fonts.body, fontSize: 12, color: ed.outline, lineHeight: 17 },
  error: { fontFamily: fonts.medium, fontSize: 12, color: ed.error },
  input: { backgroundColor: ed.card, borderWidth: 1, borderColor: ed.outlineVariant, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontFamily: fonts.body, fontSize: 15, color: ed.onSurface },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 99, paddingHorizontal: 18, minHeight: 48 },
  btnSmall: { minHeight: 38, paddingHorizontal: 14 },
  btnText: { fontFamily: fonts.bold, fontSize: 14.5 },
  notice: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 },
  noticeText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  noticeAction: { fontFamily: fonts.bold, fontSize: 13, color: ed.primary },
  empty: { alignItems: 'center', gap: 10, paddingTop: 48, paddingHorizontal: 28 },
  emptyTitle: { fontFamily: fonts.serifSemi, fontSize: 20, color: ed.onSurface, textAlign: 'center' },
  emptyBody: { fontFamily: fonts.body, fontSize: 13.5, color: ed.outline, textAlign: 'center', lineHeight: 19 },
  muted: { fontFamily: fonts.body, fontSize: 12.5, color: ed.outline, lineHeight: 18 },
  body: { fontFamily: fonts.body, fontSize: 14, color: ed.onSurfaceVariant, lineHeight: 20 },
  strong: { fontFamily: fonts.bold, color: ed.onSurface },
  price: { fontFamily: fonts.extra, fontSize: 15, color: ed.primary },
  thumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: ed.surfaceVariant },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
