import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image, ActivityIndicator, Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../constants/colors';
import { api, fileUrl } from '../../lib/api';
import { useUIStore } from '../../store/uiStore';
import { errorMessage } from './format';
import { Tap } from './primitives';

async function pickImage(source: 'library' | 'camera'): Promise<ImagePicker.ImagePickerAsset | null> {
  const perm = source === 'camera'
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error(source === 'camera' ? 'Camera permission is needed.' : 'Photo access is needed to pick an image.');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7, allowsEditing: true };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  return res.canceled ? null : res.assets[0] ?? null;
}

/**
 * Picks a photo (gallery or camera) and uploads it to POST /files; calls `onUploaded(url)`.
 * `variant="avatar"` shows a round photo, `"tile"` a square thumbnail, `"button"` a plain button.
 */
export function FileUploadButton({ value, onUploaded, label = 'Upload photo', variant = 'button', size = 88, onRemove }: {
  value?: string | null; onUploaded: (url: string) => void; label?: string;
  variant?: 'button' | 'avatar' | 'tile'; size?: number; onRemove?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const addToast = useUIStore((s) => s.addToast);

  const run = async (source: 'library' | 'camera') => {
    try {
      const asset = await pickImage(source);
      if (!asset) return;
      setBusy(true);
      const { url } = await api.upload({ uri: asset.uri, name: asset.fileName ?? undefined, mimeType: asset.mimeType ?? undefined });
      onUploaded(url);
    } catch (e) {
      addToast({ type: 'error', message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };
  const choose = () => {
    if (Platform.OS === 'web') return run('library');
    Alert.alert(label, undefined, [
      { text: 'Take photo', onPress: () => run('camera') },
      { text: 'Choose from gallery', onPress: () => run('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const src = fileUrl(value);

  if (variant === 'avatar' || variant === 'tile') {
    const round = variant === 'avatar';
    return (
      <View style={{ alignItems: 'center' }}>
        <Pressable onPress={choose} disabled={busy} style={[styles.thumb, { width: size, height: size, borderRadius: round ? size / 2 : 16 }]}>
          {src ? <Image source={{ uri: src }} style={{ width: size, height: size, borderRadius: round ? size / 2 : 16 }} /> : (
            <Ionicons name="camera-outline" size={size * 0.32} color={Product.blue} />
          )}
          {busy && <View style={[styles.busy, { borderRadius: round ? size / 2 : 16 }]}><ActivityIndicator color="#fff" /></View>}
          <View style={styles.plus}><Ionicons name={src ? 'pencil' : 'add'} size={14} color="#fff" /></View>
        </Pressable>
        <Text style={styles.thumbLabel}>{label}</Text>
        {!!src && onRemove && <Pressable onPress={onRemove} hitSlop={8}><Text style={styles.remove}>Remove</Text></Pressable>}
      </View>
    );
  }

  return (
    <Tap onPress={choose} disabled={busy} style={styles.btn}>
      {busy ? <ActivityIndicator color={Product.blue} /> : <Ionicons name={src ? 'checkmark-circle' : 'cloud-upload-outline'} size={20} color={src ? Tone.success.fg : Product.blue} />}
      <Text style={styles.btnText} numberOfLines={1}>{src ? 'Uploaded — tap to replace' : label}</Text>
      {!!src && <Image source={{ uri: src }} style={styles.mini} />}
    </Tap>
  );
}

const styles = StyleSheet.create({
  thumb: { backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  busy: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', alignItems: 'center' },
  plus: {
    position: 'absolute', right: 2, bottom: 2, width: 26, height: 26, borderRadius: 13, backgroundColor: Product.blueBright,
    justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff',
  },
  thumbLabel: { fontSize: 12, fontWeight: '700', color: UI.textBody, marginTop: 8 },
  remove: { fontSize: 12, color: Tone.error.fg, marginTop: 4, fontWeight: '600' },
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed',
    borderColor: '#B9C8EA', backgroundColor: UI.inputBg, paddingHorizontal: 14,
  },
  btnText: { flex: 1, fontSize: 14, fontWeight: '600', color: Product.blue },
  mini: { width: 34, height: 34, borderRadius: 8 },
});
