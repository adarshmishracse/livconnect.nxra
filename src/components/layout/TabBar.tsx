import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../../constants/colors';
import { FontSize, FontWeight } from '../../constants/typography';
import { Spacing, Shadow } from '../../constants/spacing';

interface TabItem {
  key: string;
  label: string;
  icon: string;
  badge?: number;
}

interface TabBarProps {
  tabs: TabItem[];
  activeKey: string;
  onTabPress: (key: string) => void;
}

export function TabBar({ tabs, activeKey, onTabPress }: TabBarProps) {
  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      <View style={styles.container}>
        {tabs.map((tab) => {
          const active = tab.key === activeKey;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => onTabPress(tab.key)}
              style={styles.tab}
              activeOpacity={0.7}
            >
              <View style={styles.iconWrapper}>
                <Text style={[styles.icon, active && styles.iconActive]}>{tab.icon}</Text>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{tab.badge > 99 ? '99+' : tab.badge}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.label, active && styles.labelActive]}>{tab.label}</Text>
              {active && <View style={styles.indicator} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: Colors.white },
  container: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: Colors.gray[200],
    backgroundColor: Colors.white,
    ...Shadow.sm,
  },
  tab: { flex: 1, alignItems: 'center', paddingTop: Spacing[2], paddingBottom: Spacing[1] },
  iconWrapper: { position: 'relative' },
  icon: { fontSize: 22, color: Colors.gray[400] },
  iconActive: { color: Colors.primary[600] },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: Colors.error[500],
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { fontSize: 10, color: Colors.white, fontWeight: FontWeight.bold },
  label: { fontSize: FontSize.xs, color: Colors.gray[400], marginTop: 2 },
  labelActive: { color: Colors.primary[600], fontWeight: FontWeight.semiBold },
  indicator: {
    position: 'absolute',
    top: -1,
    width: 24,
    height: 3,
    backgroundColor: Colors.primary[500],
    borderRadius: 2,
    alignSelf: 'center',
  },
});
