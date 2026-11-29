import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../constants/colors';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
type Size = 'sm' | 'md' | 'lg';
type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface ButtonProps {
  onPress: () => void;
  title?: string;
  label?: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  icon?: IconName;
  iconRight?: IconName;
  style?: object;
}

const VARIANTS: Record<Variant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: Product.blueBright, fg: '#FFFFFF' },
  secondary: { bg: UI.tint, fg: Product.blue },
  outline: { bg: '#FFFFFF', fg: Product.blue, border: '#CBD5E1' },
  ghost: { bg: 'transparent', fg: Product.blue },
  danger: { bg: '#DC2626', fg: '#FFFFFF' },
  success: { bg: '#16A34A', fg: '#FFFFFF' },
};

const SIZES: Record<Size, { h: number; px: number; font: number; icon: number; radius: number }> = {
  sm: { h: 38, px: 14, font: 13, icon: 16, radius: 10 },
  md: { h: 52, px: 20, font: 15, icon: 19, radius: 14 },
  lg: { h: 56, px: 24, font: 16, icon: 20, radius: 14 },
};

export function Button({
  onPress,
  title,
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  icon,
  iconRight,
  style,
}: ButtonProps) {
  const text = title ?? label ?? '';
  const isDisabled = disabled || loading;
  const v = VARIANTS[variant];
  const s = SIZES[size];

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.8}
      style={[
        styles.base,
        { height: s.h, paddingHorizontal: s.px, borderRadius: s.radius, backgroundColor: v.bg },
        v.border ? { borderWidth: 1, borderColor: v.border } : null,
        variant === 'primary' && styles.primaryShadow,
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={v.fg} />
      ) : (
        <View style={styles.content}>
          {leftIcon && <View style={styles.iconLeft}>{leftIcon}</View>}
          {icon && <Ionicons name={icon} size={s.icon} color={v.fg} style={styles.iconLeft} />}
          <Text style={[styles.text, { color: v.fg, fontSize: s.font }]}>{text}</Text>
          {iconRight && <Ionicons name={iconRight} size={s.icon} color={v.fg} style={styles.iconRight} />}
          {rightIcon && <View style={styles.iconRight}>{rightIcon}</View>}
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  primaryShadow: {
    shadowColor: Product.blueBright, shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  content: { flexDirection: 'row', alignItems: 'center' },
  iconLeft: { marginRight: 8 },
  iconRight: { marginLeft: 8 },
  fullWidth: { width: '100%' },
  disabled: { opacity: 0.5 },
  text: { fontWeight: '700' },
});
