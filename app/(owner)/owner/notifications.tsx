import React from 'react';
import { View } from 'react-native';
import { NotificationsList, PageHeader } from '../../../src/components/common';

export default function OwnerNotifications() {
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Notifications" fallbackHref="/owner/dashboard" />
      <NotificationsList />
    </View>
  );
}
