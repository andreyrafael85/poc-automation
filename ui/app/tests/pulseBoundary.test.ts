import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Pulse Assessment is the analysis and discovery engine of PoC Automation (docs/PULSE.md). These checks keep it that
 * way: no duplicated effort, one verdict per fact.
 *
 * A failure here means a change is building analysis or discovery in the PoC. Do not widen the lists below: propose the
 * change in the Pulse repository instead (docs/PULSE.md, "How to propose a change to the analysis").
 */

const root = process.cwd();
const APP = join(root, 'ui/app');
const KIT = join(APP, 'pulse-assessment');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

describe('Pulse is the analysis and discovery engine', () => {
  it('is read only through the kit entry and its summary entry', () => {
    const offenders: string[] = [];
    for (const file of walk(APP)) {
      if (file.startsWith(KIT) || !/\.(ts|tsx)$/.test(file) || file.includes('/tests/')) continue;
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/from\s+['"]([^'"]*pulse-assessment[^'"]*)['"]/g)) {
        const target = match[1] ?? '';
        if (!/pulse-assessment(\/summary|\/index)?$/.test(target)) offenders.push(`${relative(root, file)} → ${target}`);
      }
    }
    expect(offenders, 'import Pulse from "pulse-assessment" or "pulse-assessment/summary" only (docs/PULSE.md)').toEqual([]);
  });

  it('gets no new analysis or discovery code in the PoC: those folders only shrink', () => {
    // The PoC's own judging and discovery code from before Pulse was embedded, being retired (docs/PULSE.md, "Overlaps
    // still being retired"). Removing a file is welcome: delete it from this list. Adding one is not: send it to Pulse.
    const FROZEN: Record<string, string[]> = {
      'features/assessment': [
        // 3.9.1: CoverageExtras.tsx is Andrey's 3.8.5 (OneAgent versions, coverage gaps, single points of failure), from before
        // the rule; it is on the list to move to Pulse.
        'ActionPlanTable.tsx', 'AdoptionList.tsx', 'ComparisonView.tsx', 'CoverageExtras.tsx', 'CoverageInventory.tsx', 'DepthMap.tsx', 'DomainList.tsx',
        'MaturityJourney.tsx', 'PersonaGuide.tsx', 'PracticeList.tsx', 'ValueCycle.tsx', 'actionPlan.ts', 'adoption.ts', 'assessment.css',
        'coverageIndex.ts', 'docLinks.ts', 'exportJson.ts', 'findings.ts', 'history.ts', 'lenses.ts', 'maturity.ts', 'personas.ts',
        'radar.ts', 'sre.ts', 'useActionPlan.ts', 'useAssessment.ts', 'useAssessmentHistory.ts', 'valueCycle.css', 'valueCycleModel.ts',
      ],
      'features/insights': ['audience.ts', 'deriveInsights.ts'],
      'features/discoveries': ['KeyDiscoveries.tsx', 'ranking.ts'],
      'features/opportunities': ['ActionPlan.tsx'],
    };
    for (const [folder, allowed] of Object.entries(FROZEN)) {
      const added = readdirSync(join(APP, folder)).filter((name) => !allowed.includes(name));
      expect(added, `${folder}: new analysis or discovery belongs to Pulse (docs/PULSE.md)`).toEqual([]);
    }
  });

  it('keeps the rule written where contributors read it', () => {
    const doc = readFileSync(join(root, 'docs/PULSE.md'), 'utf8');
    expect(doc).toContain('the one source for decisions');
    expect(doc).toContain('How to propose a change to the analysis');
    expect(readFileSync(join(root, 'AGENTS.md'), 'utf8')).toContain('docs/PULSE.md');
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toContain('docs/PULSE.md');
  });
});
