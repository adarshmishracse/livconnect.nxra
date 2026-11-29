import React, { useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, StyleProp, ViewStyle } from 'react-native';
import { Tap } from './primitives';
import { Ionicons } from '@expo/vector-icons';
import { Product, Tone, UI } from '../../constants/colors';
import { api } from '../../lib/api';
import { useUIStore } from '../../store/uiStore';
import { errorMessage, todayISO } from './format';

type Format = 'xlsx' | 'pdf';

/**
 * Excel + PDF download buttons for an export endpoint. `path` is the API path (the `format`
 * query param is added); `params` are the current filters; `baseName` names the file.
 */
export function ExportButton({ path, params, baseName, formats = ['xlsx', 'pdf'], style }: {
  path: string; params?: Record<string, any>; baseName: string; formats?: Format[]; style?: StyleProp<ViewStyle>;
}) {
  const [busy, setBusy] = useState<Format | null>(null);
  const addToast = useUIStore((s) => s.addToast);

  const run = async (format: Format) => {
    setBusy(format);
    try {
      await api.download(path, `${baseName}-${todayISO()}.${format}`, { ...(params ?? {}), format });
    } catch (e) {
      addToast({ type: 'error', message: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.row, style]}>
      {formats.map((f) => {
        const xl = f === 'xlsx';
        const color = xl ? Tone.success.fg : Tone.error.fg;
        return (
          <Tap key={f} onPress={() => run(f)} disabled={!!busy} style={styles.btn}>
            {busy === f ? <ActivityIndicator size="small" color={color} /> : (
              <Ionicons name={xl ? 'grid-outline' : 'document-text-outline'} size={17} color={color} />
            )}
            <Text style={[styles.text, { color }]}>{xl ? 'Excel' : 'PDF'}</Text>
          </Tap>
        );
      })}
    </View>
  );
}

/** Single "Download PDF" button (receipts). */
export function DownloadPdfButton({ path, filename, label = 'Download PDF' }: { path: string; filename: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const addToast = useUIStore((s) => s.addToast);
  return (
    <Tap
      onPress={async () => {
        setBusy(true);
        try { await api.download(path, filename); } catch (e) { addToast({ type: 'error', message: errorMessage(e) }); } finally { setBusy(false); }
      }}
      disabled={busy}
      style={styles.wide}
    >
      {busy ? <ActivityIndicator color={Product.blue} /> : <Ionicons name="download-outline" size={18} color={Product.blue} />}
      <Text style={[styles.text, { color: Product.blue }]}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 12,
    backgroundColor: '#fff', borderWidth: 1, borderColor: UI.border,
  },
  wide: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#D6E0F5',
  },
  text: { fontSize: 13, fontWeight: '700' },
});
