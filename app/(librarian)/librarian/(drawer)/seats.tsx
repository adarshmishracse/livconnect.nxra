import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import {
  Page, FilterChips, SectionCard, EmptyState, QueryState, StatusPill, ListRow, ActionButton, ConfirmSheet, SkeletonList,
  inr, fmtDate, errorMessage,
} from '../../../../src/components/common';
import { Product, UI, CardShadow } from '../../../../src/constants/colors';
import { useUIStore } from '../../../../src/store/uiStore';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { LK, useFloors, useLibMutation, useLibrarianLibrary, useShifts } from '../../../../src/hooks/useLibrarian';
import { SeatLayout, SeatLegend, seatTone, type SeatCell } from '../../../../src/components/librarian/SeatLayout';
import { InfoLine, LibrarySwitcher, PickedStudent, PlanChips, StudentPickerModal, label } from '../../../../src/components/librarian/kit';

export default function SeatsScreen() {
  const floors = useFloors();
  const shifts = useShifts();
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const [floorId, setFloorId] = useState<string>('');
  const [shiftId, setShiftId] = useState<string>('');
  const [open, setOpen] = useState<SeatCell | null>(null);
  const floorList = floors.data ?? [];
  const shiftList = (shifts.data ?? []).filter((s: any) => s.is_active);

  useEffect(() => { if (!floorId && floorList.length) setFloorId(floorList[0]!.id); }, [floorList.length]);
  useEffect(() => { if (!shiftId && shiftList.length) setShiftId(shiftList[0]!.id); }, [shiftList.length]);

  const seats = useQuery({
    queryKey: LK.of('floor-seats', floorId, shiftId, libraryId),
    queryFn: () => svc.floorSeats(floorId, shiftId || undefined),
    enabled: !!floorId,
  });
  const cells: SeatCell[] = (seats.data?.seats ?? []).map((s: any) => ({ ...s, student_name: s.assigned_student?.name }));
  const counts = seats.data?.counts ?? {};
  const floor = floorList.find((f: any) => f.id === floorId);

  return (
    <Page refreshing={seats.isRefetching} onRefresh={() => { floors.refetch(); seats.refetch(); }}>
      <LibrarySwitcher />
      <QueryState query={floors} skeletonRows={3}>
        {floorList.length ? (
          <>
            <Text style={styles.label}>Floor</Text>
            <FilterChips options={floorList.map((f: any) => ({ label: f.name, value: f.id }))} value={floorId} onChange={setFloorId} />
            <Text style={styles.label}>Shift</Text>
            <FilterChips options={shiftList.map((s: any) => ({ label: s.name, value: s.id }))} value={shiftId} onChange={setShiftId} />

            <View style={styles.summary}>
              {(['available', 'occupied', 'reserved', 'maintenance'] as const).map((k) => (
                <View key={k} style={[styles.sumCell, { backgroundColor: seatTone(k).bg }]}>
                  <Text style={[styles.sumNum, { color: seatTone(k).fg }]}>{(counts[k] ?? 0) + (k === 'maintenance' ? counts.blocked ?? 0 : 0)}</Text>
                  <Text style={styles.sumLabel}>{k === 'maintenance' ? 'Blocked / maint.' : seatTone(k).label}</Text>
                </View>
              ))}
            </View>

            <SectionCard title={floor ? `${floor.name} · ${floor.total_seats} seats` : 'Seats'}>
              {seats.isLoading ? <SkeletonList rows={3} /> : cells.length ? (
                <>
                  <SeatLayout seats={cells} onPress={setOpen} columns={5} />
                  <View style={{ marginTop: 14 }}><SeatLegend /></View>
                </>
              ) : <EmptyState compact icon="apps-outline" title="No seats on this floor" message="The owner adds seats from Floor & Seat Management." />}
            </SectionCard>
          </>
        ) : <EmptyState icon="apps-outline" title="No floors yet" message="The owner creates floors and seats for this library." />}
      </QueryState>

      <SeatSheet seat={open} shiftId={shiftId} onClose={() => setOpen(null)} />
    </Page>
  );
}

