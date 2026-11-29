import React from 'react';
import { ScrollView, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Product, UI } from '../../constants/colors';

interface FilterOption {
  label: string;
  value: string;
  count?: number;
}

interface FilterBarProps {
  options: FilterOption[];
  selected: string | string[];
  onSelect: (value: string) => void;
  multiSelect?: boolean;
  style?: object;
}

export function FilterBar({ options, selected, onSelect, style }: FilterBarProps) {
  const isSelected = (value: string) => (Array.isArray(selected) ? selected.includes(value) : selected === value);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.container, style]}>
      {options.map((o) => {
        const active = isSelected(o.value);
        return (
          <TouchableOpacity
            key={o.value}
            onPress={() => onSelect(o.value)}
            style={[styles.chip, active ? styles.chipActive : styles.chipIdle]}
            activeOpacity={0.75}
          >
            <Text style={[styles.text, active && styles.textActive]}>
              {o.label}{o.count !== undefined ? ` (${o.count})` : ''}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  chip: { paddingHorizontal: 16, height: 34, borderRadius: 17, justifyContent: 'center' },
  chipIdle: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: UI.border },
  chipActive: { backgroundColor: Product.blueBright },
  text: { fontSize: 13, color: UI.textBody, fontWeight: '600' },
  textActive: { color: '#FFFFFF' },
});
