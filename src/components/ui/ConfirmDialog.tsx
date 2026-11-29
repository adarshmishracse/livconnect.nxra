import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '../../constants/colors';
import { FontSize, FontWeight } from '../../constants/typography';
import { Spacing } from '../../constants/spacing';
import { Modal } from './Modal';
import { Button } from './Button';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmVariant?: 'primary' | 'danger';
  loading?: boolean;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  confirmVariant = 'primary',
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} onClose={onCancel} type="center" showCloseButton={false}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      <View style={styles.actions}>
        <Button
          onPress={onCancel}
          title={cancelLabel}
          variant="outline"
          size="md"
          fullWidth
        />
        <View style={styles.gap} />
        <Button
          onPress={onConfirm}
          title={confirmLabel}
          variant={confirmVariant}
          size="md"
          fullWidth
          loading={loading}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: Colors.gray[900],
    marginBottom: Spacing[2],
    textAlign: 'center',
  },
  message: {
    fontSize: FontSize.base,
    color: Colors.gray[600],
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: Spacing[6],
  },
  actions: { flexDirection: 'row' },
  gap: { width: Spacing[3] },
});
