import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Product, UI } from '../../constants/colors';
import { inputStyles } from './Input';
import { FontSize, FontWeight } from '../../constants/typography';
import { Spacing, BorderRadius } from '../../constants/spacing';
import { Modal } from './Modal';
import { Button } from './Button';
import { formatDate } from '../../utils/formatters';

interface DatePickerProps {
  value: string | null;
  onChange: (date: string) => void;
  label?: string;
  placeholder?: string;
  error?: string;
  minDate?: string;
  maxDate?: string;
  disabled?: boolean;
}

export function DatePicker({ value, onChange, label, placeholder = 'Select date', error, minDate, maxDate, disabled = false }: DatePickerProps) {
  const [visible, setVisible] = useState(false);
  const [year, setYear] = useState(() => value ? new Date(value).getFullYear() : new Date().getFullYear());
  const [month, setMonth] = useState(() => value ? new Date(value).getMonth() : new Date().getMonth());

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  const getDaysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  const getFirstDay = (y: number, m: number) => new Date(y, m, 1).getDay();

  const handleSelect = (day: number) => {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (minDate && dateStr < minDate) return;
    if (maxDate && dateStr > maxDate) return;
    onChange(dateStr);
    setVisible(false);
  };

  const prevMonth = () => {
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  };

  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDay(year, month);
  const cells = Array.from({ length: firstDay + daysInMonth }, (_, i) => (i < firstDay ? null : i - firstDay + 1));

  return (
    <View>
      {label && <Text style={styles.label}>{label}</Text>}
      <TouchableOpacity
        onPress={() => !disabled && setVisible(true)}
        style={[styles.trigger, error ? styles.triggerError : null, disabled && styles.triggerDisabled]}
        disabled={disabled}
      >
        <Text style={[styles.triggerText, !value && styles.placeholder]}>
          {value ? formatDate(value) : placeholder}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={UI.textMuted} />
      </TouchableOpacity>
      {error && <Text style={styles.error}>{error}</Text>}

      <Modal visible={visible} onClose={() => setVisible(false)}>
        <View style={styles.calendar}>
          <View style={styles.calHeader}>
            <TouchableOpacity onPress={prevMonth} style={styles.navBtn}><Ionicons name="chevron-back" size={18} color={UI.textBody} /></TouchableOpacity>
            <Text style={styles.monthYear}>{MONTHS[month]} {year}</Text>
            <TouchableOpacity onPress={nextMonth} style={styles.navBtn}><Ionicons name="chevron-forward" size={18} color={UI.textBody} /></TouchableOpacity>
          </View>
          <View style={styles.dayNames}>
            {DAYS.map(d => <Text key={d} style={styles.dayName}>{d}</Text>)}
          </View>
          <View style={styles.grid}>
            {cells.map((day, i) => {
              if (!day) return <View key={`e${i}`} style={styles.cell} />;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isSelected = value === dateStr;
              const isDisabled = (!!minDate && dateStr < minDate) || (!!maxDate && dateStr > maxDate);
              return (
                <TouchableOpacity
                  key={day}
                  onPress={() => handleSelect(day)}
                  disabled={isDisabled}
                  style={[styles.cell, isSelected && styles.selectedCell, isDisabled && styles.disabledCell]}
                >
                  <Text style={[styles.dayText, isSelected && styles.selectedDayText, isDisabled && styles.disabledDayText]}>
                    {day}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Button label="Cancel" onPress={() => setVisible(false)} variant="ghost" />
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
  error: inputStyles.error,
  calendar: { padding: Spacing[4], minWidth: 300 },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing[3] },
  navBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  monthYear: { fontSize: FontSize.base, fontWeight: FontWeight.semiBold, color: Colors.gray[900] },
  dayNames: { flexDirection: 'row', marginBottom: Spacing[1] },
  dayName: { flex: 1, textAlign: 'center', fontSize: FontSize.xs, color: Colors.gray[400], fontWeight: FontWeight.semiBold },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, justifyContent: 'center', alignItems: 'center' },
  selectedCell: { backgroundColor: Product.blueBright, borderRadius: BorderRadius.full },
  disabledCell: { opacity: 0.3 },
  dayText: { fontSize: FontSize.sm, color: Colors.gray[800] },
  selectedDayText: { color: Colors.white, fontWeight: FontWeight.semiBold },
  disabledDayText: { color: Colors.gray[400] },
});
