import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Drawer } from 'expo-router/drawer';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../constants/colors';
import { DrawerContent, type DrawerGroup } from './DrawerContent';
import { NotificationsBell } from './NotificationsBell';
import type { PanelKey } from './routes';
import { PANEL_LABEL } from './routes';

/**
 * Sidebar navigation for the Founder / Owner / Librarian panels.
 * Put it in `app/(owner)/owner/(drawer)/_layout.tsx` and list the drawer screens in `titles`
 * (route file name -> header title). Menu hrefs are full paths such as `/owner/dashboard`.
 */
export function PanelDrawerLayout({ panel, groups, titles, panelTitle }: {
  panel: Exclude<PanelKey, 'student'>; groups: DrawerGroup[]; titles: Record<string, string>; panelTitle?: string;
}) {
  return (
    <Drawer
      drawerContent={(props) => (
        <DrawerContent
          panelTitle={panelTitle ?? PANEL_LABEL[panel]} groups={groups}
          profileHref={`/${panel}/profile`} onNavigate={() => props.navigation.closeDrawer()}
        />
      )}
      screenOptions={{
        drawerType: 'front',
        drawerStyle: { width: 300, backgroundColor: '#fff' },
        overlayColor: 'rgba(15,23,42,0.35)',
        sceneContainerStyle: { backgroundColor: Product.bg },
        header: ({ navigation, options, route }) => (
          <DrawerHeader
            title={(options.title as string) ?? titles[route.name] ?? route.name}
            onMenu={() => navigation.openDrawer()}
            bellHref={`/${panel}/notifications`}
          />
        ),
      }}
    >
      {Object.entries(titles).map(([name, title]) => (
        <Drawer.Screen key={name} name={name} options={{ title }} />
      ))}
    </Drawer>
  );
}

export function DrawerHeader({ title, onMenu, bellHref }: { title: string; onMenu: () => void; bellHref: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <Pressable onPress={onMenu} hitSlop={10} style={styles.menu} accessibilityLabel="Open menu">
          <Ionicons name="menu" size={24} color={UI.text} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <NotificationsBell href={bellHref} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#fff', zIndex: 1,
    shadowColor: '#1E3A8A', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  bar: { height: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 },
  menu: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', color: UI.text },
});
