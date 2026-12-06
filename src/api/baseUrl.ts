import Constants from 'expo-constants';
import { Platform } from 'react-native';

const FALLBACK = 'http://localhost:3001';

// localhost / 127.x / 10.x / 172.16-31.x / 192.168.x — địa chỉ chỉ dùng khi dev.
const isLocalHost = (host: string) =>
  host === 'localhost' ||
  /^127\./.test(host) ||
  /^10\./.test(host) ||
  /^192\.168\./.test(host) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(host);

/**
 * URL backend. Khi chạy dev trên điện thoại (Expo Go / dev build), IP LAN trong .env rất hay
 * lệch khi đổi Wi-Fi → đăng nhập treo. Nên nếu .env trỏ về địa chỉ nội bộ, lấy luôn IP máy đang
 * chạy Metro (hostUri) và giữ nguyên cổng của .env. URL production (https://...) giữ nguyên.
 */
export function resolveApiBaseUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL || FALLBACK).replace(/\/+$/, '');
  if (Platform.OS === 'web' || !__DEV__) return configured;

  const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
  if (!metroHost) return configured;

  const match = configured.match(/^(https?:\/\/)([^/:]+)(:\d+)?(.*)$/);
  if (!match) return configured;
  const [, protocol, host, port = '', rest] = match;
  if (!isLocalHost(host) || host === metroHost) return configured;
  return `${protocol}${metroHost}${port}${rest}`;
}

export const API_URL = resolveApiBaseUrl();
