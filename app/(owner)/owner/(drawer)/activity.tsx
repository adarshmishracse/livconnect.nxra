import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { UI, Tone } from '../../../../src/constants/colors';
import { ActivityLog } from '../../../../src/services/owner.service';
import { useActivity, useLibraries } from '../../../../src/hooks/useOwner';
import { Page, Search, ChipScroll, ListCard, ListItem, QueryState, Empty, Sheet, InfoRow, FieldLabel, labelFor } from '../../../../src/components/owner/ui';
import { IconName } from '../../../../src/components/owner/kit';

const ROLE_LABEL: Record<string, string> = { owner: 'Owner', librarian: 'Librarian', student: 'Student', founder: 'Founder', library_owner: 'Owner', library_admin: 'Owner', branch_manager: 'Librarian', staff: 'Librarian', member: 'Student', super_admin: 'Founder' };
const ICON: Record<string, IconName> = { payment: 'cash-outline', seat: 'grid-outline', booking: 'bookmark-outline', expense: 'receipt-outline', library: 'business-outline', membership: 'id-card-outline', student: 'person-outline', complaint: 'chatbubble-outline' };
const when = (ts: string) => new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const shortWhen = (ts: string) => {
  const d = new Date(ts);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
/** "complaint.status_changed" → "Complaint status changed", "auth.login" → "Logged in". */
const actionLabel = (action: string) => {
  if (action === 'auth.login') return 'Logged in';
  if (action === 'auth.logout') return 'Logged out';
  const words = action.replace(/[._]/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const show = (v: any) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export default function ActivityScreen() {
  const libs = useLibraries();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [role, setRole] = useState('');
  const [libraryId, setLibraryId] = useState('');
  const [open, setOpen] = useState<ActivityLog | null>(null);
  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 350); return () => clearTimeout(t); }, [search]);
  const q = useActivity({ search: debounced, role, library_id: libraryId });

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Search value={search} onChange={setSearch} placeholder="Search user, action or record" />
      <ChipScroll style={{ marginTop: 12 }} value={role} onChange={setRole} options={[
        { label: 'Everyone', value: '' }, { label: 'Owner', value: 'owner' }, { label: 'Librarian', value: 'librarian' }, { label: 'Student', value: 'student' },
      ]} />
      {(libs.data?.length ?? 0) > 1 && (
        <ChipScroll style={{ marginTop: 8 }} value={libraryId} onChange={setLibraryId}
          options={[{ label: 'All libraries', value: '' }, ...(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))]} />
      )}
      <View style={{ marginTop: 14 }}>
        <QueryState query={q} skeleton={8}>
          {q.data?.length ? (
            <ListCard>
              {q.data.map((a, i, arr) => (
                <ListItem key={a.id} icon={ICON[(a.resource_type ?? '').split('_')[0]!] ?? 'flash-outline'} tone="info"
                  title={actionLabel(a.action)} meta={`${a.user_name ?? 'System'} · ${ROLE_LABEL[a.role ?? ''] ?? labelFor(a.role)}`}
                  meta2={[labelFor(a.resource_type), a.library_name].filter(Boolean).join(' · ')} rightSub={shortWhen(a.created_at)}
                  onPress={() => setOpen(a)} last={i === arr.length - 1} />
              ))}
            </ListCard>
          ) : <Empty icon="time-outline" title="No activity found" text="Important actions by owners, librarians and students are logged here." />}
        </QueryState>
      </View>

      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open ? actionLabel(open.action) : ''}>
        {open && <LogDetail log={open} />}
      </Sheet>
    </Page>
  );
}

function LogDetail({ log }: { log: ActivityLog }) {
  const keys = [...new Set([...Object.keys(log.old_values ?? {}), ...Object.keys(log.new_values ?? {})])]
    .filter(k => !['updated_at', 'created_at', 'password_hash'].includes(k));
  const changed = keys.filter(k => show(log.old_values?.[k]) !== show(log.new_values?.[k]));
  return (
    <>
      <View style={st.box}>
        <InfoRow label="Log ID" value={log.id.slice(0, 8).toUpperCase()} />
        <InfoRow label="User" value={log.user_name ?? 'System'} />
        <InfoRow label="Role" value={ROLE_LABEL[log.role ?? ''] ?? labelFor(log.role)} />
        <InfoRow label="Record" value={[labelFor(log.resource_type), log.resource_id?.slice(0, 8)].filter(Boolean).join(' · ')} />
        <InfoRow label="Library" value={log.library_name} />
        <InfoRow label="When" value={when(log.created_at)} last />
      </View>
      <FieldLabel text={changed.length ? `${changed.length} field${changed.length === 1 ? '' : 's'} changed` : 'Values'} />
      {(changed.length ? changed : keys).length ? (changed.length ? changed : keys).map(k => (
        <View key={k} style={st.diff}>
          <Text style={st.key}>{labelFor(k)}</Text>
          <View style={st.diffRow}>
            {log.old_values && <View style={[st.val, { backgroundColor: Tone.error.bg }]}><Text style={[st.valText, { color: Tone.error.fg }]} numberOfLines={4}>{show(log.old_values[k])}</Text></View>}
            {log.new_values && <View style={[st.val, { backgroundColor: Tone.success.bg }]}><Text style={[st.valText, { color: Tone.success.fg }]} numberOfLines={4}>{show(log.new_values[k])}</Text></View>}
          </View>
        </View>
      )) : <Text style={st.muted}>No stored values for this action.</Text>}
      {!!(log.old_values && log.new_values) && <Text style={st.legend}>Red = before · Green = after</Text>}
    </>
  );
}

const st = StyleSheet.create({
  box: { backgroundColor: '#F6F8FD', borderRadius: 14, paddingHorizontal: 12, marginBottom: 14 },
  diff: { marginBottom: 12 },
  key: { fontSize: 12, fontWeight: '700', color: UI.textBody, marginBottom: 6 },
  diffRow: { flexDirection: 'row', gap: 8 },
  val: { flex: 1, borderRadius: 10, padding: 10 },
  valText: { fontSize: 13, fontWeight: '600' },
  muted: { fontSize: 13, color: UI.textMuted },
  legend: { fontSize: 11, color: UI.textFaint, marginTop: 4 },
});
