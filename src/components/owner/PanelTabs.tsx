import React from 'react';
import { Tabs } from 'expo-router';
import { View, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../../constants/colors';
import type { IconName } from './kit';

/** Four calm bottom tabs shared by the Owner and Manager panels. */
export function PanelTabs({ tabs }: { tabs: { name: string; title: string; icon: IconName }[] }) {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Product.blue,
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopWidth: 0,
          height: Platform.OS === 'ios' ? 84 : 64,
          paddingBottom: Platform.OS === 'ios' ? 24 : 8,
          paddingTop: 6,
          elevation: 12,
          shadowColor: '#1E3A8A',
          shadowOpacity: 0.08,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: -4 },
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}
    >
      {tabs.map(t => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, focused }) => (
              <View style={[styles.icon, focused && styles.iconActive]}>
                <Ionicons name={(focused ? t.icon : `${t.icon}-outline`) as IconName} size={21} color={color} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { width: 46, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  iconActive: { backgroundColor: '#E8EFFF' },
});