function SeatSheet({ seat, shiftId, onClose }: { seat: SeatCell | null; shiftId: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const q = useQuery({ queryKey: LK.of('seat', seat?.id), queryFn: () => svc.seat(seat!.id), enabled: !!seat });
  const d = q.data;
  const [picker, setPicker] = useState(false);
  const [student, setStudent] = useState<any>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | { kind: 'release'; membership_id: string; name: string } | { kind: 'status'; status: string }>(null);
  useEffect(() => { setStudent(null); setPlan(null); }, [seat?.id]);

  const fail = (e: unknown) => toast({ type: 'error', message: errorMessage(e) });
  const assign = useLibMutation(() => svc.assignSeat(seat!.id, { member_id: student.id, shift_id: shiftId, plan_id: plan! }));
  const release = useLibMutation((membershipId: string) => svc.releaseSeat(seat!.id, membershipId));
  const setStatus = useLibMutation((status: string) => svc.updateSeat(seat!.id, { status }));

  const inShift = (d?.current_allocations ?? []).find((a: any) => a.shift_id === shiftId);
  const status = d?.status ?? seat?.status;
  const blocked = status === 'blocked' || status === 'maintenance';

  return (
    <Modal visible={!!seat} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.sheetHead}>
          <View style={[styles.seatBadge, { backgroundColor: seatTone(seat?.status).bg, borderColor: seatTone(seat?.status).border }]}>
            <Text style={[styles.seatBadgeText, { color: seatTone(seat?.status).fg }]}>{seat?.seat_number}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sheetTitle}>Seat {seat?.seat_number}</Text>
            <Text style={styles.sheetSub}>{d?.floor ?? ''} · {(d?.category ?? seat?.category ?? 'standard')}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={styles.close}><Ionicons name="close" size={22} color={UI.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <SectionCard style={{ marginTop: 0 }}>
            <InfoLine label="Status in this shift" value={<StatusPill status={seat?.status} label={seatTone(seat?.status).label} />} />
            <InfoLine label="Price (shortest plan)" value={seat?.price != null ? inr(seat.price) : '—'} last={!inShift} />
            {inShift && (
              <>
                <InfoLine label="Assigned student" value={inShift.assigned_student} strong />
                <InfoLine label="Allocation start" value={fmtDate(inShift.allocation_start, true)} />
                <InfoLine label="Membership expiry" value={fmtDate(inShift.membership_expiry, true)} />
                <InfoLine label="Agreed price" value={inr(inShift.agreed_price)} last />
              </>
            )}
          </SectionCard>

          {q.isLoading ? <SkeletonList rows={2} /> : (
            <>
              {(d?.current_allocations ?? []).length > 0 && (
                <SectionCard title="Current allocations" padded={false}>
                  {d.current_allocations.map((a: any, i: number, arr: any[]) => (
                    <ListRow key={a.membership_id} icon="person-outline" title={a.assigned_student} subtitle={`${a.shift} · till ${fmtDate(a.membership_expiry, true)}`}
                      right={
                        <View style={styles.rowBtns}>
                          <Pressable onPress={() => { onClose(); router.push(`/librarian/student/${a.member_id}` as any); }} style={styles.smallBtn}><Text style={styles.smallBtnText}>Change seat</Text></Pressable>
                          <Pressable onPress={() => setConfirm({ kind: 'release', membership_id: a.membership_id, name: a.assigned_student })} style={[styles.smallBtn, styles.smallDanger]}><Text style={[styles.smallBtnText, { color: '#B91C1C' }]}>Release</Text></Pressable>
                        </View>
                      }
                      last={i === arr.length - 1} />
                  ))}
                </SectionCard>
              )}

              {!inShift && !blocked && (
                <SectionCard title="Assign student to this seat">
                  <PickedStudent student={student} onChange={() => setPicker(true)} />
                  <Text style={styles.step}>Membership plan</Text>
                  <PlanChips value={plan} onChange={setPlan} />
                  <ActionButton label="Assign seat" icon="checkmark" style={{ marginTop: 14 }} disabled={!student || !plan || !shiftId} loading={assign.isPending}
                    onPress={() => assign.mutate(undefined, {
                      onSuccess: (r: any) => { toast({ type: 'success', message: `Assigned · ${inr(r.agreed_fee)} due` }); onClose(); },
                      onError: fail,
                    })} />
                </SectionCard>
              )}

              <SectionCard title="Seat status">
                <View style={styles.statusRow}>
                  {blocked ? (
                    <ActionButton label="Make available" icon="checkmark-circle-outline" style={{ flex: 1 }} loading={setStatus.isPending}
                      onPress={() => setConfirm({ kind: 'status', status: 'available' })} />
                  ) : (
                    <>
                      <ActionButton label="Block" icon="ban-outline" variant="secondary" style={{ flex: 1 }} onPress={() => setConfirm({ kind: 'status', status: 'blocked' })} />
                      <ActionButton label="Maintenance" icon="construct-outline" variant="secondary" style={{ flex: 1 }} onPress={() => setConfirm({ kind: 'status', status: 'maintenance' })} />
                    </>
                  )}
                </View>
              </SectionCard>

              <SectionCard title="Allocation history" padded={false}>
                {(d?.allocation_history ?? []).length ? d.allocation_history.slice(0, 15).map((h: any, i: number, arr: any[]) => (
                  <ListRow key={h.id} icon="time-outline" tone={h.is_active ? 'success' : 'neutral'} title={h.student}
                    subtitle={`${h.shift} · ${fmtDate(h.start_date, true)} – ${fmtDate(h.end_date, true)}`}
                    value={inr(h.agreed_price)} status={h.membership_status} last={i === arr.length - 1} />
                )) : <EmptyState compact icon="time-outline" title="Never allocated" />}
              </SectionCard>
            </>
          )}
        </ScrollView>
      </View>

      <StudentPickerModal visible={picker} onClose={() => setPicker(false)} onPick={setStudent} title="Assign a student" />
      <ConfirmSheet
        visible={!!confirm}
        title={confirm?.kind === 'release' ? `Release seat for ${confirm.name}?` : confirm?.kind === 'status' ? `Mark seat as ${label(confirm.status).toLowerCase()}?` : ''}
        message={confirm?.kind === 'release' ? 'The membership stays; only the seat is freed from today.' : confirm?.kind === 'status' && confirm.status !== 'available' ? 'Students cannot book this seat until it is made available again.' : undefined}
        confirmLabel={confirm?.kind === 'release' ? 'Release' : 'Confirm'} destructive={confirm?.kind === 'release'}
        loading={release.isPending || setStatus.isPending}
        onConfirm={() => {
          if (confirm?.kind === 'release') release.mutate(confirm.membership_id, { onSuccess: () => { toast({ type: 'success', message: 'Seat released' }); setConfirm(null); q.refetch(); }, onError: fail });
          else if (confirm?.kind === 'status') setStatus.mutate(confirm.status, { onSuccess: () => { toast({ type: 'success', message: 'Seat status updated' }); setConfirm(null); onClose(); }, onError: fail });
        }}
        onClose={() => setConfirm(null)} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '800', color: UI.textMuted, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8, marginTop: 6 },
  summary: { flexDirection: 'row', gap: 8, marginTop: 16 },
  sumCell: { flex: 1, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  sumNum: { fontSize: 20, fontWeight: '800' },
  sumLabel: { fontSize: 10.5, fontWeight: '700', color: UI.textMuted, marginTop: 2, textAlign: 'center' },
  sheet: { flex: 1, backgroundColor: Product.bg, padding: 16, paddingTop: 20 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  seatBadge: { width: 52, height: 52, borderRadius: 14, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
  seatBadgeText: { fontSize: 14, fontWeight: '800' },
  sheetTitle: { fontSize: 19, fontWeight: '800', color: UI.text },
  sheetSub: { fontSize: 13, color: UI.textMuted, marginTop: 2, textTransform: 'capitalize' },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', ...CardShadow },
  step: { fontSize: 13, fontWeight: '800', color: UI.textBody, marginTop: 14, marginBottom: 8 },
  statusRow: { flexDirection: 'row', gap: 10 },
  rowBtns: { flexDirection: 'row', gap: 6 },
  smallBtn: { paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: UI.tint, justifyContent: 'center' },
  smallDanger: { backgroundColor: '#FEF2F2' },
  smallBtnText: { fontSize: 12, fontWeight: '700', color: Product.blue },
});
