import React from 'react';
import { HelpAssistantPanel, Page, PageHeader } from '../../../src/components/common';

/** "Ask LivConnect" — answers come from the local help knowledge base (no cloud service). */
export default function LibrarianHelp() {
  return (
    <Page header={<PageHeader title="Ask LivConnect" subtitle="Step-by-step help" fallbackHref="/librarian/dashboard" />}>
      <HelpAssistantPanel />
    </Page>
  );
}
