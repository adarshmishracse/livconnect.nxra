import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../../src/constants/colors';
import { useAddNote, useDeleteNote, useNotes, useUpdateNote } from '../../../src/hooks/useStudent';
import { Button } from '../../../src/components/ui/Button';
import type { Note } from '../../../src/types/student.types';
import { StudentScreen, WhiteCard, Field, Input, EmptyBlock, LoadingBlock, ErrorBlock, fmtDate } from '../../../src/components/student/ui';

export default function NotesScreen() {
  const { data, isLoading, isError, refetch, isRefetching } = useNotes();
  const add = useAddNote();
  const update = useUpdateNote();
  const del = useDeleteNote();
  const [editing, setEditing] = useState<Note | 'new' | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  const open = (n: Note | 'new') => {
    setEditing(n); setError(null);
    setTitle(n === 'new' ? '' : n.title); setBody(n === 'new' ? '' : n.body ?? '');
  };
  const close = () => { setEditing(null); setTitle(''); setBody(''); };

  const save = () => {
    if (!title.trim()) return setError('Give the note a title.');
    const done = { onSuccess: close, onError: (e: any) => setError(e?.message ?? 'Could not save.') };
    if (editing === 'new') add.mutate({ title: title.trim(), body: body.trim() }, done);
    else if (editing) update.mutate({ id: editing.id, title: title.trim(), body: body.trim() }, done);
  };

  const remove = (n: Note) => {
    const go = () => del.mutate(n.id, { onSuccess: () => { if (editing !== 'new' && editing?.id === n.id) close(); } });
    if (Platform.OS === 'web') { if (globalThis.confirm?.('Delete this note?')) go(); return; }
    Alert.alert('Delete note?', n.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };

  return (
    <StudentScreen title="Personal notes" refreshing={isRefetching} onRefresh={refetch}
      right={!editing ? <TouchableOpacity onPress={() => open('new')} hitSlop={8}><Ionicons name="add-circle" size={26} color={Product.blue} /></TouchableOpacity> : undefined}>
      <View style={s.private}>
        <Ionicons name="lock-closed" size={14} color={UI.textMuted} />
        <Text style={s.privateText}>Only you can see your notes and to-dos.</Text>
      </View>

      {editing && (
        <WhiteCard style={{ marginBottom: 14 }}>
          <Field label="Title" required><Input value={title} onChangeText={setTitle} placeholder="e.g. Formula sheet — Chemistry" maxLength={100} /></Field>
          <Field label="Note"><Input value={body} onChangeText={setBody} placeholder="Write anything…" multiline style={{ minHeight: 140 }} /></Field>
          {error ? <Text style={s.error}>{error}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Cancel" variant="outline" onPress={close} style={{ flex: 1 }} />
            <Button label="Save note" icon="checkmark" onPress={save} loading={add.isPending || update.isPending} style={{ flex: 2 }} />
          </View>
        </WhiteCard>
      )}

      {isLoading ? <LoadingBlock /> : isError ? <ErrorBlock onRetry={refetch} /> : (data ?? []).length === 0 && !editing ? (
        <EmptyBlock icon="document-text-outline" title="No notes yet" text="Keep formulas, summaries and reminders in one private place." action="Write a note" onAction={() => open('new')} />
      ) : (data ?? []).map((n) => (
        <WhiteCard key={n.id} style={s.note} onPress={() => open(n)}>
          <View style={s.noteHead}>
            <Text style={s.noteTitle} numberOfLines={1}>{n.title}</Text>
            <TouchableOpacity onPress={() => remove(n)} hitSlop={10}><Ionicons name="trash-outline" size={18} color={Tone.error.fg} /></TouchableOpacity>
          </View>
          {n.body ? <Text style={s.noteBody} numberOfLines={4}>{n.body}</Text> : null}
          <Text style={s.noteDate}>Updated {fmtDate(n.updated_at ?? n.created_at)}</Text>
        </WhiteCard>
      ))}
    </StudentScreen>
  );
}

const s = StyleSheet.create({
  private: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  privateText: { fontSize: 12, color: UI.textMuted },
  note: { marginBottom: 10 },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noteTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: UI.text },
  noteBody: { fontSize: 13.5, color: UI.textBody, lineHeight: 20, marginTop: 6 },
  noteDate: { fontSize: 11.5, color: UI.textFaint, marginTop: 8 },
  error: { color: Tone.error.fg, fontSize: 13, fontWeight: '700', marginBottom: 10 },
});
