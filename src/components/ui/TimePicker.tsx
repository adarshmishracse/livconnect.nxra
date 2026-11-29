import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Product, UI } from '../../constants/colors';
import { inputStyles } from './Input';
import { FontSize, FontWeight } from '../../constants/typography';
import { Spacing, BorderRadius } from '../../constants/spacing';
import { Modal } from './Modal';
import { formatTime } from '../../utils/formatters';

interface TimePickerProps {
  value: string | null;
  onChange: (time: string) => void;
  label?: string;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
}

export function TimePicker({ value, onChange, label, placeholder = 'Select time', error, disabled = false }: TimePickerProps) {
  const [visible, setVisible] = useState(false);
  const [selHour, setSelHour] = useState(() => value ? parseInt(value.split(':')[0]) : 9);
  const [selMin, setSelMin] = useState(() => value ? parseInt(value.split(':')[1]) : 0);

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);

  const handleConfirm = () => {
    const timeStr = `${String(selHour).padStart(2, '0')}:${String(selMin).padStart(2, '0')}`;
    onChange(timeStr);
    setVisible(false);
  };

  return (
    <View>
      {label && <Text style={styles.label}>{label}</Text>}
      <TouchableOpacity
        onPress={() => !disabled && setVisible(true)}
        style={[styles.trigger, error ? styles.triggerError : null, disabled && styles.triggerDisabled]}
        disabled={disabled}
      >
        <Text style={[styles.triggerText, !value && styles.placeholder]}>
          {value ? formatTime(value) : placeholder}
        </Text>
        <Ionicons name="time-outline" size={18} color={UI.textMuted} />
      </TouchableOpacity>
      {error && <Text style={styles.errorText}>{error}</Text>}

      <Modal visible={visible} onClose={() => setVisible(false)}>
        <View style={styles.picker}>
          <Text style={styles.title}>Select Time</Text>
          <View style={styles.columns}>
            <View style={styles.col}>
              <Text style={styles.colLabel}>Hour</Text>
              <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
                {hours.map(h => (
                  <TouchableOpacity
                    key={h}
                    onPress={() => setSelHour(h)}
                    style={[styles.item, selHour === h && styles.itemSelected]}
                  >
                    <Text style={[styles.itemText, selHour === h && styles.itemTextSelected]}>
                      {String(h).padStart(2, '0')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <Text style={styles.colon}>:</Text>
            <View style={styles.col}>
              <Text style={styles.colLabel}>Min</Text>
              <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
                {minutes.map(m => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setSelMin(m)}
                    style={[styles.item, selMin === m && styles.itemSelected]}
                  >
                    <Text style={[styles.itemText, selMin === m && styles.itemTextSelected]}>
                      {String(m).padStart(2, '0')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </View>
          <View style={styles.preview}>
            <Text style={styles.previewText}>
              {String(selHour).padStart(2, '0')}:{String(selMin).padStart(2, '0')}
            </Text>
          </View>
          <View style={styles.actions}>
            <TouchableOpacity onPress={() => setVisible(false)} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleConfirm} style={styles.confirmBtn}>
              <Text style={styles.confirmText}>Confirm</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: inputStyles.label,
  trigger: inputStyles.field,
  triggerError: inputStyles.fieldError,
  triggerDisabled: { opacity: 0.6 },
  triggerText: inputStyles.value,
  placeholder: inputStyles.placeholder,
  errorText: inputStyles.error,
  picker: { padding: Spacing[4], width: 280 },
  title: { fontSize: FontSize.lg, fontWeight: FontWeight.semiBold, color: Colors.gray[900], textAlign: 'center', marginBottom: Spacing[4] },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing[2] },
  col: { flex: 1 },
  colLabel: { fontSize: FontSize.xs, color: Colors.gray[400], textAlign: 'center', marginBottom: Spacing[1] },
  scroll: { height: 180 },
  colon: { fontSize: 24, color: Colors.gray[600], paddingTop: 24, alignSelf: 'flex-start' },
  item: { paddingVertical: Spacing[2], alignItems: 'center', borderRadius: BorderRadius.md },
  itemSelected: { backgroundColor: Product.blueBright },
  itemText: { fontSize: FontSize.base, color: Colors.gray[700] },
  itemTextSelected: { color: Colors.white, fontWeight: FontWeight.semiBold },
  preview: { alignItems: 'center', marginVertical: Spacing[3] },
  previewText: { fontSize: FontSize['2xl'], fontWeight: FontWeight.bold, color: Colors.gray[900] },
  actions: { flexDirection: 'row', gap: Spacing[3] },
  cancelBtn: { flex: 1, padding: Spacing[3], alignItems: 'center', borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.gray[300] },
  cancelText: { fontSize: FontSize.base, color: Colors.gray[600] },
  confirmBtn: { flex: 1, padding: Spacing[3], alignItems: 'center', borderRadius: BorderRadius.lg, backgroundColor: Product.blueBright },
  confirmText: { fontSize: FontSize.base, color: Colors.white, fontWeight: FontWeight.semiBold },
});
