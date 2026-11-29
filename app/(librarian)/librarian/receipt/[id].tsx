import React, { useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  Page, PageHeader, ReceiptView, QueryState, ActionButton, ConfirmSheet, Field, Note, inr, errorMessage, type ReceiptData,
} from '../../../../src/components/common';
import { UI } from '../../../../src/constants/colors';
import { useUIStore } from '../../../../src/store/uiStore';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useDetail, useLibMutation } from '../../../../src/hooks/useLibrarian';

/** L10 receipt details: view, download PDF, share / print (the PDF goes to the system share & print sheet), refund. */
export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useUIStore((s) => s.addToast);
  const q = useDetail('receipt', id, svc.receipt);
  const r = q.data;
  const [refund, setRefund] = useState(false);
  const [amount, setAmount] = useState('');
  const doRefund = useLibMutation((reason: string) => svc.refund(id!, { amount: Number(amount), reason }));

  const receipt: ReceiptData | null = r ? {
    id: r.id,
    receipt_number: r.receipt_number,
    library_name: r.library?.name,
    library_address: r.library?.address,
    student_name: r.student?.name,
    student_code: r.student?.student_id,
    membership: r.membership ? [r.membership.membership_no, r.membership.plan, r.membership.seat ? `Seat ${r.membership.seat}` : null, r.membership.shift].filter(Boolean).join(' · ') : r.fee?.description,
    amount: r.amount_received,
    payment_method: r.payment_method,
    payment_date: r.payment_date,
    recorded_by: r.librarian_name,
    remaining_balance: r.remaining_balance,
    reference: r.reference,
  } : null;
  const pdfPath = `/payments/${id}/receipt.pdf`;

  return (
    <Page header={<PageHeader title={r?.type === 'refund' ? 'Refund receipt' : 'Receipt'} subtitle={r?.receipt_number} fallbackHref="/librarian/payments" />}
      refreshing={q.isRefetching} onRefresh={q.refetch}>
      <QueryState query={q}>
        {receipt && (
          <>
            {r.type === 'refund' && <Note text="This is a refund — the amount was returned to the student." tone="warning" />}
            <ReceiptView receipt={receipt} pdfPath={pdfPath} />
            <Text style={styles.hint}>{Platform.OS === 'web' ? 'Open the downloaded PDF to print it.' : 'The PDF opens the share sheet — choose Print or send it to the student.'}</Text>
            {!!r.remarks && <Text style={styles.remarks}>Remarks: {r.remarks}</Text>}
            {r.type !== 'refund' && (
              <ActionButton label="Record a refund" icon="return-down-back-outline" variant="danger" style={{ marginTop: 18 }}
                onPress={() => { setAmount(String(r.amount_received)); setRefund(true); }} />
            )}
          </>
        )}
      </QueryState>

      <ConfirmSheet visible={refund} title="Record a refund" message={`Up to ${inr(r?.amount_received)} for ${r?.receipt_number ?? ''}. The student is notified.`}
        confirmLabel="Refund" destructive icon="return-down-back-outline" inputLabel="Reason" inputRequired loading={doRefund.isPending}
        onConfirm={(reason) => {
          if (!(Number(amount) > 0)) return toast({ type: 'warning', message: 'Enter the refund amount' });
          doRefund.mutate(reason, { onSuccess: (x: any) => { toast({ type: 'success', message: `Refund recorded · ${x.receipt_number}` }); setRefund(false); }, onError: (e) => toast({ type: 'error', message: errorMessage(e) }) });
        }}
        onClose={() => setRefund(false)}>
        <View style={{ alignSelf: 'stretch', marginTop: 12 }}>
          <Field label="Refund amount" required keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
        </View>
      </ConfirmSheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12, color: UI.textMuted, textAlign: 'center', marginTop: 10 },
  remarks: { fontSize: 13, color: UI.textMuted, marginTop: 12 },
});
