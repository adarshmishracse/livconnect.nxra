import React from 'react';
import { View } from 'react-native';
import { NotificationsList, PageHeader } from '../../../src/components/common';

export default function FounderNotifications() {
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Notifications" fallbackHref="/founder/dashboard" />
      <NotificationsList />
    </View>
  );
}
