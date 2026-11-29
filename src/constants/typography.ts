import { Platform } from 'react-native';

export const FontFamily = {
  regular: Platform.select({ ios: 'System', android: 'Roboto', default: 'System' }),
  medium: Platform.select({ ios: 'System', android: 'Roboto-Medium', default: 'System' }),
  semiBold: Platform.select({ ios: 'System', android: 'Roboto-Medium', default: 'System' }),
  bold: Platform.select({ ios: 'System', android: 'Roboto-Bold', default: 'System' }),
  mono: Platform.select({ ios: 'Courier', android: 'monospace', default: 'monospace' }),
};

export const FontSize = {
  xs: 11,
  sm: 12,
  base: 14,
  md: 15,
  lg: 16,
  xl: 18,
  '2xl': 20,
  '3xl': 24,
  '4xl': 28,
  '5xl': 32,
  '6xl': 36,
};

export const FontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semiBold: '600' as const,
  bold: '700' as const,
  extraBold: '800' as const,
};

export const LineHeight = {
  tight: 1.2,
  snug: 1.375,
  normal: 1.5,
  relaxed: 1.625,
  loose: 2,
};

export const TextStyle = {
  h1: { fontSize: FontSize['4xl'], fontWeight: FontWeight.bold, lineHeight: FontSize['4xl'] * LineHeight.tight },
  h2: { fontSize: FontSize['3xl'], fontWeight: FontWeight.bold, lineHeight: FontSize['3xl'] * LineHeight.tight },
  h3: { fontSize: FontSize['2xl'], fontWeight: FontWeight.semiBold, lineHeight: FontSize['2xl'] * LineHeight.snug },
  h4: { fontSize: FontSize.xl, fontWeight: FontWeight.semiBold, lineHeight: FontSize.xl * LineHeight.snug },
  h5: { fontSize: FontSize.lg, fontWeight: FontWeight.semiBold, lineHeight: FontSize.lg * LineHeight.normal },
  bodyLg: { fontSize: FontSize.md, fontWeight: FontWeight.regular, lineHeight: FontSize.md * LineHeight.normal },
  body: { fontSize: FontSize.base, fontWeight: FontWeight.regular, lineHeight: FontSize.base * LineHeight.normal },
  bodySm: { fontSize: FontSize.sm, fontWeight: FontWeight.regular, lineHeight: FontSize.sm * LineHeight.normal },
  label: { fontSize: FontSize.base, fontWeight: FontWeight.medium, lineHeight: FontSize.base * LineHeight.normal },
  labelSm: { fontSize: FontSize.sm, fontWeight: FontWeight.medium, lineHeight: FontSize.sm * LineHeight.normal },
  caption: { fontSize: FontSize.xs, fontWeight: FontWeight.regular, lineHeight: FontSize.xs * LineHeight.normal },
  button: { fontSize: FontSize.base, fontWeight: FontWeight.semiBold, lineHeight: FontSize.base * LineHeight.normal },
  buttonSm: { fontSize: FontSize.sm, fontWeight: FontWeight.semiBold, lineHeight: FontSize.sm * LineHeight.normal },
  overline: { fontSize: FontSize.xs, fontWeight: FontWeight.semiBold, letterSpacing: 0.5, textTransform: 'uppercase' as const },
};
