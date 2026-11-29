import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Tone } from '../../constants/colors';

type BadgeVariant = 'success' | 'error' | 'warning' | 'info' | 'default' | 'primary' | 'purple';
type BadgeSize = 'sm' | 'md';

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  style?: object;
}

const VARIANT_COLORS: Record<BadgeVariant, { bg: string; fg: string }> = {
  success: Tone.success,
  error: Tone.error,
  warning: Tone.warning,
  info: Tone.info,
  primary: Tone.info,
  purple: Tone.purple,
  default: Tone.neutral,
};

export function Badge({ label, variant = 'default', size = 'md', dot = false, style }: BadgeProps) {
  const c = VARIANT_COLORS[variant];
  const text = label ? label.charAt(0).toUpperCase() + label.slice(1).replace(/_/g, ' ') : label;
  return (
    <View style={[styles.badge, size === 'sm' ? styles.sm : styles.md, { backgroundColor: c.bg }, style]}>
      {dot && <View style={[styles.dot, { backgroundColor: c.fg }]} />}
      <Text style={[styles.text, size === 'sm' ? styles.textSm : styles.textMd, { color: c.fg }]}>{text}</Text>
    </View>
  );
}

export function statusBadgeVariant(status: string): BadgeVariant {
  const map: Record<string, BadgeVariant> = {
    active: 'success',
    inactive: 'default',
    suspended: 'error',
    expired: 'warning',
    pending: 'warning',
    cancelled: 'error',
    paused: 'purple',
    completed: 'success',
    success: 'success',
    paid: 'success',
    failed: 'error',
    refunded: 'default',
    present: 'success',
    absent: 'error',
    late: 'warning',
    available: 'success',
    allocated: 'primary',
    occupied: 'error',
    booked: 'error',
    reserved: 'warning',
    blocked: 'error',
    maintenance: 'warning',
    issued: 'info',
    returned: 'success',
    overdue: 'error',
    lost: 'error',
  };
  return map[status] ?? 'default';
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, alignSelf: 'flex-start' },
  sm: { paddingHorizontal: 8, paddingVertical: 2 },
  md: { paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  text: { fontWeight: '700' },
  textSm: { fontSize: 10.5 },
  textMd: { fontSize: 12 },
});
