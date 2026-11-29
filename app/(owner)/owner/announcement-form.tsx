import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { UI } from '../../../src/constants/colors';
import { ownerService } from '../../../src/services/owner.service';
import { useLibraries, useOwnerMutation, useStudents } from '../../../src/hooks/useOwner';
import { useUIStore } from '../../../src/store/uiStore';
import { Input } from '../../../src/components/ui/Input';
import { Button } from '../../../src/components/ui/Button';
import { Chips, errorMessage, todayISO, Note } from '../../../src/components/owner/kit';
import { Page, ScreenHeader, Card, SectionTitle, MultiChips, FieldLabel, Search, ListCard, ListItem, SwitchRow } from '../../../src/components/owner/ui';
import { fileUrl } from '../../../src/lib/api';

export default function AnnouncementForm() {
  const router = useRouter();
  const toast = useUIStore(s => s.addToast);
  const libs = useLibraries();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [allLibs, setAllLibs] = useState(true);
  const [libraryIds, setLibraryIds] = useState<string[]>([]);
  const [audience, setAudience] = useState<'students' | 'librarians' | 'both'>('students');
  const [specific, setSpecific] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [start, setStart] = useState(todayISO());
  const [expiry, setExpiry] = useState('');
  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 350); return () => clearTimeout(t); }, [search]);
  const students = useStudents(specific ? { search: debounced, library_id: !allLibs && libraryIds.length === 1 ? libraryIds[0] : undefined } : { search: '__none__' });

  const send = useOwnerMutation((d: Record<string, any>) => ownerService.createAnnouncement(d));
  const submit = () => {
    if (title.trim().length < 3) return toast({ type: 'error', message: 'Write a short title' });
    if (message.trim().length < 3) return toast({ type: 'error', message: 'Write the message' });
    if (!allLibs && !libraryIds.length) return toast({ type: 'error', message: 'Choose at least one library' });
    if (specific && !picked.length) return toast({ type: 'error', message: 'Pick at least one student, or turn off "specific students"' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry))) return toast({ type: 'error', message: 'Dates must look like 2026-12-01' });
    if (expiry && expiry < start) return toast({ type: 'error', message: 'Expiry must be after the start date' });
    const startsAt = start === todayISO() ? new Date().toISOString() : new Date(`${start}T08:00:00`).toISOString();
    send.mutate({
      title: title.trim(), message: message.trim(), library_ids: allLibs ? null : libraryIds, audience,
      student_profile_ids: specific ? picked : null, starts_at: startsAt, expires_at: expiry ? new Date(`${expiry}T23:59:59`).toISOString() : null,
    }, {
      onSuccess: () => { toast({ type: 'success', message: start === todayISO() ? 'Announcement sent' : 'Announcement scheduled' }); router.back(); },
      onError: e => toast({ type: 'error', message: errorMessage(e) }),
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="New announcement" />
      <Page>
        <Card>
          <Input label="Title" required value={title} onChangeText={setTitle} placeholder="e.g. Library closed on Sunday" maxLength={120} />
          <Input label="Message" required value={message} onChangeText={setMessage} multiline numberOfLines={5} placeholder="What should people know?" />
        </Card>

        <SectionTitle title="Who receives it" />
        <Card>
          <FieldLabel text="Audience" />
          <Chips value={audience} onChange={v => setAudience(v as any)} options={[{ label: 'Students', value: 'students' }, { label: 'Librarians', value: 'librarians' }, { label: 'Both', value: 'both' }]} />
          <View style={{ height: 6 }} />
          <SwitchRow label="All libraries" value={allLibs} onChange={setAllLibs} last={allLibs} />
          {!allLibs && <View style={{ marginTop: 10 }}><MultiChips options={(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))} value={libraryIds} onChange={setLibraryIds} /></View>}
          {audience !== 'librarians' && <View style={{ marginTop: 6 }}><SwitchRow label="Specific students only" hint="Send to selected students instead of everyone" value={specific} onChange={setSpecific} last /></View>}
          {specific && audience !== 'librarians' && (
            <View style={{ marginTop: 10 }}>
              <Search value={search} onChange={setSearch} placeholder="Search students" />
              <Text style={s.picked}>{picked.length} selected</Text>
              <ListCard style={{ maxHeight: 320 }}>
                {(students.data ?? []).slice(0, 30).map((st, i, arr) => {
                  const pid = (st as any).profile_id ?? st.id;
                  const on = picked.includes(pid);
                  return (
                    <ListItem key={st.id} avatar={{ name: st.full_name, url: fileUrl(st.avatar_url) }} title={st.full_name} meta={[st.student_code, st.library_name].filter(Boolean).join(' · ')}
                      pill={on ? { label: 'Selected', tone: 'success' } : null}
                      onPress={() => setPicked(p => (on ? p.filter(x => x !== pid) : [...p, pid]))} last={i === arr.length - 1} />
                  );
                })}
              </ListCard>
            </View>
          )}
        </Card>

        <SectionTitle title="Schedule" />
        <Card>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}><Input label="Start date" value={start} onChangeText={setStart} placeholder="YYYY-MM-DD" maxLength={10} /></View>
            <View style={{ flex: 1 }}><Input label="Expiry (optional)" value={expiry} onChangeText={setExpiry} placeholder="YYYY-MM-DD" maxLength={10} /></View>
          </View>
          <Note text="Starting today sends it right away. A future date schedules it; it is delivered on that day." />
        </Card>

        <Button label={start === todayISO() ? 'Send announcement' : 'Schedule announcement'} icon="send" onPress={submit} loading={send.isPending} style={{ marginTop: 22 }} />
      </Page>
    </View>
  );
}

const s = StyleSheet.create({ picked: { fontSize: 12, fontWeight: '700', color: UI.textMuted, marginVertical: 8 } });
