import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../constants/colors';
import { Button } from './Button';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface EmptyProps {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
  iconName?: IconName;
}

export function Empty({ title, message, actionLabel, onAction, icon, iconName = 'file-tray-outline' }: EmptyProps) {
  const custom = typeof icon === 'string' ? null : icon;
  return (
    <View style={styles.container}>
      <View style={styles.circle}>
        {custom ?? <Ionicons name={iconName} size={32} color={Product.blue} />}
      </View>
      <Text style={styles.title}>{title}</Text>
      {!!message && <Text style={styles.message}>{message}</Text>}
      {actionLabel && onAction && (
        <View style={styles.action}>
          <Button onPress={onAction} title={actionLabel} size="sm" icon="add" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, minHeight: 220 },
  circle: { width: 72, height: 72, borderRadius: 36, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  title: { fontSize: 16, fontWeight: '700', color: UI.text, textAlign: 'center', marginBottom: 6 },
  message: { fontSize: 13, color: UI.textMuted, textAlign: 'center', lineHeight: 19 },
  action: { marginTop: 18 },
});
