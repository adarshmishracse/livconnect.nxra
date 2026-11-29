import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, CardShadow } from '../../constants/colors';
import type { MapPin } from '../../types/student.types';

/** Web fallback: maps don't run in the browser build, so list each pin with a link to Google Maps. */
export function LibraryMap({
  libraries, onOpen,
}: { libraries: MapPin[]; onOpen: (id: string) => void; height?: number; user?: { latitude: number; longitude: number } | null }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.note}>
        <Ionicons name="map-outline" size={18} color={Product.blue} />
        <Text style={styles.noteText}>The interactive map is available in the mobile app. Open a location below in Google Maps.</Text>
      </View>
      {libraries.map((l, i) => {
        const lat = Number(l.latitude); const lng = Number(l.longitude);
        const has = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0;
        return (
          <View key={l.id} style={[styles.row, i < libraries.length - 1 && styles.divider]}>
            <View style={styles.pin}><Ionicons name="location" size={18} color="#fff" /></View>
            <TouchableOpacity style={{ flex: 1 }} onPress={() => onOpen(l.id)}>
              <Text style={styles.name}>{l.name}</Text>
              <Text style={styles.addr} numberOfLines={1}>{l.address ?? l.city ?? 'Location not set'}</Text>
            </TouchableOpacity>
            {has ? (
              <TouchableOpacity onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`)} hitSlop={8}>
                <Ionicons name="open-outline" size={18} color={Product.blue} />
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#fff', borderRadius: 18, padding: 6, ...CardShadow },
  note: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: UI.tint, borderRadius: 12, padding: 12, margin: 6 },
  noteText: { flex: 1, fontSize: 12.5, color: UI.textBody, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  pin: { width: 34, height: 34, borderRadius: 17, backgroundColor: Product.blueBright, justifyContent: 'center', alignItems: 'center' },
  name: { fontSize: 14, fontWeight: '700', color: UI.text },
  addr: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
});
