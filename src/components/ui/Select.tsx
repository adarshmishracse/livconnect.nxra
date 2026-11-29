import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../constants/colors';
import { Modal } from './Modal';
import { inputStyles } from './Input';

export interface SelectOption {
  label: string;
  value: string;
  description?: string;
}

interface SelectProps {
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  value?: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  style?: object;
}

export function Select({ label, placeholder = 'Select...', options, value, onChange, error, required, disabled, style }: SelectProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  const hasError = !!error;

  return (
    <View style={[styles.container, style]}>
      {label && (
        <Text style={styles.label}>
          {label}{required && <Text style={styles.required}> *</Text>}
        </Text>
      )}
      <TouchableOpacity
        style={[styles.trigger, hasError && styles.triggerError, disabled && styles.disabled]}
        onPress={() => !disabled && setOpen(true)}
        activeOpacity={0.7}
      >
        <Text style={[styles.triggerText, !selected && styles.placeholder]}>
          {selected?.label ?? placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color={UI.textMuted} />
      </TouchableOpacity>
      {error && <Text style={styles.error}>{error}</Text>}

      <Modal visible={open} onClose={() => setOpen(false)} title={label ?? 'Select'}>
        <FlatList
          data={options}
          keyExtractor={(item) => item.value}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.option, item.value === value && styles.optionSelected]}
              onPress={() => { onChange(item.value); setOpen(false); }}
            >
              <Text style={[styles.optionLabel, item.value === value && styles.optionLabelSelected]}>
                {item.label}
              </Text>
              {item.description && (
                <Text style={styles.optionDesc}>{item.description}</Text>
              )}
              {item.value === value && <Ionicons name="checkmark-circle" size={20} color={Product.blue} />}
            </TouchableOpacity>
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 14 },
  label: inputStyles.label,
  required: { color: '#EF4444' },
  trigger: inputStyles.field,
  triggerError: inputStyles.fieldError,
  disabled: { opacity: 0.5 },
  triggerText: inputStyles.value,
  placeholder: inputStyles.placeholder,
  error: inputStyles.error,
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12 },
  optionSelected: { backgroundColor: UI.tint },
  optionLabel: { flex: 1, fontSize: 15, color: UI.text },
  optionLabelSelected: { color: Product.blue, fontWeight: '700' },
  optionDesc: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  separator: { height: 1, backgroundColor: '#EEF2F7' },
});
