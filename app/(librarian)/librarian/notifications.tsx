import React from 'react';
import { View } from 'react-native';
import { NotificationsList, PageHeader } from '../../../src/components/common';
import { Product } from '../../../src/constants/colors';

export default function LibrarianNotifications() {
  return (
    <View style={{ flex: 1, backgroundColor: Product.bg }}>
      <PageHeader title="Notifications" fallbackHref="/librarian/dashboard" />
      <NotificationsList />
    </View>
  );
}
