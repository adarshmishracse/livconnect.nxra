import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TouchableOpacity } from 'react-native';
import { CardShadow, UI } from '../../constants/colors';

interface CardProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  elevation?: 'none' | 'sm' | 'md';
  bordered?: boolean;
  onPress?: () => void;
}

export function Card({
  children,
  title,
  subtitle,
  headerRight,
  footer,
  style,
  contentStyle,
  elevation = 'sm',
  bordered = false,
  onPress,
}: CardProps) {
  const Wrapper: any = onPress ? TouchableOpacity : View;
  return (
    <Wrapper
      onPress={onPress}
      activeOpacity={0.8}
      style={[styles.card, elevation !== 'none' && CardShadow, elevation === 'md' && styles.md, bordered && styles.bordered, style]}
    >
      {(title || subtitle || headerRight) && (
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {!!title && <Text style={styles.title}>{title}</Text>}
            {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
          </View>
          {headerRight && <View>{headerRight}</View>}
        </View>
      )}
      <View style={[styles.content, contentStyle]}>{children}</View>
      {footer && <View style={styles.footer}>{footer}</View>}
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16 },
  md: { shadowOpacity: 0.12, shadowRadius: 14 },
  bordered: { borderWidth: 1, borderColor: UI.border },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4,
  },
  headerLeft: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: UI.text },
  subtitle: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  content: { padding: 16 },
  footer: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEF2F7' },
});
