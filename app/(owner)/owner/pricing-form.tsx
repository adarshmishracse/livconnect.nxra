import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Product, UI } from '../../../src/constants/colors';
import { ownerService, PricingInput } from '../../../src/services/owner.service';
import { useFloorSeats, useFloors, useLibraries, useOwnerMutation, usePlans, usePricing, useShifts } from '../../../src/hooks/useOwner';
import { useUIStore } from '../../../src/store/uiStore';
import { Input } from '../../../src/components/ui/Input';
import { Button } from '../../../src/components/ui/Button';
import { Chips, errorMessage, inr, Segmented, todayISO, Note } from '../../../src/components/owner/kit';
import { Page, ScreenHeader, Card, SectionTitle, ChipScroll, FieldLabel, SwitchRow, Loading, labelFor } from '../../../src/components/owner/ui';

const CATEGORIES = ['standard', 'premium', 'ac', 'cabin', 'window'];
type Target = 'library' | 'floor' | 'category' | 'seat';

export default function PricingForm() {
  const params = useLocalSearchParams<{ id?: string; library_id?: string }>();
  const router = useRouter();
  const toast = useUIStore(s => s.addToast);
  const libs = useLibraries();
  const [libraryId, setLibraryId] = useState(params.library_id ?? '');
  const all = usePricing(libraryId || undefined);
  const existing = all.data?.find(r => r.id === params.id);
  const [target, setTarget] = useState<Target>('library');
  const [floorId, setFloorId] = useState('');
  const [category, setCategory] = useState('standard');
  const [seatId, setSeatId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [planId, setPlanId] = useState('');
  const [price, setPrice] = useState('');
  const [discount, setDiscount] = useState('');
  const [promo, setPromo] = useState('');
  const [renewal, setRenewal] = useState(false);
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState('');
  const [active, setActive] = useState(true);

  useEffect(() => { if (!libraryId && libs.data?.[0]) setLibraryId(libs.data[0].id); }, [libs.data]);
  useEffect(() => {
    const r = existing;
    if (!r) return;
    setTarget(r.seat_id ? 'seat' : r.seat_category ? 'category' : r.floor_id ? 'floor' : 'library');
    setFloorId(r.floor_id ?? ''); setCategory(r.seat_category ?? 'standard'); setSeatId(r.seat_id ?? ''); setShiftId(r.shift_id ?? '');
    setPlanId(r.plan_id); setPrice(String(r.price)); setDiscount(r.discount_pct ? String(r.discount_pct) : ''); setPromo(r.promo_label ?? '');
    setRenewal(!!r.is_renewal); setFrom(r.effective_from?.slice(0, 10) ?? todayISO()); setTo(r.effective_to?.slice(0, 10) ?? ''); setActive(r.status !== 'inactive');
  }, [existing?.id]);

  const floors = useFloors(libraryId || undefined);
  const shifts = useShifts(libraryId || undefined);
  const plans = usePlans(libraryId || undefined);
  const seatQ = useFloorSeats(target === 'seat' ? floorId || undefined : undefined);
  const seats = { data: seatQ.data?.seats };
  const activePlans = (plans.data ?? []).filter(p => p.is_active !== false).sort((a, b) => a.duration_days - b.duration_days);
  useEffect(() => {
    if (planId || !activePlans.length) return;
    setPlanId((activePlans.find(p => p.duration_days === 30) ?? activePlans[0]!).id);
  }, [plans.data]);

  const finalPrice = useMemo(() => {
    const p = Number(price), d = Number(discount || 0);
    return p > 0 ? Math.round(p * (1 - d / 100)) : 0;
  }, [price, discount]);
  const plan = plans.data?.find(p => p.id === planId);

  const save = useOwnerMutation((d: PricingInput) => (params.id ? ownerService.updatePricing(params.id, d) : ownerService.createPricing(d)));
  const submit = () => {
    if (!libraryId || !planId) return toast({ type: 'error', message: 'Choose a library and a membership duration' });
    if (!(Number(price) > 0)) return toast({ type: 'error', message: 'Enter a price above ₹0' });
    if (discount && !(Number(discount) >= 0 && Number(discount) < 100)) return toast({ type: 'error', message: 'Discount must be between 0 and 99%' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || (to && !/^\d{4}-\d{2}-\d{2}$/.test(to))) return toast({ type: 'error', message: 'Dates must look like 2026-12-01' });
    if ((target === 'floor' || target === 'seat') && !floorId) return toast({ type: 'error', message: 'Choose a floor' });
    if (target === 'seat' && !seatId) return toast({ type: 'error', message: 'Choose a seat' });
    save.mutate({
      library_id: libraryId, floor_id: target === 'floor' || target === 'seat' ? floorId : null, seat_id: target === 'seat' ? seatId : null,
      seat_category: target === 'category' ? category : null, shift_id: shiftId || null, plan_id: planId, price: Number(price),
      discount_pct: Number(discount || 0), promo_label: promo.trim() || null, is_renewal: renewal, effective_from: from, effective_to: to || null,
      status: active ? 'active' : 'inactive',
    }, {
      onSuccess: () => { toast({ type: 'success', message: 'Price saved' }); router.back(); },
      onError: e => toast({ type: 'error', message: errorMessage(e) }),
    });
  };

  if (params.id && all.isLoading) return <><ScreenHeader title="Edit price" /><Loading /></>;
  const shiftName = shifts.data?.find(s => s.id === shiftId)?.name ?? 'any shift';
  const targetLabel = target === 'seat' ? `seat ${seats.data?.find(x => x.id === seatId)?.seat_number ?? '—'}` :
    target === 'category' ? `${labelFor(category)} seats` : target === 'floor' ? (floors.data?.find(x => x.id === floorId)?.name ?? 'a floor') : 'every seat';

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={params.id ? 'Edit price' : 'Create pricing'} />
      <Page>
        <Card>
          <FieldLabel text="Library" required />
          <ChipScroll value={libraryId} onChange={v => { setLibraryId(v); setFloorId(''); setSeatId(''); setShiftId(''); setPlanId(''); }}
            options={(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))} />
          <View style={{ height: 14 }} />
          <FieldLabel text="Applies to" required />
          <Segmented value={target} onChange={setTarget} options={[
            { label: 'Library', value: 'library' }, { label: 'Floor', value: 'floor' }, { label: 'Category', value: 'category' }, { label: 'Seat', value: 'seat' },
          ]} />
          {(target === 'floor' || target === 'seat') && (<>
            <View style={{ height: 14 }} /><FieldLabel text="Floor" required />
            <ChipScroll value={floorId} onChange={v => { setFloorId(v); setSeatId(''); }} options={(floors.data ?? []).map(f => ({ label: f.name, value: f.id }))} />
          </>)}
          {target === 'category' && (<>
            <View style={{ height: 14 }} /><FieldLabel text="Seat category" required />
            <Chips value={category} onChange={setCategory} options={CATEGORIES.map(c => ({ label: c === 'ac' ? 'AC' : labelFor(c), value: c }))} />
          </>)}
          {target === 'seat' && !!floorId && (<>
            <View style={{ height: 14 }} /><FieldLabel text="Seat" required />
            <ChipScroll value={seatId} onChange={setSeatId} options={(seats.data ?? []).map(st => ({ label: st.seat_number, value: st.id }))} />
          </>)}
        </Card>

        <SectionTitle title="Shift & duration" />
        <Card>
          <FieldLabel text="Shift" />
          <ChipScroll value={shiftId} onChange={setShiftId} options={[{ label: 'Any shift', value: '' }, ...(shifts.data ?? []).map(sh => ({ label: sh.name, value: sh.id }))]} />
          <View style={{ height: 14 }} />
          <FieldLabel text="Membership duration" required />
          <ChipScroll value={planId} onChange={setPlanId} options={activePlans.map(p => ({ label: `${p.name} · ${p.duration_days} days`, value: p.id }))} />
          {!plans.data?.length && <Text style={s.hint}>Add membership plans first on the Plans & Pricing screen.</Text>}
        </Card>

        <SectionTitle title="Price" />
        <Card>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1.3 }}><Input label="Price (₹)" required keyboardType="number-pad" value={price} onChangeText={v => setPrice(v.replace(/[^\d.]/g, ''))} placeholder={plan ? String(plan.base_fee) : '800'} /></View>
            <View style={{ flex: 1 }}><Input label="Discount %" keyboardType="number-pad" value={discount} onChangeText={v => setDiscount(v.replace(/[^\d.]/g, ''))} placeholder="0" /></View>
          </View>
          <Input label="Promotion label" value={promo} onChangeText={setPromo} placeholder="Optional, e.g. Diwali offer" />
          <SwitchRow label="Renewal price" hint="Used when an existing member renews" value={renewal} onChange={setRenewal} />
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
            <View style={{ flex: 1 }}><Input label="Effective from" value={from} onChangeText={setFrom} placeholder="YYYY-MM-DD" maxLength={10} /></View>
            <View style={{ flex: 1 }}><Input label="Until (optional)" value={to} onChangeText={setTo} placeholder="YYYY-MM-DD" maxLength={10} /></View>
          </View>
          <SwitchRow label="Active" value={active} onChange={setActive} last />
        </Card>

        <Card style={s.preview}>
          <Text style={s.previewLabel}>Student pays</Text>
          <Text style={s.previewValue}>{finalPrice ? inr(finalPrice) : '—'}</Text>
          <Text style={s.previewText}>for {plan ? `${plan.name} (${plan.duration_days} days)` : 'the chosen plan'} · {targetLabel} · {shiftName}{renewal ? ' · on renewal' : ''}</Text>
        </Card>
        <View style={{ marginTop: 12 }}><Note text="Approved bookings keep the price agreed at approval. Future price changes only apply to new bookings and renewals." /></View>

        <Button label={params.id ? 'Save changes' : 'Save price'} onPress={submit} loading={save.isPending} style={{ marginTop: 22 }} />
      </Page>
    </View>
  );
}

const s = StyleSheet.create({
  hint: { fontSize: 12, color: UI.textMuted, marginTop: 8 },
  preview: { marginTop: 22, backgroundColor: Product.blueBright, alignItems: 'center', paddingVertical: 20 },
  previewLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '700' },
  previewValue: { color: '#fff', fontSize: 32, fontWeight: '800', marginTop: 4 },
  previewText: { color: 'rgba(255,255,255,0.85)', fontSize: 12, textAlign: 'center', marginTop: 6, paddingHorizontal: 10 },
});
