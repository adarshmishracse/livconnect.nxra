import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone, CardShadow } from '../../constants/colors';
import { BrandLogo } from '../brand/BrandLogo';
import { DownloadPdfButton } from './ExportButton';
import { fmtDateTime, inr, titleCase } from './format';

export interface ReceiptData {
  id?: string;
  receipt_number: string;
  library_name?: string | null;
  library_address?: string | null;
  student_name?: string | null;
  student_code?: string | null;
  membership?: string | null;
  membership_no?: string | null;
  amount: number;
  payment_method?: string | null;
  payment_date?: string | null;
  recorded_by?: string | null;
  remaining_balance?: number | null;
  reference?: string | null;
  [k: string]: any;
}

/** Printable-looking receipt card; pass `pdfPath` (e.g. `/payments/<id>/receipt.pdf`) for the download button. */
export function ReceiptView({ receipt, pdfPath }: { receipt: ReceiptData; pdfPath?: string }) {
  const rows: [string, string | null | undefined][] = [
    ['Student', receipt.student_name ? `${receipt.student_name}${receipt.student_code ? ` · ${receipt.student_code}` : ''}` : null],
    ['Membership', receipt.membership ?? receipt.membership_no],
    ['Payment method', titleCase(receipt.payment_method)],
    ['Reference', receipt.reference],
    ['Date & time', fmtDateTime(receipt.payment_date)],
    ['Recorded by', receipt.recorded_by],
  ];
  const remaining = Number(receipt.remaining_balance ?? 0);
  return (
    <View>
      <View style={styles.card}>
        <View style={styles.head}>
          <BrandLogo size="sm" showTagline={false} horizontal />
          <View style={styles.paid}><Ionicons name="checkmark-circle" size={14} color={Tone.success.fg} /><Text style={styles.paidText}>Paid</Text></View>
        </View>
        {!!receipt.library_name && <Text style={styles.lib}>{receipt.library_name}</Text>}
        {!!receipt.library_address && <Text style={styles.addr}>{receipt.library_address}</Text>}

        <View style={styles.amountBox}>
          <Text style={styles.amountLabel}>Amount received</Text>
          <Text style={styles.amount}>{inr(receipt.amount)}</Text>
          <Text style={styles.rcp}>Receipt {receipt.receipt_number}</Text>
        </View>

        {rows.filter(([, v]) => !!v && v !== '—').map(([k, v]) => (
          <View key={k} style={styles.line}>
            <Text style={styles.k}>{k}</Text>
            <Text style={styles.v} numberOfLines={2}>{v}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.line}>
          <Text style={[styles.k, { fontWeight: '800', color: UI.text }]}>Remaining balance</Text>
          <Text style={[styles.v, { fontWeight: '800', color: remaining > 0 ? Tone.warning.fg : Tone.success.fg }]}>{inr(remaining)}</Text>
        </View>
        <Text style={styles.footer}>Powered by NXRA · LivConnect</Text>
      </View>
      {!!pdfPath && <View style={{ marginTop: 14 }}><DownloadPdfButton path={pdfPath} filename={`receipt-${receipt.receipt_number}.pdf`} /></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 18, ...CardShadow },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  paid: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Tone.success.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  paidText: { fontSize: 12, fontWeight: '800', color: Tone.success.fg },
  lib: { fontSize: 15, fontWeight: '800', color: UI.text, marginTop: 14 },
  addr: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  amountBox: { alignItems: 'center', backgroundColor: UI.tint, borderRadius: 16, paddingVertical: 18, marginVertical: 16 },
  amountLabel: { fontSize: 12, color: UI.textMuted, fontWeight: '600' },
  amount: { fontSize: 32, fontWeight: '800', color: Product.blue, marginTop: 2 },
  rcp: { fontSize: 12, color: UI.textBody, marginTop: 4, fontWeight: '600' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, gap: 12 },
  k: { fontSize: 13, color: UI.textMuted },
  v: { flex: 1, textAlign: 'right', fontSize: 13, fontWeight: '600', color: UI.text },
  divider: { height: 1, backgroundColor: '#EEF2F7', marginVertical: 6, borderStyle: 'dashed' },
  footer: { fontSize: 11, color: UI.textFaint, textAlign: 'center', marginTop: 14 },
});
