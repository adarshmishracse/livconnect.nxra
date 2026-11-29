import React from 'react';
import { View } from 'react-native';
import { HelpAssistantPanel, PageHeader } from '../../../src/components/common';
import { Page } from '../../../src/components/owner/ui';

export default function OwnerHelp() {
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Ask LivConnect" fallbackHref="/owner/dashboard" />
      <Page>
        <HelpAssistantPanel />
      </Page>
    </View>
  );
}
