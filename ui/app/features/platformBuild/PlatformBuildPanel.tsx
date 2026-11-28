import React, { useEffect, useMemo, useState } from 'react';

import { Heading, Paragraph, Text } from '@dynatrace/strato-components/typography';

import { useStudio } from '../../config/StudioContext';
import { Grid, Panel, Stack } from '../../engine';
import { useTranslation } from '../../i18n/useTranslation';
import { listBuiltDocuments, summariseBuilt, type BuiltDocument } from './platformBuild';

/** F-11 on Platform adoption: what the customer built on the platform (documents visible to the signed-in user). */
export const PlatformBuildPanel = () => {
  const { t, formatNumber, formatDateTime } = useTranslation();
  const { pocPlan } = useStudio();
  const [docs, setDocs] = useState<BuiltDocument[] | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void listBuiltDocuments().then((value) => {
      if (alive) setDocs(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  const pocIds = useMemo(() => {
    const ids = new Set<string>();
    for (const ref of Object.values(pocPlan.specialtyDashboards ?? {})) if (ref) ids.add(ref.id);
    if (pocPlan.notebook) ids.add(pocPlan.notebook.id);
    if (pocPlan.launchpad) ids.add(pocPlan.launchpad.id);
    if (pocPlan.dashboard) ids.add(pocPlan.dashboard.id);
    return ids;
  }, [pocPlan]);
  const summary = docs === undefined || docs === null ? null : summariseBuilt(docs, pocIds, pocPlan.startDate);
  return (
    <Panel as="section" pad="roomy" data-testid="adopt-built">
      <Stack gap="group">
        <Heading level={4} as="h2">
          {t('built.title')}
        </Heading>
        <Paragraph className="pvs-prose">{t('built.body')}</Paragraph>
        {docs === undefined ? (
          <Text className="pvs-muted">{t('p.asm.gap.loading')}</Text>
        ) : summary === null ? (
          <Text className="pvs-muted">{t('built.unread')}</Text>
        ) : (
          <>
            <Grid min={180}>
              <div className="pvs-cons-figure">
                <span className="pvs-label">{t('built.dashboards')}</span>
                <strong data-testid="adopt-built-dashboards">{formatNumber(summary.byType.dashboard)}</strong>
              </div>
              <div className="pvs-cons-figure">
                <span className="pvs-label">{t('built.notebooks')}</span>
                <strong>{formatNumber(summary.byType.notebook)}</strong>
              </div>
              <div className="pvs-cons-figure">
                <span className="pvs-label">{t('built.launchpads')}</span>
                <strong>{formatNumber(summary.byType.launchpad)}</strong>
              </div>
              <div className="pvs-cons-figure">
                <span className="pvs-label">{t('built.owners')}</span>
                <strong>{formatNumber(summary.owners)}</strong>
                <span className="pvs-caption">{t('built.shared', { n: formatNumber(summary.shared), total: formatNumber(summary.total) })}</span>
              </div>
            </Grid>
            <Text>
              {summary.sinceStart === null
                ? t('built.active', { n: formatNumber(summary.active30d) })
                : t('built.sinceStart', { n: formatNumber(summary.sinceStart), active: formatNumber(summary.active30d) })}
              {summary.byPoc > 0 ? ` ${t('built.byPoc', { n: formatNumber(summary.byPoc) })}` : ''}
            </Text>
            {summary.recent.length > 0 && (
              <div className="pvs-asm-table-wrap">
                <table className="pvs-asm-table">
                  <caption className="pvs-caption">{t('built.recent', { n: formatNumber(summary.recent.length) })}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('built.col.name')}</th>
                      <th scope="col">{t('built.col.type')}</th>
                      <th scope="col">{t('built.col.modified')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.recent.map((doc) => (
                      <tr key={doc.id}>
                        <td>{doc.name}</td>
                        <td>{t(`built.type.${doc.type}`)}</td>
                        <td>{doc.modifiedMs === null ? '—' : formatDateTime(new Date(doc.modifiedMs).toISOString())}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <Text className="pvs-caption">{t('built.method')}</Text>
      </Stack>
    </Panel>
  );
};
