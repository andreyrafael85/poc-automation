import React, { useEffect, useState } from 'react';

import { Heading, Paragraph, Text } from '@dynatrace/strato-components/typography';

import { assumed } from '../../config/assumptions';
import { useQueryScope } from '../../config/StudioContext';
import { Grid, Panel, Stack } from '../../engine';
import { useCatalogQuery } from '../../hooks/useCatalogQuery';
import { useTranslation } from '../../i18n/useTranslation';
import { num, str, type GrailRecord } from '../../utils/records';
import { ProvenanceBadge } from '../../components/ProvenanceBadge';
import { operationsVerdict, readOperations, type OperationsReadout } from '../operations/operations';
// 3.9.1: the panels now sit on Infrastructure and Automation too, so they bring their own styles (pvs-cons-figure, pvs-ops-list).
import './assessment.css';

/**
 * 3.8.5 — the Coverage page's new readings (docs/v3.4/PROPOSTA-3.4.md §C8): F-03 the OneAgent versions, F-04 coverage
 * by host group and cloud, F-05 single-point-of-failure candidates (on "What is mapped"), and F-12 SLOs, alerting and
 * notifications (on "SRE and platform"). Every figure from a catalog read (0 B) or a platform service the app already
 * has a scope for; lists say they are lists, and the totals come from their aggregate companions (rule 7).
 */

export interface VersionRow {
  version: string;
  minor: number | null;
  hosts: number;
  behind: number | null;
}

/** OneAgent versions, newest first, with how many minor releases each is behind the newest seen. */
export function oneAgentVersions(records: readonly GrailRecord[]): VersionRow[] {
  const hostsByVersion = new Map<string, number>();
  for (const record of records) {
    const version = str(record, 'version') ?? '';
    if (version === '') continue;
    hostsByVersion.set(version, (hostsByVersion.get(version) ?? 0) + (num(record, 'hosts') ?? 0));
  }
  const rows = [...hostsByVersion.entries()].map(([version, hosts]) => {
    const match = /^1\.(\d+)\./.exec(version);
    return { version, minor: match === null ? null : Number(match[1]), hosts, behind: null as number | null };
  });
  const newest = Math.max(...rows.map((row) => row.minor ?? Number.NEGATIVE_INFINITY));
  return rows
    .map((row) => ({ ...row, behind: row.minor === null || !Number.isFinite(newest) ? null : newest - row.minor }))
    .sort((a, b) => (b.minor ?? -1) - (a.minor ?? -1));
}

