import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLibrarians, useLibraries } from '../../../../src/hooks/useOwner';
import { Button } from '../../../../src/components/ui/Button';
import { fmtDate } from '../../../../src/components/owner/kit';
import { Page, Search, ChipScroll, ListCard, ListItem, QueryState, Empty } from '../../../../src/components/owner/ui';
import { fileUrl } from '../../../../src/lib/api';

export default function LibrariansScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [libraryId, setLibraryId] = useState('');
  const [status, setStatus] = useState<'' | 'active' | 'inactive'>('');
  const libs = useLibraries();
  const q = useLibrarians();
  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (q.data ?? []).filter(l =>
      (!libraryId || l.library_id === libraryId) &&
      (!status || (status === 'active') === l.is_active) &&
      (!t || [l.full_name, l.phone, l.email, l.employee_id].some(v => (v ?? '').toLowerCase().includes(t))));
  }, [q.data, search, libraryId, status]);

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Button label="Create librarian" icon="person-add-outline" onPress={() => router.push('/owner/librarian-form' as any)} />
      <View style={{ marginTop: 16 }}><Search value={search} onChange={setSearch} placeholder="Search name, mobile or employee ID" /></View>
      {(libs.data?.length ?? 0) > 1 && (
        <ChipScroll style={{ marginTop: 12 }} value={libraryId} onChange={setLibraryId}
          options={[{ label: 'All libraries', value: '' }, ...(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))]} />
      )}
      <ChipScroll style={{ marginTop: 8 }} value={status} onChange={setStatus}
        options={[{ label: 'All', value: '' }, { label: 'Active', value: 'active' }, { label: 'Inactive', value: 'inactive' }]} />
      <View style={{ marginTop: 14 }}>
        <QueryState query={q}>
          {rows.length ? (
            <ListCard>
              {rows.map((l, i) => (
                <ListItem key={l.id} avatar={{ name: l.full_name, url: fileUrl(l.avatar_url) }} title={l.full_name}
                  meta={[l.employee_id, l.phone].filter(Boolean).join(' · ')}
                  meta2={[l.library_name ?? 'No library assigned', l.joining_date && `Joined ${fmtDate(l.joining_date, true)}`].filter(Boolean).join(' · ')}
                  pill={{ label: l.is_active ? 'Active' : 'Inactive', tone: l.is_active ? 'success' : 'neutral' }}
                  onPress={() => router.push(`/owner/librarian/${l.id}` as any)} last={i === rows.length - 1} />
              ))}
            </ListCard>
          ) : (
            <Empty icon="id-card-outline" title={q.data?.length ? 'No matching librarians' : 'No librarians yet'}
              text={q.data?.length ? 'Try another search or filter.' : 'Create a librarian account to run daily operations at a library.'}
              action={q.data?.length ? undefined : 'Create librarian'} onAction={() => router.push('/owner/librarian-form' as any)} />
          )}
        </QueryState>
      </View>
    </Page>
  );
}
