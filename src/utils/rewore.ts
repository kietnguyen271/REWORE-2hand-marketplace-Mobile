import * as Clipboard from 'expo-clipboard';
import { ApiError, apiAssetUrl } from '@/api/rewore';
import { useToastStore } from '@/stores/toastStore';

export const vnd = (value?: number | null) =>
  typeof value === 'number' && !Number.isNaN(value)
    ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value)
    : '—';

export const errorText = (error: unknown, fallback = 'Có lỗi xảy ra. Vui lòng thử lại.') =>
  error instanceof ApiError ? error.message : error instanceof Error && error.message === 'Network request failed' ? 'Không kết nối được server.' : fallback;

export const imageUrl = (value?: string | null) => apiAssetUrl(value) || undefined;

export async function copyText(text: string, label = 'Đã sao chép') {
  await Clipboard.setStringAsync(text);
  useToastStore.getState().show(label, 'success');
}

export const ORDER_STATUS_VI: Record<string, string> = {
  PENDING: 'Chờ thanh toán',
  CONFIRMED: 'Đã thanh toán',
  PAID: 'Đã thanh toán',
  SHIPPED: 'Đang giao',
  DELIVERED: 'Đã giao',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã huỷ',
  REFUNDED: 'Đã hoàn tiền',
};

export const dateTime = (iso?: string | null) =>
  iso
    ? new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso))
    : '';