export const CoverageGaps = () => {
  const { t, formatNumber } = useTranslation();
  const scope = useQueryScope();
  const versions = useCatalogQuery('cov.oneagent.versions', scope);
  const groups = useCatalogQuery('cov.gaps.groups', scope);
  const spof = useCatalogQuery('cov.spof', scope);
  const spofTotal = useCatalogQuery('cov.spof.total', scope);
  const line = assumed('assessment.oneagent.behindMinor');
  const rows = versions.outcome === 'ok' ? oneAgentVersions(versions.records) : [];
  const behindHosts = rows.filter((row) => row.behind !== null && row.behind >= line).reduce((sum, row) => sum + row.hosts, 0);
  const allHosts = rows.reduce((sum, row) => sum + row.hosts, 0);
  const candidates = num(spofTotal.records[0], 'candidates');

  return (
    <Stack gap="section">
      <Panel as="section" pad="roomy" data-testid="cov-oneagent">
        <Stack gap="group">
          <div className="pvs-console__head">
            <Heading level={4} as="h2">
              {t('covx.agent.title')}
            </Heading>
            <ProvenanceBadge provenance={versions.provenance} evidence={versions.evidence} />
          </div>
          <Paragraph className="pvs-prose">{t('covx.agent.body', { line: formatNumber(line) })}</Paragraph>
          {versions.outcome !== 'ok' ? (
            <Text className="pvs-muted">{versions.isLoading ? t('p.asm.gap.loading') : t('covx.unread')}</Text>
          ) : (
            <>
              <Text data-testid="cov-oneagent-summary">
                <strong>{t('covx.agent.summary', { behind: formatNumber(behindHosts), all: formatNumber(allHosts), versions: formatNumber(rows.length) })}</strong>
              </Text>
              <div className="pvs-asm-table-wrap">
                <table className="pvs-asm-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('covx.agent.col.version')}</th>
                      <th scope="col" data-num>
                        {t('covx.agent.col.hosts')}
                      </th>
                      <th scope="col" data-num>
                        {t('covx.agent.col.behind')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.version} data-behind={row.behind !== null && row.behind >= line ? 'true' : undefined}>
                        <td data-code>{row.version}</td>
                        <td data-num>{formatNumber(row.hosts)}</td>
                        <td data-num>{row.behind === null ? '—' : row.behind === 0 ? t('covx.agent.newest') : formatNumber(row.behind)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Stack>
      </Panel>

      <Panel as="section" pad="roomy" data-testid="cov-groups">
        <Stack gap="group">
          <div className="pvs-console__head">
            <Heading level={4} as="h2">
              {t('covx.groups.title')}
            </Heading>
            <ProvenanceBadge provenance={groups.provenance} evidence={groups.evidence} />
          </div>
          <Paragraph className="pvs-prose">{t('covx.groups.body')}</Paragraph>
          {groups.outcome !== 'ok' ? (
            <Text className="pvs-muted">{groups.isLoading ? t('p.asm.gap.loading') : t('covx.unread')}</Text>
          ) : (
            <div className="pvs-asm-table-wrap">
              <table className="pvs-asm-table">
                <thead>
                  <tr>
                    <th scope="col">{t('covx.groups.col.group')}</th>
                    <th scope="col">{t('covx.groups.col.cloud')}</th>
                    <th scope="col" data-num>
                      {t('covx.agent.col.hosts')}
                    </th>
                    <th scope="col" data-num>
                      {t('covx.groups.col.fullStack')}
                    </th>
                    <th scope="col" data-num>
                      {t('covx.groups.col.infra')}
                    </th>
                    <th scope="col" data-num>
                      {t('covx.groups.col.notReported')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {groups.records.map((record, index) => (
                    <tr key={index}>
                      <td>{str(record, 'hostGroup') ?? t('covx.groups.noGroup')}</td>
                      <td>{str(record, 'cloud') ?? t('covx.groups.noCloud')}</td>
                      <td data-num>{formatNumber(num(record, 'hosts') ?? 0)}</td>
                      <td data-num>{formatNumber(num(record, 'fullStack') ?? 0)}</td>
                      <td data-num>{formatNumber(num(record, 'infraOnly') ?? 0)}</td>
                      <td data-num>{formatNumber(num(record, 'modeNotReported') ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Stack>
      </Panel>

      <Panel as="section" pad="roomy" data-testid="cov-spof">
        <Stack gap="group">
          <div className="pvs-console__head">
            <Heading level={4} as="h2">
              {t('covx.spof.title')}
            </Heading>
            <ProvenanceBadge provenance={spof.provenance} evidence={spof.evidence} />
          </div>
          <Paragraph className="pvs-prose">{t('covx.spof.body')}</Paragraph>
          {spof.outcome === 'empty' ? (
            <Text>{t('covx.spof.none')}</Text>
          ) : spof.outcome !== 'ok' ? (
            <Text className="pvs-muted">{spof.isLoading ? t('p.asm.gap.loading') : t('covx.unread')}</Text>
          ) : (
            <>
              {candidates !== null && <Text>{t('covx.spof.total', { n: formatNumber(candidates) })}</Text>}
              <div className="pvs-asm-table-wrap">
                <table className="pvs-asm-table">
                  <caption className="pvs-caption">{t('covx.spof.list', { n: formatNumber(spof.records.length) })}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('covx.spof.col.service')}</th>
                      <th scope="col">{t('covx.spof.col.type')}</th>
                      <th scope="col" data-num>
                        {t('covx.spof.col.callers')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {spof.records.map((record, index) => (
                      <tr key={str(record, 'id') ?? index}>
                        <td>{str(record, 'name') ?? '—'}</td>
                        <td data-code>{str(record, 'serviceType') ?? '—'}</td>
                        <td data-num>{formatNumber(num(record, 'callers') ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Stack>
      </Panel>
    </Stack>
  );
};

/** F-12: SLOs, alerting profiles and notifications — where the problems go. */
export const OperationsPanel = () => {
  const { t, formatNumber } = useTranslation();
  const [readout, setReadout] = useState<OperationsReadout | null>(null);
  useEffect(() => {
    let alive = true;
    void readOperations().then((value) => {
      if (alive) setReadout(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  const verdict = readout === null ? null : operationsVerdict(readout);
  const count = (value: readonly unknown[] | null) => (value === null ? t('covx.ops.unread') : formatNumber(value.length));
  return (
    <Panel as="section" pad="roomy" data-testid="cov-operations">
      <Stack gap="group">
        <Heading level={4} as="h2">
          {t('covx.ops.title')}
        </Heading>
        <Paragraph className="pvs-prose">{t('covx.ops.body')}</Paragraph>
        {readout === null ? (
          <Text className="pvs-muted">{t('p.asm.gap.loading')}</Text>
        ) : (
          <>
            <Grid min={200}>
              <div className="pvs-cons-figure">
                <span className="pvs-label">{t('covx.ops.slos')}</span>
                <strong data-testid="cov-operations-slos">{count(readout.slos)}</strong>
              </div>
              <div className="pvs-cons-figure">
                <span className="pvs-label">{t('covx.ops.profiles')}</span>
                <strong>{count(readout.profiles)}</strong>
              </div>
              <div className="pvs-cons-figure">
                <span className="pvs-label">{t('covx.ops.notifications')}</span>
                <strong>{count(readout.notifications)}</strong>
              </div>
            </Grid>
            {verdict !== null && (
              <Text data-testid="cov-operations-verdict" data-verdict={verdict}>
                {t(`covx.ops.verdict.${verdict}`)}
              </Text>
            )}
            {readout.notifications !== null && readout.notifications.length > 0 && (
              <ul className="pvs-ops-list">
                {readout.notifications.map((item, index) => (
                  <li key={index}>
                    {item.name || item.type} · <span data-code>{item.type}</span> · {t(item.enabled ? 'covx.ops.on' : 'covx.ops.off')}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <Text className="pvs-caption">{t('covx.ops.method')}</Text>
      </Stack>
    </Panel>
  );
};
