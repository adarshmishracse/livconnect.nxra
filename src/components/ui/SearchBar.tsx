import React, { useState, useEffect, useCallback } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../constants/colors';

interface SearchBarProps {
  placeholder?: string;
  value?: string;
  onChangeText?: (text: string) => void;
  onSearch?: (text: string) => void;
  debounceMs?: number;
  onClear?: () => void;
  onFilterPress?: () => void;
  style?: object;
}

export function SearchBar({
  placeholder = 'Search...',
  value = '',
  onChangeText,
  onSearch,
  debounceMs = 300,
  onClear,
  onFilterPress,
  style,
}: SearchBarProps) {
  const handleChange = onChangeText ?? onSearch ?? (() => {});
  const [localValue, setLocalValue] = useState(value);
  const [focused, setFocused] = useState(false);

  useEffect(() => { setLocalValue(value); }, [value]);

  useEffect(() => {
    const timer = setTimeout(() => handleChange(localValue), debounceMs);
    return () => clearTimeout(timer);
  }, [localValue, debounceMs]);

  const handleClear = useCallback(() => {
    setLocalValue('');
    handleChange('');
    onClear?.();
  }, [handleChange, onClear]);

  return (
    <View style={[styles.row, style]}>
      <View style={[styles.box, focused && styles.focused]}>
        <Ionicons name="search" size={18} color={focused ? Product.blue : UI.textMuted} />
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={UI.textFaint}
          value={localValue}
          onChangeText={setLocalValue}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
        />
        {localValue.length > 0 && (
          <TouchableOpacity onPress={handleClear} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={UI.textFaint} />
          </TouchableOpacity>
        )}
      </View>
      {onFilterPress && (
        <TouchableOpacity style={styles.filterBtn} onPress={onFilterPress} activeOpacity={0.8}>
          <Ionicons name="options-outline" size={20} color={Product.blue} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: {
    flex: 1, flexDirection: 'row', alignItems: 'center', height: 48, borderRadius: 12,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: UI.border, paddingHorizontal: 14,
  },
  focused: { borderColor: Product.blue },
  input: { flex: 1, marginLeft: 10, fontSize: 14, color: UI.text, height: '100%', outlineStyle: 'none' } as any,
  filterBtn: { width: 48, height: 48, borderRadius: 12, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
});
