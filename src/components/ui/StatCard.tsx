import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CardShadow, Product, Tone, UI } from '../../constants/colors';
import { formatNumber, formatCurrency } from '../../utils/formatters';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface StatCardProps {
  title: string;
  value: number | string;
  subtitle?: string;
  icon?: React.ReactNode;
  iconName?: IconName;
  color?: string;
  iconColor?: string;
  tinted?: boolean;
  format?: 'number' | 'currency' | 'text' | 'percentage';
  change?: number;
  compact?: boolean;
  style?: object;
  onPress?: () => void;
}

export function StatCard({
  title,
  value,
  subtitle,
  icon,
  iconName,
  color,
  iconColor,
  tinted = false,
  format = 'number',
  change,
  compact = false,
  style,
  onPress,
}: StatCardProps) {
  const c = color ?? iconColor ?? Product.blueBright;
  const display = typeof value === 'string' ? value
    : format === 'currency' ? formatCurrency(value)
    : format === 'percentage' ? `${value}%`
    : format === 'text' ? String(value)
    : formatNumber(value);

  const iconEl = iconName
    ? <Ionicons name={iconName} size={20} color={c} />
    : typeof icon === 'string' ? <Text style={{ fontSize: 18 }}>{icon}</Text> : icon;

  const Wrapper: any = onPress ? TouchableOpacity : View;
  return (
    <Wrapper
      onPress={onPress}
      activeOpacity={0.8}
      style={[styles.card, tinted ? { backgroundColor: c + '14' } : CardShadow, compact && styles.compact, style]}
    >
      <View style={styles.header}>
        {iconEl ? <View style={[styles.iconBox, { backgroundColor: tinted ? '#FFFFFF' : c + '1A' }]}>{iconEl}</View> : <View />}
        {change !== undefined && (
          <View style={[styles.change, { backgroundColor: change >= 0 ? Tone.success.bg : Tone.error.bg }]}>
            <Ionicons name={change >= 0 ? 'arrow-up' : 'arrow-down'} size={11} color={change >= 0 ? Tone.success.fg : Tone.error.fg} />
            <Text style={[styles.changeText, { color: change >= 0 ? Tone.success.fg : Tone.error.fg }]}>{Math.abs(change)}%</Text>
          </View>
        )}
      </View>
      <Text style={[styles.value, { color: tinted ? c : UI.text }]} numberOfLines={1} adjustsFontSizeToFit>{display}</Text>
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      {!!subtitle && <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>}
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, flex: 1, minWidth: 140 },
  compact: { padding: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  iconBox: { width: 38, height: 38, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  change: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 20 },
  changeText: { fontSize: 11, fontWeight: '700' },
  value: { fontSize: 22, fontWeight: '800', marginBottom: 2 },
  title: { fontSize: 12, color: UI.textMuted, fontWeight: '600' },
  subtitle: { fontSize: 11, color: UI.textFaint, marginTop: 2 },
});
