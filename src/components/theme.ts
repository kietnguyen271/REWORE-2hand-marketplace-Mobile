import { Platform } from 'react-native';

export const colors = {
  ivory: '#F8F1E7',
  paper: '#FFFDF8',
  card: '#FFFFFF',
  ink: '#2E251F',
  muted: '#7A6D64',
  line: '#E4D8CC',
  terracotta: '#A64F3C',
  terracottaDark: '#803728',
  sage: '#6F7F62',
  gold: '#B58A44',
  danger: '#B44135',
};

export const typography = {
  heading: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }),
  body: Platform.select({ ios: 'System', android: 'sans-serif', default: 'sans-serif' }),
};

// Font editorial (nạp ở src/app/_layout.tsx). Dùng fontFamily, không kèm fontWeight để Android không đổi sang font hệ thống.
export const fonts = {
  serif: 'PlayfairDisplay_700Bold',
  serifSemi: 'PlayfairDisplay_600SemiBold',
  body: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semi: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extra: 'Manrope_800ExtraBold',
};

export const spacing = {
  screen: 18,
};
