import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Page, PageHeader, SectionCard, Field, FilterChips, ActionButton, FileUploadButton, Note, todayISO, errorMessage,
} from '../../../src/components/common';
import { UI } from '../../../src/constants/colors';
import { useUIStore } from '../../../src/store/uiStore';
import { librarianService as svc } from '../../../src/services/librarian.service';
import { useDetail, useLibMutation, useLibrarianLibrary } from '../../../src/hooks/useLibrarian';

const EXPENSE_CATEGORIES = [
  { label: 'Electricity', value: 'electricity' }, { label: 'Internet', value: 'internet' }, { label: 'Rent', value: 'rent' },
  { label: 'Staff salary', value: 'staff_salary' }, { label: 'Cleaning', value: 'cleaning' }, { label: 'Furniture', value: 'furniture' },
  { label: 'Maintenance', value: 'maintenance' }, { label: 'Repairs', value: 'repair' }, { label: 'Other', value: 'other' },
];

/** L12 submit expense (or edit while pending via ?id=). */
export default function ExpenseEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const existing = useDetail('expense', id, svc.expense);
  const [f, setF] = useState({ title: '', category: 'electricity', amount: '', expense_date: todayISO(), description: '', bill_url: '', remarks: '' });
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    const e = existing.data;
    if (e) setF({
      title: e.title ?? '', category: e.category ?? 'other', amount: String(e.amount ?? ''), expense_date: String(e.expense_date ?? '').slice(0, 10),
      description: e.description ?? '', bill_url: e.bill_url ?? '', remarks: e.remarks ?? '',
    });
  }, [existing.data]);

  const errors = {
    title: f.title.trim().length < 2 ? 'Enter a title' : null,
    amount: !(Number(f.amount) > 0) ? 'Enter the amount' : null,
    date: !/^\d{4}-\d{2}-\d{2}$/.test(f.expense_date) || f.expense_date > todayISO() ? 'Use YYYY-MM-DD, not in the future' : null,
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);
  const save = useLibMutation(() => {
    const body = {
      library_id: libraryId, title: f.title.trim(), category: f.category, amount: Number(f.amount), expense_date: f.expense_date,
      description: f.description.trim() || undefined, bill_url: f.bill_url || undefined, remarks: f.remarks.trim() || undefined,
    };
    return id ? svc.updateExpense(id, body) : svc.createExpense(body);
  });
  const locked = !!existing.data && existing.data.status !== 'pending';

  return (
    <Page header={<PageHeader title={id ? 'Edit expense' : 'Submit expense'} fallbackHref="/librarian/expenses" />}>
      {locked && <Note text="This expense was already reviewed by the owner and can no longer be edited." tone="warning" />}
      <SectionCard title="Expense" style={{ marginTop: 0 }}>
        <Field label="Expense title" required icon="document-text-outline" placeholder="e.g. November electricity bill" value={f.title} onChangeText={(v) => set('title', v)} error={err('title')} />
        <Text style={styles.label}>Category</Text>
        <FilterChips options={EXPENSE_CATEGORIES} value={f.category} onChange={(v) => set('category', v)} />
        <View style={{ height: 14 }} />
        <Field label="Amount" required icon="cash-outline" keyboardType="decimal-pad" placeholder="₹" value={f.amount} onChangeText={(v) => set('amount', v)} error={err('amount')} />
        <Field label="Expense date" required icon="calendar-outline" placeholder="YYYY-MM-DD" value={f.expense_date} onChangeText={(v) => set('expense_date', v)} error={err('date')} maxLength={10} />
        <Field label="Description" multiline placeholder="What was it for?" value={f.description} onChangeText={(v) => set('description', v)} />
      </SectionCard>
      <SectionCard title="Bill or receipt">
        <FileUploadButton variant="tile" value={f.bill_url} label="Upload bill photo" onUploaded={(u) => set('bill_url', u)} onRemove={() => set('bill_url', '')} />
      </SectionCard>
      <SectionCard title="Remarks">
        <Field multiline placeholder="Anything the owner should know (optional)" value={f.remarks} onChangeText={(v) => set('remarks', v)} />
      </SectionCard>
      <ActionButton label={id ? 'Save changes' : 'Send to owner'} icon="paper-plane-outline" style={{ marginTop: 22 }} disabled={locked} loading={save.isPending}
        onPress={() => {
          setTouched(true);
          if (Object.values(errors).some(Boolean)) return;
          save.mutate(undefined, {
            onSuccess: () => { toast({ type: 'success', message: id ? 'Expense updated' : 'Expense sent to the owner for approval' }); router.back(); },
            onError: (e) => toast({ type: 'error', message: errorMessage(e) }),
          });
        }} />
    </Page>
  );
}

const styles = StyleSheet.create({ label: { fontSize: 13, fontWeight: '600', color: UI.textBody, marginBottom: 8 } });
