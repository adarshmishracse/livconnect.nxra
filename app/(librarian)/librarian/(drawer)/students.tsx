import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Page, SearchBox, FilterChips, ListCard, ListRow, EmptyState, QueryState, ActionButton, ExportButton, inr,
} from '../../../../src/components/common';
import { UI } from '../../../../src/constants/colors';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useFloors, useLibList, useLibrarianLibrary } from '../../../../src/hooks/useLibrarian';
import { LibrarySwitcher, ShiftChips, label } from '../../../../src/components/librarian/kit';

const MEMBERSHIP = ['', 'active', 'expiring', 'expired', 'pending', 'suspended', 'none'] as const;
const PAYMENT = ['', 'paid', 'partial', 'pending'] as const;

export default function StudentsScreen() {
  const router = useRouter();
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const [search, setSearch] = useState('');
  const [membership, setMembership] = useState<string>('');
  const [payment, setPayment] = useState<string>('');
  const [shift, setShift] = useState<string>('');
  const [floor, setFloor] = useState<string>('');
  const floors = useFloors();
  const params = {
    search: search.trim() || undefined, membership_status: membership || undefined, payment_status: payment || undefined,
    shift_id: shift || undefined, floor_id: floor || undefined,
  };
  const q = useLibList('students', svc.students, params);
  const items = q.data?.items ?? [];

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <LibrarySwitcher />
      <View style={styles.top}>
        <ActionButton label="Add student" icon="person-add-outline" onPress={() => router.push('/librarian/student-add' as any)} style={{ flex: 1 }} />
      </View>
      <SearchBox value={search} onChangeText={setSearch} placeholder="Search name, student ID or mobile" />
      <View style={styles.filters}>
        <FilterChips options={MEMBERSHIP.map((v) => ({ label: v ? label(v) : 'All memberships', value: v }))} value={membership} onChange={setMembership} />
        <FilterChips options={PAYMENT.map((v) => ({ label: v ? label(v) : 'All payments', value: v }))} value={payment} onChange={setPayment} />
        <ShiftChips value={shift} onChange={setShift} allLabel="All shifts" />
        {(floors.data ?? []).length > 1 && (
          <FilterChips options={[{ label: 'All floors', value: '' }, ...(floors.data ?? []).map((f: any) => ({ label: f.name, value: f.id }))]} value={floor} onChange={setFloor} />
        )}
      </View>

      <View style={styles.countRow}>
        <Text style={styles.count}>{items.length} student{items.length === 1 ? '' : 's'}</Text>
        <ExportButton path="/librarian/students" params={{ library_id: libraryId, ...params }} baseName="students" />
      </View>

      <QueryState query={q} skeletonRows={6}>
        {items.length ? (
          <ListCard>
            {items.map((s: any, i: number) => (
              <ListRow
                key={s.id}
                avatar={{ name: s.name, url: s.photo }}
                title={s.name}
                subtitle={`${s.student_id ?? ''}${s.mobile ? ` · ${s.mobile}` : ''}`}
                meta={s.seat_number ? `${s.floor ? `${s.floor} · ` : ''}Seat ${s.seat_number} · ${s.shift ?? ''}` : label(s.membership_status)}
                value={Number(s.remaining) > 0 ? `${inr(s.remaining)} due` : null}
                status={s.student_status === 'suspended' ? 'suspended' : s.membership_status === 'none' ? null : s.membership_status}
                onPress={() => router.push(`/librarian/student/${s.id}` as any)}
                last={i === items.length - 1}
              />
            ))}
          </ListCard>
        ) : (
          <EmptyState icon="people-outline" title="No students found"
            message={search || membership || payment || shift ? 'Try clearing the filters.' : 'Add your first student or approve a booking request.'}
            actionLabel="Add student" onAction={() => router.push('/librarian/student-add' as any)} />
        )}
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  filters: { gap: 10, marginTop: 12 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 10, gap: 8 },
  count: { fontSize: 13, fontWeight: '700', color: UI.textMuted },
});
