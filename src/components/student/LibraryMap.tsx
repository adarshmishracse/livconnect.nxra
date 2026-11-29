import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Platform, Linking, TouchableOpacity } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import type { MapPin } from '../../types/student.types';
import { Product, UI, CardShadow } from '../../constants/colors';

const LUCKNOW = { latitude: 26.8467, longitude: 80.9462 };

// Android maps are Google Maps: a standalone build without an API key crashes when the map opens.
// Expo Go ships its own key, so it is only missing in our own APK builds.
const mapAvailable =
  Platform.OS !== 'android' ||
  Constants.executionEnvironment === 'storeClient' ||
  !!(Constants.expoConfig?.android as any)?.config?.googleMaps?.apiKey;

function openDirections(lat: number, lng: number, name: string) {
  const label = encodeURIComponent(name);
  const url = Platform.OS === 'ios' ? `maps:0,0?q=${label}@${lat},${lng}` : `geo:${lat},${lng}?q=${lat},${lng}(${label})`;
  Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`));
}

/** Native map of library pins; tapping a callout opens the library. */
export function LibraryMap({
  libraries, onOpen, height = 420, user,
}: { libraries: MapPin[]; onOpen: (id: string) => void; height?: number; user?: { latitude: number; longitude: number } | null }) {
  const pins = useMemo(
    () => libraries
      .map((l) => ({ l, lat: Number(l.latitude), lng: Number(l.longitude) }))
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat !== 0),
    [libraries],
  );
  const center = pins[0] ? { latitude: pins[0].lat, longitude: pins[0].lng } : user ?? LUCKNOW;

  if (!mapAvailable) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackNote}>Open a library's location in your maps app.</Text>
        {pins.map(({ l, lat, lng }, i) => (
          <View key={l.id} style={[styles.row, i > 0 && styles.rowBorder]}>
            <TouchableOpacity style={styles.rowText} onPress={() => onOpen(l.id)}>
              <Text style={styles.name} numberOfLines={1}>{l.name}</Text>
              {!!(l.address ?? l.city) && <Text style={styles.addr} numberOfLines={1}>{l.address ?? l.city}</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.dirBtn} onPress={() => openDirections(lat, lng, l.name)}>
              <Ionicons name="navigate" size={16} color={Product.blue} />
              <Text style={styles.dirText}>Directions</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { height }]}>
      <MapView
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_DEFAULT}
        showsUserLocation={!!user}
        initialRegion={{ ...center, latitudeDelta: 0.12, longitudeDelta: 0.12 }}
      >
        {pins.map(({ l, lat, lng }) => (
          <Marker
            key={l.id}
            coordinate={{ latitude: lat, longitude: lng }}
            title={l.name}
            description={l.address ?? l.city ?? undefined}
            onCalloutPress={() => onOpen(l.id)}
            pinColor="#2563EB"
          />
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#E8EFFF' },
  fallback: { backgroundColor: '#fff', borderRadius: 18, padding: 16, ...CardShadow },
  fallbackNote: { fontSize: 13, color: UI.textMuted, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: UI.border },
  rowText: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontWeight: '700', color: UI.text },
  addr: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  dirBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: UI.tint, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  dirText: { fontSize: 13, fontWeight: '700', color: Product.blue },
});
