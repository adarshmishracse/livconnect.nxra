import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../constants/colors';
import { useUIStore } from '../../store/uiStore';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const KIND: Record<string, { icon: IconName; color: string }> = {
  success: { icon: 'checkmark-circle', color: '#16A34A' },
  error: { icon: 'close-circle', color: '#DC2626' },
  warning: { icon: 'warning', color: '#D97706' },
  info: { icon: 'information-circle', color: Product.blueBright },
};

export function ToastContainer() {
  const toasts = useUIStore((s) => s.toasts);
  const hideToast = useUIStore((s) => s.hideToast);
  const insets = useSafeAreaInsets();

  if (toasts.length === 0) return null;

  return (
    <View style={[styles.container, { top: insets.top + 10 }]} pointerEvents="box-none">
      {toasts.map((toast) => {
        const k = KIND[toast.type] ?? KIND.info;
        const showMessage = !!toast.message && toast.message !== toast.title;
        return (
          <TouchableOpacity key={toast.id} onPress={() => hideToast(toast.id)} activeOpacity={0.9} style={styles.toast}>
            <View style={[styles.iconCircle, { backgroundColor: k.color + '1F' }]}>
              <Ionicons name={k.icon} size={20} color={k.color} />
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.title}>{toast.title}</Text>
              {showMessage && <Text style={styles.message}>{toast.message}</Text>}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: 'absolute', left: 16, right: 16, zIndex: 9999 },
  toast: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
    padding: 12, borderRadius: 16, marginBottom: 8,
    shadowColor: '#0F172A', shadowOpacity: 0.15, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  iconCircle: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  textContainer: { flex: 1 },
  title: { fontSize: 14, fontWeight: '700', color: UI.text },
  message: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
});
