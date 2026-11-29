import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { UI, Tone, CardShadow } from '../../constants/colors';
import { ActionButton, Field, type IconName } from './primitives';

/**
 * Bottom-sheet confirmation. Set `inputLabel` to collect a reason/remark (required when
 * `inputRequired`); `onConfirm` receives the typed text.
 */
export function ConfirmSheet({
  visible, title, message, confirmLabel = 'Confirm', destructive, icon, loading,
  inputLabel, inputPlaceholder, inputRequired, secureInput, onConfirm, onClose, children,
}: {
  visible: boolean; title: string; message?: string; confirmLabel?: string; destructive?: boolean; icon?: IconName;
  loading?: boolean; inputLabel?: string; inputPlaceholder?: string; inputRequired?: boolean; secureInput?: boolean;
  onConfirm: (text: string) => void; onClose: () => void; children?: React.ReactNode;
}) {
  const [text, setText] = useState('');
  useEffect(() => { if (visible) setText(''); }, [visible]);
  const tone = destructive ? Tone.error : Tone.info;
  const blocked = !!inputLabel && inputRequired && !text.trim();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={[styles.icon, { backgroundColor: tone.bg }]}>
            <Ionicons name={icon ?? (destructive ? 'warning-outline' : 'help-circle-outline')} size={24} color={tone.fg} />
          </View>
          <Text style={styles.title}>{title}</Text>
          {!!message && <Text style={styles.message}>{message}</Text>}
          {children}
          {!!inputLabel && (
            <Field
              label={inputLabel} placeholder={inputPlaceholder} value={text} onChangeText={setText}
              multiline={!secureInput} secure={secureInput} required={inputRequired} style={{ marginTop: 12, alignSelf: 'stretch' }}
            />
          )}
          <View style={styles.actions}>
            <ActionButton label="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <ActionButton
              label={confirmLabel} variant={destructive ? 'danger' : 'primary'} loading={loading} disabled={blocked}
              onPress={() => onConfirm(text.trim())} style={{ flex: 1 }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 30, alignItems: 'center', ...CardShadow },
  grabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: UI.border, marginBottom: 18 },
  icon: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '800', color: UI.text, textAlign: 'center' },
  message: { fontSize: 14, color: UI.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 20, alignSelf: 'stretch' },
});
