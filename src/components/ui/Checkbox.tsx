import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Product } from '../../constants/colors';
import { FontSize } from '../../constants/typography';
import { Spacing, BorderRadius } from '../../constants/spacing';

interface CheckboxProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label?: string;
  disabled?: boolean;
  error?: string;
}

export function Checkbox({ value, onValueChange, label, disabled = false, error }: CheckboxProps) {
  return (
    <View>
      <TouchableOpacity
        onPress={() => !disabled && onValueChange(!value)}
        disabled={disabled}
        activeOpacity={0.7}
        style={styles.row}
      >
        <View style={[
          styles.box,
          value && styles.checked,
          disabled && styles.disabled,
          error ? styles.error : null,
        ]}>
          {value && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
        </View>
        {label && (
          <Text style={[styles.label, disabled && styles.labelDisabled]}>{label}</Text>
        )}
      </TouchableOpacity>
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
  box: {
    width: 20,
    height: 20,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    borderColor: Colors.gray[400],
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.white,
  },
  checked: { backgroundColor: Product.blueBright, borderColor: Product.blueBright },
  disabled: { opacity: 0.5 },
  error: { borderColor: Colors.error[500] },
  check: { fontSize: 12, color: Colors.white, fontWeight: '700' },
  label: { fontSize: FontSize.base, color: Colors.gray[800], flex: 1 },
  labelDisabled: { color: Colors.gray[400] },
  errorText: { fontSize: FontSize.xs, color: Colors.error[600], marginTop: 4, marginLeft: 28 },
});
