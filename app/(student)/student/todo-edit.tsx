import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Alert, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Tone, UI } from '../../../src/constants/colors';
import { useAddTodo, useDeleteTodo, useTodos, useUpdateTodo } from '../../../src/hooks/useStudent';
import { Button } from '../../../src/components/ui/Button';
import { StudentScreen, WhiteCard, Field, Input, Pill, isoDate } from '../../../src/components/student/ui';

const PRIORITIES = ['low', 'medium', 'high'] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function plusDays(n: number) { const d = new Date(); d.setDate(d.getDate() + n); return isoDate(d); }

export default function TodoEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const todos = useTodos();
  const existing = (todos.data ?? []).find((t) => t.id === id);
  const add = useAddTodo();
  const update = useUpdateTodo();
  const del = useDeleteTodo();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<string>('medium');
  const [reminder, setReminder] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!existing) return;
    setTitle(existing.title);
    setDescription(existing.description ?? '');
    setSubject(existing.subject ?? '');
    setDueDate((existing.due_date ?? '').slice(0, 10));
    setPriority(existing.priority ?? 'medium');
    const r = existing.reminder_at;
    setReminder(r ? (r.includes('T') ? new Date(r).toTimeString().slice(0, 5) : r.slice(0, 5)) : '');
  }, [existing?.id]);

  const save = () => {
    setError(null);
    if (!title.trim()) return setError('Give the task a title.');
    if (dueDate && !DATE_RE.test(dueDate)) return setError('Due date must look like 2026-12-31.');
    if (reminder && !TIME_RE.test(reminder)) return setError('Reminder time must look like 18:30.');
    if (reminder && !dueDate) return setError('Add a due date to set a reminder.');
    const reminderAt = reminder && dueDate ? new Date(`${dueDate}T${reminder}:00`).toISOString() : null;
    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      subject: subject.trim() || null,
      due_date: dueDate || null,
      priority,
      reminder_at: reminderAt,
    };
    const done = { onSuccess: () => router.back(), onError: (e: any) => setError(e?.message ?? 'Could not save the task.') };
    if (existing) update.mutate({ id: existing.id, patch: payload }, done);
    else add.mutate(payload, done);
  };

  const remove = () => {
    if (!existing) return;
    const go = () => del.mutate(existing.id, { onSuccess: () => router.back() });
    if (Platform.OS === 'web') { if (globalThis.confirm?.('Delete this task?')) go(); return; }
    Alert.alert('Delete task?', existing.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };

  return (
    <StudentScreen
      title={existing ? 'Edit task' : 'New task'}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {existing && <Button label="Delete" variant="outline" icon="trash-outline" onPress={remove} loading={del.isPending} style={{ flex: 1 }} />}
          <Button label={existing ? 'Save changes' : 'Add task'} icon="checkmark" onPress={save} loading={add.isPending || update.isPending} style={{ flex: 2 }} />
        </View>
      }
    >
      <WhiteCard>
        <Field label="Task title" required>
          <Input value={title} onChangeText={setTitle} placeholder="e.g. Revise Chapter 4 — Thermodynamics" maxLength={120} />
        </Field>
        <Field label="Subject">
          <Input value={subject} onChangeText={setSubject} placeholder="e.g. Physics" maxLength={40} />
        </Field>
        <Field label="Description">
          <Input value={description} onChangeText={setDescription} placeholder="Notes, page numbers, goals…" multiline maxLength={500} />
        </Field>
      </WhiteCard>

      <WhiteCard style={{ marginTop: 14 }}>
        <Field label="Due date" hint="Format YYYY-MM-DD">
          <View style={s.quick}>
            <Pill label="Today" active={dueDate === plusDays(0)} onPress={() => setDueDate(plusDays(0))} />
            <Pill label="Tomorrow" active={dueDate === plusDays(1)} onPress={() => setDueDate(plusDays(1))} />
            <Pill label="Next week" active={dueDate === plusDays(7)} onPress={() => setDueDate(plusDays(7))} />
            {dueDate ? <Pill label="Clear" onPress={() => { setDueDate(''); setReminder(''); }} /> : null}
          </View>
          <Input value={dueDate} onChangeText={setDueDate} placeholder="2026-12-31" maxLength={10} />
        </Field>
        <Field label="Priority">
          <View style={s.quick}>
            {PRIORITIES.map((p) => <Pill key={p} label={p[0].toUpperCase() + p.slice(1)} active={priority === p} onPress={() => setPriority(p)} />)}
          </View>
        </Field>
        <Field label="Reminder time" hint="24-hour time on the due date, e.g. 18:30">
          <Input value={reminder} onChangeText={setReminder} placeholder="18:30" maxLength={5} keyboardType="numbers-and-punctuation" />
        </Field>
      </WhiteCard>
      {error ? <Text style={s.error}>{error}</Text> : null}
    </StudentScreen>
  );
}

const s = StyleSheet.create({
  quick: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 },
  error: { color: Tone.error.fg, fontSize: 13, fontWeight: '700', marginTop: 12, textAlign: 'center' },
});
void UI;
