import React from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors } from '../../constants/colors';
import { FontSize, FontWeight } from '../../constants/typography';
import { Spacing, BorderRadius } from '../../constants/spacing';

export interface Column<T> {
  key: keyof T | string;
  header: string;
  width?: number;
  align?: 'left' | 'center' | 'right';
  render?: (item: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (item: T) => string;
  onRowPress?: (item: T) => void;
  emptyMessage?: string;
}

export function DataTable<T>({ columns, data, keyExtractor, onRowPress, emptyMessage = 'No data' }: DataTableProps<T>) {
  if (data.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>{emptyMessage}</Text>
      </View>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View>
        <View style={styles.headerRow}>
          {columns.map((col) => (
            <View key={String(col.key)} style={[styles.cell, col.width ? { width: col.width } : styles.flexCell, { alignItems: col.align === 'right' ? 'flex-end' : col.align === 'center' ? 'center' : 'flex-start' }]}>
              <Text style={styles.headerText}>{col.header}</Text>
            </View>
          ))}
        </View>

        {data.map((item, rowIdx) => (
          <TouchableOpacity
            key={keyExtractor(item)}
            onPress={() => onRowPress?.(item)}
            disabled={!onRowPress}
            activeOpacity={0.7}
            style={[styles.row, rowIdx % 2 === 0 ? styles.rowEven : styles.rowOdd]}
          >
            {columns.map((col) => (
              <View key={String(col.key)} style={[styles.cell, col.width ? { width: col.width } : styles.flexCell, { alignItems: col.align === 'right' ? 'flex-end' : col.align === 'center' ? 'center' : 'flex-start' }]}>
                {col.render
                  ? col.render(item)
                  : <Text style={styles.cellText} numberOfLines={1}>{String((item as any)[col.key] ?? '')}</Text>}
              </View>
            ))}
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', backgroundColor: Colors.gray[100], borderTopLeftRadius: BorderRadius.lg, borderTopRightRadius: BorderRadius.lg },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: Colors.gray[100] },
  rowEven: { backgroundColor: Colors.white },
  rowOdd: { backgroundColor: Colors.gray[50] },
  cell: { padding: Spacing[3], justifyContent: 'center', minWidth: 80 },
  flexCell: { flex: 1 },
  headerText: { fontSize: FontSize.xs, fontWeight: FontWeight.semiBold, color: Colors.gray[600], textTransform: 'uppercase' },
  cellText: { fontSize: FontSize.sm, color: Colors.gray[800] },
  empty: { padding: Spacing[8], alignItems: 'center' },
  emptyText: { fontSize: FontSize.sm, color: Colors.gray[400] },
});
