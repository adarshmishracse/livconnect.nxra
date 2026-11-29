import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import type { MapPin } from '../../types/student.types';

const LUCKNOW = { latitude: 26.8467, longitude: 80.9462 };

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
});
