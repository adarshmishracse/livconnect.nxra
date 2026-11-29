import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { ownerService, Plan } from '../../../../src/services/owner.service';
import { useLibraries, useOwnerMutation, usePlans, usePricing } from '../../../../src/hooks/useOwner';
import { useUIStore } from '../../../../src/store/uiStore';
import { Button } from '../../../../src/components/ui/Button';
import { Input } from '../../../../src/components/ui/Input';
import { errorMessage, fmtDate, inr, Note } from '../../../../src/components/owner/kit';
import {
  Page, Card, LibraryPicker, SectionTitle, ListCard, ListItem, QueryState, Empty, Sheet, SwitchRow, FieldLabel, ChipScroll, labelFor,
} from '../../../../src/components/owner/ui';

const DURATIONS = [{ label: '30 days', value: '30' }, { label: '90 days', value: '90' }, { label: '180 days', value: '180' }, { label: '365 days', value: '365' }];

export default function PricingScreen() {
  const router = useRouter();
  const toast = useUIStore(s => s.addToast);
  const libs = useLibraries();
  const [libraryId, setLibraryId] = useState('');
  useEffect(() => { if (!libraryId && libs.data?.[0]) setLibraryId(libs.data[0].id); }, [libs.data, libraryId]);
  const plans = usePlans(libraryId || undefined);
  const rules = usePricing(libraryId || undefined);
  const [plan, setPlan] = useState<Partial<Plan> | null>(null);
  const savePlan = useOwnerMutation((p: Partial<Plan>) => (p.id ? ownerService.updatePlan(p.id, p) : ownerService.createPlan(libraryId, p)));

  const submitPlan = () => {
    if (!plan) return;
    if ((plan.name ?? '').trim().length < 2) return toast({ type: 'error', message: 'Enter a plan name' });
    if (!(Number(plan.duration_days) > 0)) return toast({ type: 'error', message: 'Enter the duration in days' });
    if (!(Number(plan.base_fee) > 0)) return toast({ type: 'error', message: 'Enter a price above ₹0' });
    savePlan.mutate({ id: plan.id, name: plan.name!.trim(), duration_days: Number(plan.duration_days), base_fee: Number(plan.base_fee), is_active: plan.is_active !== false },
      { onSuccess: () => { setPlan(null); toast({ type: 'success', message: 'Plan saved' }); }, onError: e => toast({ type: 'error', message: errorMessage(e) }) });
  };

  const today = new Date().toISOString().slice(0, 10);
  return (
    <Page refreshing={plans.isRefetching || rules.isRefetching} onRefresh={() => { plans.refetch(); rules.refetch(); }}>
      <FieldLabel text="Library" />
      <LibraryPicker libraries={libs.data ?? []} value={libraryId} onChange={setLibraryId} />

      <SectionTitle title="Membership plans" action="+ Add plan" onAction={() => setPlan({ name: '', duration_days: 30, base_fee: undefined as any, is_active: true })} />
      <QueryState query={plans} skeleton={4}>
        {plans.data?.length ? (
          <ListCard>
            {plans.data.map((p, i, arr) => (
              <ListItem key={p.id} icon="calendar-outline" tone={p.is_active === false ? 'neutral' : 'info'} title={p.name}
                meta={`${p.duration_days} days${p.is_active === false ? ' · inactive' : ''}`} right={inr(p.base_fee)} rightSub="default price"
                onPress={() => setPlan(p)} last={i === arr.length - 1} />
            ))}
          </ListCard>
        ) : <Empty icon="calendar-outline" title="No plans yet" text="Add Monthly, Quarterly, Half-yearly and Yearly plans." />}
      </QueryState>

      <SectionTitle title="Seat-wise pricing" action="+ Add price" onAction={() => router.push(`/owner/pricing-form?library_id=${libraryId}` as any)} />
      <Note text="Specific rules win over general ones: seat › seat category › floor › whole library. When a booking is approved its price is saved, so later price changes never alter fees already agreed." />
      <View style={{ marginTop: 12 }}>
        <QueryState query={rules}>
          {rules.data?.length ? (
            <ListCard>
              {rules.data.map((r, i, arr) => {
                const target = r.seat_number ? `Seat ${r.seat_number}` : r.seat_category ? `${labelFor(r.seat_category)} seats` : r.floor_name ? r.floor_name : 'All seats';
                const future = r.effective_from && r.effective_from > today;
                return (
                  <ListItem key={r.id} icon={r.is_renewal ? 'refresh-outline' : 'pricetag-outline'} tone={r.status === 'inactive' ? 'neutral' : future ? 'warning' : 'success'}
                    title={`${target} · ${r.shift_name ?? 'Any shift'}`}
                    meta={`${r.plan_name ?? `${r.duration_days ?? ''} days`}${r.is_renewal ? ' · renewal' : ''}${r.promo_label ? ` · ${r.promo_label}` : ''}`}
                    meta2={`${future ? 'Starts' : 'From'} ${fmtDate(r.effective_from, true)}${r.effective_to ? ` to ${fmtDate(r.effective_to, true)}` : ''}${r.status === 'inactive' ? ' · inactive' : ''}`}
                    right={inr(r.price * (1 - (r.discount_pct ?? 0) / 100))} rightSub={r.discount_pct ? `${r.discount_pct}% off ${inr(r.price)}` : undefined}
                    onPress={() => router.push(`/owner/pricing-form?id=${r.id}&library_id=${r.library_id}` as any)} last={i === arr.length - 1} />
                );
              })}
            </ListCard>
          ) : <Empty icon="pricetags-outline" title="No pricing rules" text="Without rules, each plan's default price is used for every seat and shift." />}
        </QueryState>
      </View>

      <Sheet visible={!!plan} onClose={() => setPlan(null)} title={plan?.id ? 'Edit plan' : 'Add plan'} footer={<Button label="Save plan" onPress={submitPlan} loading={savePlan.isPending} />}>
        {plan && (
          <>
            <Input label="Plan name" required value={plan.name ?? ''} onChangeText={v => setPlan({ ...plan, name: v })} placeholder="e.g. Quarterly" />
            <FieldLabel text="Duration" required />
            <ChipScroll value={String(plan.duration_days ?? '')} onChange={v => setPlan({ ...plan, duration_days: Number(v) })} options={DURATIONS} />
            <View style={{ height: 10 }} />
            <Input label="Custom duration (days)" keyboardType="number-pad" value={plan.duration_days ? String(plan.duration_days) : ''} onChangeText={v => setPlan({ ...plan, duration_days: Number(v.replace(/\D/g, '')) })} />
            <Input label="Default price (₹)" required keyboardType="number-pad" value={plan.base_fee ? String(plan.base_fee) : ''} onChangeText={v => setPlan({ ...plan, base_fee: Number(v.replace(/[^\d.]/g, '')) })} placeholder="e.g. 2100" />
            <SwitchRow label="Active" hint="Inactive plans can't be booked" value={plan.is_active !== false} onChange={v => setPlan({ ...plan, is_active: v })} last />
          </>
        )}
      </Sheet>
    </Page>
  );
}
