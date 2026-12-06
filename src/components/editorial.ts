// Bảng màu + bóng đổ "editorial" lấy từ bản thiết kế Stitch (Material tokens), dùng chung cho Home, phòng đấu giá, chi tiết sản phẩm.
export const ed = {
  surface: '#FFF8F5',
  surfaceLow: '#FFF1E8',
  surfaceContainer: '#FEEADC',
  surfaceHigh: '#F8E5D6',
  surfaceVariant: '#F2DFD1',
  card: '#FFFFFF',
  onSurface: '#231A11',
  onSurfaceVariant: '#55433D',
  outline: '#88726C',
  outlineVariant: '#DBC1B9',
  primary: '#974226',
  primaryContainer: '#B65A3C',
  primaryFixed: '#FFDBD0',
  primaryFixedDim: '#FFB59E',
  onPrimaryFixed: '#3A0B00',
  onPrimaryFixedVariant: '#7B2E14',
  secondaryContainer: '#EDE1D2',
  onSecondaryContainer: '#6B6357',
  tertiary: '#556138',
  tertiaryFixed: '#DAE9B5',
  onTertiaryFixed: '#151F01',
  onTertiaryFixedVariant: '#3F4B25',
  error: '#BA1A1A',
};

export const edShadow = {
  shadowColor: '#231A11',
  shadowOpacity: 0.07,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
};

export const CONDITION_VI: Record<string, string> = { NEW: 'Mới', LIKE_NEW: 'Như mới', GOOD: 'Tốt', FAIR: 'Khá', POOR: 'Cũ' };

export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return 'Vừa xong';
  if (s < 3600) return `${Math.floor(s / 60) || 1} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  return `${Math.floor(s / 86400)} ngày trước`;
}
