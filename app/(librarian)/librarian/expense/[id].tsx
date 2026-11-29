import React from 'react';
import { View, Text, Image, StyleSheet, Linking, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Page, PageHeader, SectionCard, StatusPill, QueryState, ActionButton, inr, fmtDate, titleCase } from '../../../../src/components/common';
import { UI, CardShadow } from '../../../../src/constants/colors';
import { fileUrl } from '../../../../src/lib/api';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useDetail } from '../../../../src/hooks/useLibrarian';
import { InfoLine, label } from '../../../../src/components/librarian/kit';

/** Expense details with approval and payment tracking; editable only while pending. */
export default function ExpenseDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const q = useDetail('expense', id, svc.expense);
  const e = q.data;
  const bill = fileUrl(e?.bill_url);
  const isPdf = !!bill && /\.pdf($|\?)/i.test(bill);

  return (
    <Page header={<PageHeader title={e?.expense_no ?? 'Expense'} fallbackHref="/librarian/expenses" />} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <QueryState query={q}>
        {e && (
          <>
            <View style={styles.hero}>
              <Text style={styles.title}>{e.title}</Text>
              <Text style={styles.amount}>{inr(e.amount)}</Text>
              <View style={styles.pills}>
                <StatusPill status={e.status} label={label(e.status)} />
                <StatusPill status={e.payment_status === 'paid' ? 'paid' : 'unpaid'} label={e.payment_status === 'paid' ? 'Paid' : 'Not paid yet'} />
              </View>
            </View>
            <SectionCard title="Details">
              <InfoLine label="Category" value={titleCase(e.category)} />
              <InfoLine label="Expense date" value={fmtDate(e.expense_date, true)} />
              <InfoLine label="Library" value={e.library} />
              <InfoLine label="Submitted by" value={e.submitted_by} />
              <InfoLine label="Submitted on" value={fmtDate(e.submission_date, true)} last={!e.description && !e.remarks} />
              {!!e.description && <InfoLine label="Description" value={e.description} last={!e.remarks} />}
              {!!e.remarks && <InfoLine label="Remarks" value={e.remarks} last />}
            </SectionCard>
            <SectionCard title="Owner decision">
              <InfoLine label="Approval" value={<StatusPill status={e.status} label={label(e.status)} />} />
              <InfoLine label="Decided on" value={e.decided_at ? fmtDate(e.decided_at, true) : 'Waiting for the owner'} />
              <InfoLine label="Owner remarks" value={e.owner_remarks} />
              <InfoLine label="Payment" value={e.paid_at ? `Paid on ${fmtDate(e.paid_at, true)}` : 'Not paid yet'} last />
            </SectionCard>
            {bill && (
              <SectionCard title="Bill / receipt">
                {isPdf ? (
                  <ActionButton label="Open bill PDF" icon="document-outline" variant="secondary" onPress={() => Linking.openURL(bill)} />
                ) : (
                  <Pressable onPress={() => Linking.openURL(bill)}><Image source={{ uri: bill }} style={styles.bill} resizeMode="cover" /></Pressable>
                )}
              </SectionCard>
            )}
            {e.status === 'pending' && (
              <ActionButton label="Edit expense" icon="create-outline" style={{ marginTop: 22 }} onPress={() => router.push(`/librarian/expense-edit?id=${e.id}` as any)} />
            )}
          </>
        )}
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, padding: 20, ...CardShadow },
  title: { fontSize: 16, fontWeight: '700', color: UI.textBody, textAlign: 'center' },
  amount: { fontSize: 30, fontWeight: '800', color: UI.text, marginTop: 6 },
  pills: { flexDirection: 'row', gap: 8, marginTop: 12 },
  bill: { width: '100%', height: 220, borderRadius: 14, backgroundColor: '#EEF2F7' },
});
