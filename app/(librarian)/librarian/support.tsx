import React from 'react';
import { View } from 'react-native';
import { PageHeader, SupportCenter } from '../../../src/components/common';
import { Product } from '../../../src/constants/colors';

/** FAQs + local assistant, report a technical issue, contact owner, and support request history (L16 Help). */
export default function LibrarianSupport() {
  return (
    <View style={{ flex: 1, backgroundColor: Product.bg }}>
      <PageHeader title="Help & support" fallbackHref="/librarian/settings" />
      <SupportCenter contactType="contact_owner" />
    </View>
  );
}
