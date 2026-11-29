import React from 'react';
import { useRouter } from 'expo-router';
import { Page, ListCard, ListItem, SectionTitle } from '../../../../src/components/owner/ui';
import { REPORTS } from '../../../../src/components/owner/reports';

const GROUPS = [...new Set(REPORTS.map(r => r.group))];

export default function ReportsScreen() {
  const router = useRouter();
  return (
    <Page>
      {GROUPS.map(g => (
        <React.Fragment key={g}>
          <SectionTitle title={g} />
          <ListCard>
            {REPORTS.filter(r => r.group === g).map((r, i, arr) => (
              <ListItem key={r.type} icon={r.icon} tone={r.tone} title={r.title} meta={r.text}
                onPress={() => router.push(`/owner/report/${r.type}` as any)} last={i === arr.length - 1} />
            ))}
          </ListCard>
        </React.Fragment>
      ))}
    </Page>
  );
}
