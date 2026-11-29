import React from 'react';
import { View } from 'react-native';
import { PageHeader, SupportCenter } from '../../../src/components/common';
import { Product } from '../../../src/constants/colors';

// Students contact their librarian or report a technical issue; the how-to assistant is for staff.
export default function StudentSupportScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: Product.bg }}>
      <PageHeader title="Help & support" fallbackHref="/student/more" />
      <SupportCenter contactType="contact_librarian" showAssistant={false} />
    </View>
  );
}
