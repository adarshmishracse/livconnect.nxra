import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../../../src/lib/api';
import { ReceiptView, type ReceiptData } from '../../../../src/components/common';
import { StudentScreen, LoadingBlock, ErrorBlock } from '../../../../src/components/student/ui';

/** The receipt endpoint nests library/student/membership; ReceiptView takes flat fields. */
function toReceiptData(r: any): ReceiptData {
  const m = r.membership;
  return {
    ...r,
    receipt_number: r.receipt_number,
    library_name: r.library?.name ?? r.library_name ?? null,
    library_address: r.library?.address ?? r.library_address ?? null,
    student_name: r.student?.name ?? r.student_name ?? null,
    student_code: r.student?.student_id ?? r.student_code ?? null,
    membership: m && typeof m === 'object'
      ? [m.membership_no, m.plan, m.seat ? `Seat ${m.seat}` : null, m.shift].filter(Boolean).join(' · ')
      : m ?? null,
    membership_no: m?.membership_no ?? r.membership_no ?? null,
    amount: Number(r.amount_received ?? r.amount ?? 0),
    recorded_by: r.librarian_name ?? r.recorded_by ?? null,
  };
}

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({
    queryKey: ['student', 'receipt', id],
    queryFn: async () => toReceiptData(await api.get<any>(`/payments/${id}/receipt`)),
    enabled: !!id,
  });

  return (
    <StudentScreen title="Receipt">
      {q.isLoading ? <LoadingBlock /> : q.isError || !q.data ? <ErrorBlock message={(q.error as any)?.message} onRetry={q.refetch} /> : (
        <ReceiptView receipt={q.data} pdfPath={`/payments/${id}/receipt.pdf`} />
      )}
    </StudentScreen>
  );
}
