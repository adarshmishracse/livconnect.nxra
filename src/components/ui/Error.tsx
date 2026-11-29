import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tone, UI } from '../../constants/colors';
import { Button } from './Button';

interface ErrorProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({ title = 'Something went wrong', message, onRetry, retryLabel = 'Try Again' }: ErrorProps) {
  return (
    <View style={styles.container}>
      <View style={styles.circle}>
        <Ionicons name="cloud-offline-outline" size={32} color={Tone.error.fg} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {!!message && <Text style={styles.message}>{message}</Text>}
      {onRetry && <Button label={retryLabel} onPress={onRetry} variant="outline" icon="refresh" style={styles.btn} />}
    </View>
  );
}

export function InlineError({ message }: { message: string }) {
  return (
    <View style={styles.inline}>
      <Ionicons name="alert-circle" size={18} color={Tone.error.fg} />
      <Text style={styles.inlineText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  circle: { width: 72, height: 72, borderRadius: 36, backgroundColor: Tone.error.bg, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  title: { fontSize: 16, fontWeight: '700', color: UI.text, textAlign: 'center', marginBottom: 6 },
  message: { fontSize: 13, color: UI.textMuted, textAlign: 'center', lineHeight: 19 },
  btn: { marginTop: 20, alignSelf: 'stretch' },
  inline: {
    flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12,
    backgroundColor: Tone.error.bg, borderRadius: 12, marginVertical: 8,
  },
  inlineText: { flex: 1, fontSize: 13, color: Tone.error.fg },
});
