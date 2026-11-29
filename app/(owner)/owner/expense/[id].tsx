import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, Pressable, Linking } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../../../src/constants/colors';
import { ownerService } from '../../../../src/services/owner.service';
import { useExpense, useOwnerMutation } from '../../../../src/hooks/useOwner';
import { useUIStore } from '../../../../src/store/uiStore';
import { Button } from '../../../../src/components/ui/Button';
import { Input } from '../../../../src/components/ui/Input';
import { errorMessage, fmtDate, inr, confirmAction } from '../../../../src/components/owner/kit';
import { Page, ScreenHeader, Card, InfoRow, SectionTitle, Sheet, Loading, ErrorView, StatusPill, labelFor } from '../../../../src/components/owner/ui';
import { fileUrl } from '../../../../src/lib/api';

export default function ExpenseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useUIStore(s => s.addToast);
  const q = useExpense(id);
  const [sheet, setSheet] = useState<'reject' | 'approve' | 'remarks' | null>(null);
  const [remarks, setRemarks] = useState('');
  const act = useOwnerMutation(async (kind: 'approve' | 'reject' | 'paid' | 'remarks') => {
    if (kind === 'approve') return ownerService.approveExpense(id!, remarks.trim() || undefined);
    if (kind === 'reject') return ownerService.rejectExpense(id!, remarks.trim());
    if (kind === 'paid') return ownerService.markExpensePaid(id!);
    return ownerService.expenseRemarks(id!, remarks.trim());
  });
  const run = (kind: 'approve' | 'reject' | 'paid' | 'remarks', msg: string) =>
    act.mutate(kind, { onSuccess: () => { toast({ type: 'success', message: msg }); setSheet(null); setRemarks(''); q.refetch(); }, onError: e => toast({ type: 'error', message: errorMessage(e) }) });

  if (q.isLoading) return <><ScreenHeader title="Expense" /><Loading /></>;
  if (q.isError || !q.data) return <><ScreenHeader title="Expense" /><ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} /></>;
  const e = q.data;
  const bill = fileUrl(e.bill_url);
  const isPdf = !!bill && /\.pdf($|\?)/i.test(bill);

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={e.expense_no ?? 'Expense'} />
      <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
        <Card style={{ alignItems: 'center', paddingVertical: 22 }}>
          <Text style={s.amount}>{inr(e.amount)}</Text>
          <Text style={s.title}>{e.title || labelFor(e.category)}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <StatusPill status={e.status} />
            {e.status === 'approved' && <StatusPill status={e.payment_status ?? 'unpaid'} />}
          </View>
        </Card>

        <SectionTitle title="Details" />
        <Card style={{ paddingVertical: 4 }}>
          <InfoRow label="Category" value={labelFor(e.category)} />
          <InfoRow label="Library" value={e.library_name} />
          <InfoRow label="Expense date" value={fmtDate(e.expense_date, true)} />
          <InfoRow label="Submitted" value={fmtDate(e.created_at, true)} />
          <InfoRow label="Submitted by" value={e.submitted_by_name ?? e.submitted_by} />
          <InfoRow label="Approval date" value={e.decided_at ? fmtDate(e.decided_at, true) : '—'} />
          <InfoRow label="Paid on" value={e.paid_at ? fmtDate(e.paid_at, true) : '—'} last />
        </Card>
        {!!e.description && <><SectionTitle title="Description" /><Card><Text style={s.text}>{e.description}</Text></Card></>}
        {!!e.remarks && <><SectionTitle title="Librarian remarks" /><Card><Text style={s.text}>{e.remarks}</Text></Card></>}
        {!!e.owner_remarks && <><SectionTitle title="Your remarks" /><Card><Text style={s.text}>{e.owner_remarks}</Text></Card></>}

        <SectionTitle title="Bill / receipt" />
        {bill ? (
          isPdf ? (
            <Pressable onPress={() => Linking.openURL(bill)}><Card style={s.pdf}><Ionicons name="document-text-outline" size={26} color={Product.blue} /><Text style={s.pdfText}>Open bill (PDF)</Text></Card></Pressable>
          ) : <Pressable onPress={() => Linking.openURL(bill)}><Image source={{ uri: bill }} style={s.bill} resizeMode="cover" /></Pressable>
        ) : <Card><Text style={s.muted}>No bill uploaded.</Text></Card>}

        <View style={{ gap: 10, marginTop: 24 }}>
          {e.status === 'pending' && (
            <>
              <Button label="Approve expense" icon="checkmark-circle-outline" variant="success" onPress={() => setSheet('approve')} />
              <Button label="Reject" icon="close-circle-outline" variant="outline" onPress={() => setSheet('reject')} />
            </>
          )}
          {e.status === 'approved' && e.payment_status !== 'paid' && (
            <Button label="Mark as paid" icon="wallet-outline" loading={act.isPending}
              onPress={() => confirmAction('Mark as paid?', `${inr(e.amount)} will be recorded as paid.`, 'Mark paid', () => run('paid', 'Marked as paid'))} />
          )}
          <Button label="Add remarks" icon="chatbox-outline" variant="ghost" onPress={() => { setRemarks(e.owner_remarks ?? ''); setSheet('remarks'); }} />
        </View>
      </Page>

      <Sheet visible={!!sheet} onClose={() => setSheet(null)} title={sheet === 'reject' ? 'Reject expense' : sheet === 'approve' ? 'Approve expense' : 'Remarks'}
        footer={<Button label={sheet === 'reject' ? 'Reject' : sheet === 'approve' ? 'Approve' : 'Save remarks'} variant={sheet === 'reject' ? 'danger' : 'primary'} loading={act.isPending}
          onPress={() => {
            if (sheet === 'reject' && remarks.trim().length < 3) return toast({ type: 'error', message: 'Tell the librarian why it is rejected' });
            if (sheet === 'remarks' && !remarks.trim()) return toast({ type: 'error', message: 'Write a remark' });
            run(sheet!, sheet === 'reject' ? 'Expense rejected' : sheet === 'approve' ? 'Expense approved' : 'Remarks saved');
          }} />}>
        <Input label={sheet === 'reject' ? 'Reason (required)' : 'Remarks (optional)'} value={remarks} onChangeText={setRemarks} multiline numberOfLines={4}
          placeholder={sheet === 'reject' ? 'e.g. Bill amount does not match' : 'Visible to the librarian'} />
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  amount: { fontSize: 32, fontWeight: '800', color: UI.text },
  title: { fontSize: 15, color: UI.textMuted, fontWeight: '600', marginTop: 4 },
  text: { fontSize: 14, color: UI.textBody, lineHeight: 21 },
  muted: { fontSize: 13, color: UI.textMuted, textAlign: 'center' },
  bill: { width: '100%', height: 260, borderRadius: 18, backgroundColor: UI.tint },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pdfText: { fontSize: 15, fontWeight: '700', color: Product.blue },
});
