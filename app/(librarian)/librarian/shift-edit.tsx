import React, { useEffect, useState } from 'react';
import { View, Text, Switch, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Page, PageHeader, SectionCard, Field, ActionButton, Note, errorMessage } from '../../../src/components/common';
import { Product, UI } from '../../../src/constants/colors';
import { useUIStore } from '../../../src/store/uiStore';
import { librarianService as svc } from '../../../src/services/librarian.service';
import { useDetail, useLibMutation, useLibrarianLibrary } from '../../../src/hooks/useLibrarian';
import { DayPills, toDays, WEEKDAYS } from '../../../src/components/librarian/kit';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Create (no id) or edit (?id=) a shift: name, times, working days, capacity, booking availability, status. */
export default function ShiftEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const existing = useDetail('shift', id, svc.shift);
  const [f, setF] = useState({ name: '', start_time: '', end_time: '', capacity: '', working_days: [...WEEKDAYS], booking_open: true, is_active: true });
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof f, v: any) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    const s = existing.data;
    if (s) setF({
      name: s.name, start_time: s.start_time, end_time: s.end_time, capacity: String(s.capacity ?? ''),
      working_days: toDays(s.working_days).length ? toDays(s.working_days) : [...WEEKDAYS], booking_open: !!s.booking_open, is_active: !!s.is_active,
    });
  }, [existing.data]);

  const errors = {
    name: f.name.trim().length < 1 ? 'Shift name is required' : null,
    start_time: !TIME.test(f.start_time) ? 'Use 24-hour HH:MM, e.g. 06:00' : null,
    end_time: !TIME.test(f.end_time) ? 'Use 24-hour HH:MM, e.g. 10:00' : f.end_time === f.start_time ? 'End must differ from start' : null,
    capacity: f.capacity && !/^\d+$/.test(f.capacity) ? 'Whole number' : null,
    days: f.working_days.length ? null : 'Pick at least one day',
  };
  const valid = !Object.values(errors).some(Boolean);

  const save = useLibMutation(async () => {
    const body = {
      library_id: libraryId, name: f.name.trim(), start_time: f.start_time, end_time: f.end_time,
      capacity: f.capacity ? Number(f.capacity) : 0, working_days: f.working_days, booking_open: f.booking_open, is_active: f.is_active,
    };
    return id ? svc.updateShift(id, body) : svc.createShift(body);
  });

  const submit = () => {
    setTouched(true);
    if (!valid) return;
    save.mutate(undefined, {
      onSuccess: () => { toast({ type: 'success', message: id ? 'Shift updated' : 'Shift created' }); router.back(); },
      onError: (e) => toast({ type: 'error', message: errorMessage(e) }),
    });
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);
  const overnight = TIME.test(f.start_time) && TIME.test(f.end_time) && f.end_time < f.start_time;

  return (
    <Page header={<PageHeader title={id ? 'Edit shift' : 'Create shift'} fallbackHref="/librarian/shifts" />}>
      <SectionCard title="Shift details" style={{ marginTop: 0 }}>
        <Field label="Shift name" required icon="time-outline" placeholder="e.g. Morning" value={f.name} onChangeText={(v) => set('name', v)} error={err('name')} />
        <View style={styles.row}>
          <Field label="Start time" required placeholder="06:00" value={f.start_time} onChangeText={(v) => set('start_time', v)} error={err('start_time')} style={{ flex: 1 }} maxLength={5} />
          <Field label="End time" required placeholder="10:00" value={f.end_time} onChangeText={(v) => set('end_time', v)} error={err('end_time')} style={{ flex: 1 }} maxLength={5} />
        </View>
        {overnight && <Note text="This shift crosses midnight (overnight)." />}
        <Field label="Maximum capacity" icon="people-outline" placeholder="0 = all seats" keyboardType="number-pad" value={f.capacity}
          onChangeText={(v) => set('capacity', v)} error={err('capacity')} hint="Leave 0 to allow every seat in the library." />
      </SectionCard>

      <SectionCard title="Working days">
        <DayPills value={f.working_days} onChange={(d) => set('working_days', d)} />
        {!!err('days') && <Text style={styles.err}>{err('days')}</Text>}
      </SectionCard>

      <SectionCard title="Availability">
        <View style={styles.toggle}>
          <View style={{ flex: 1 }}>
            <Text style={styles.tTitle}>Open for booking</Text>
            <Text style={styles.tSub}>Students can request seats in this shift</Text>
          </View>
          <Switch value={f.booking_open} onValueChange={(v) => set('booking_open', v)} trackColor={{ true: Product.blueBright }} />
        </View>
        <View style={[styles.toggle, styles.toggleBorder]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.tTitle}>Active</Text>
            <Text style={styles.tSub}>Inactive shifts are hidden from students</Text>
          </View>
          <Switch value={f.is_active} onValueChange={(v) => set('is_active', v)} trackColor={{ true: Product.blueBright }} />
        </View>
      </SectionCard>

      <ActionButton label={id ? 'Save changes' : 'Create shift'} onPress={submit} loading={save.isPending} style={{ marginTop: 22 }} />
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  err: { fontSize: 11.5, color: UI.danger, marginTop: 8 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  toggleBorder: { borderTopWidth: 1, borderTopColor: '#EEF2F7', marginTop: 8, paddingTop: 14 },
  tTitle: { fontSize: 15, fontWeight: '700', color: UI.text },
  tSub: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
});
