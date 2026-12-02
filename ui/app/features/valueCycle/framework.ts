import type { StringKey } from '../../i18n/strings';
import type { CycleLink } from '../assessment/valueCycleModel';

/**
 * Next release (the owner's request: "deixar claro para os SEs e parceiros como seria um framework que gera valor durante
 * a PoC / piloto de Dynatrace; sugerir o que fazer em cada etapa para avançar"): the Autonomous Value Cycle framework
 * (CVA_Framework_PT_detalhado.pdf) as data — per stage its objective, prerequisites, exit criterion and what the customer's
 * team takes over, and the steps "No Dynatrace" and "Professional Services" with the three tracks that run through every
 * stage (AI Observability, runtime security, MCP + dtctl).
 *
 * Each step says how it is proven: by a Pulse Assessment criterion (the latest reading, nothing re-run), by what the PoC
 * already knows (its plan, what the PoC Builder created), or declared by the SE or the partner (workshops, validations,
 * approvals no API can prove). Generated from one table so the steps and their words never drift apart.
 */

export type StepOwner = 'dt' | 'ps';
export type StepTrack = 'ai' | 'security' | 'mcp';
export type PocFact = 'plan' | 'dashboards' | 'slos' | 'monitors' | 'detectors' | 'pipeline';
/** The PoC Builder kit that carries a step out (its tab on the Builder). */
export type BuilderKit = 'documents' | 'dashboards' | 'openpipeline' | 'workflows' | 'anomaly' | 'synthetic' | 'slos';
export type Proof = { kind: 'pulse'; ids: readonly string[] } | { kind: 'poc'; fact: PocFact } | { kind: 'declared' };

export interface FrameworkStep {
  id: string;
  stage: CycleLink;
  owner: StepOwner;
  track: StepTrack | null;
  /** Part of the stage's exit criterion. */
  exit: boolean;
  /** Any proof that holds proves the step. */
  proofs: readonly Proof[];
  /** Official Dynatrace documentation for the step, when there is one. */
  doc: string | null;
  /** The page of this app that shows the step's evidence, when there is one. */
  route?: string;
  /** The PoC Builder kit that carries the step out, when there is one. */
  builder?: BuilderKit;
  text: StringKey;
}

export interface FrameworkStage {
  id: CycleLink;
  objective: StringKey;
  prerequisites: StringKey;
  exit: StringKey;
  alone: StringKey;
}

export const FRAMEWORK_STAGES: readonly FrameworkStage[] = [
  { id: 'foundation', objective: 'cva.foundation.objective', prerequisites: 'cva.foundation.prerequisites', exit: 'cva.foundation.exit', alone: 'cva.foundation.alone' },
  { id: 'context', objective: 'cva.context.objective', prerequisites: 'cva.context.prerequisites', exit: 'cva.context.exit', alone: 'cva.context.alone' },
  { id: 'cause', objective: 'cva.cause.objective', prerequisites: 'cva.cause.prerequisites', exit: 'cva.cause.exit', alone: 'cva.cause.alone' },
  { id: 'impact', objective: 'cva.impact.objective', prerequisites: 'cva.impact.prerequisites', exit: 'cva.impact.exit', alone: 'cva.impact.alone' },
  { id: 'action', objective: 'cva.action.objective', prerequisites: 'cva.action.prerequisites', exit: 'cva.action.exit', alone: 'cva.action.alone' },
  { id: 'prevention', objective: 'cva.prevention.objective', prerequisites: 'cva.prevention.prerequisites', exit: 'cva.prevention.exit', alone: 'cva.prevention.alone' },
];

export const FRAMEWORK_STEPS: readonly FrameworkStep[] = [
  { id: 'f.plan', stage: 'foundation', owner: 'ps', track: null, exit: true, proofs: [{ kind: 'poc', fact: 'plan' }], doc: null, text: 'cva.step.f.plan' },
  { id: 'f.sso', stage: 'foundation', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'declared' }], doc: "https://docs.dynatrace.com/docs/manage/identity-access-management/user-and-group-management/access-saml", text: 'cva.step.f.sso' },
  { id: 'f.tags', stage: 'foundation', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['a12'] }], doc: "https://docs.dynatrace.com/docs/manage/tags", text: 'cva.step.f.tags' },
  { id: 'f.data', stage: 'foundation', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['g18', 'l11'] }], doc: "https://docs.dynatrace.com/docs/platform/grail/organize-data", text: 'cva.step.f.data' },
  { id: 'f.update', stage: 'foundation', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['g2'] }], doc: "https://docs.dynatrace.com/docs/ingest-from/dynatrace-oneagent", text: 'cva.step.f.update' },
  { id: 'f.tokens', stage: 'foundation', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['g20'] }], doc: "https://docs.dynatrace.com/docs/manage/identity-access-management/access-tokens-and-oauth-clients/upgrade-to-platform-tokens", text: 'cva.step.f.tokens' },
  { id: 'f.ipallow', stage: 'foundation', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['g23'] }], doc: "https://docs.dynatrace.com/docs/manage/account-management/settings/ip-allowlist", text: 'cva.step.f.ipallow' },
  { id: 'f.guardrails', stage: 'foundation', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['g21', 'g22'] }], doc: "https://docs.dynatrace.com/docs/whats-new/preview-releases", text: 'cva.step.f.guardrails' },
  { id: 'f.personas', stage: 'foundation', owner: 'ps', track: null, exit: false, proofs: [{ kind: 'declared' }], doc: null, builder: 'documents', text: 'cva.step.f.personas' },
  { id: 'f.ai', stage: 'foundation', owner: 'ps', track: 'ai', exit: false, proofs: [{ kind: 'declared' }], doc: "https://docs.dynatrace.com/docs/observe/dynatrace-for-ai-observability", text: 'cva.step.f.ai' },
  { id: 'f.sec', stage: 'foundation', owner: 'ps', track: 'security', exit: false, proofs: [{ kind: 'declared' }], doc: null, text: 'cva.step.f.sec' },
  { id: 'f.mcp', stage: 'foundation', owner: 'dt', track: 'mcp', exit: false, proofs: [{ kind: 'declared' }], doc: "https://docs.dynatrace.com/docs/platform/dtctl", text: 'cva.step.f.mcp' },
  { id: 'c.fullstack', stage: 'context', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['i29'] }], doc: "https://docs.dynatrace.com/docs/ingest-from/fleet-management/oneagent-health-overview", route: '/infrastructure#depth-map', text: 'cva.step.c.fullstack' },
  { id: 'c.instrumented', stage: 'context', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['a18'] }], doc: "https://docs.dynatrace.com/docs/ingest-from/fleet-management/oneagent-health-overview", text: 'cva.step.c.instrumented' },
  { id: 'c.modules', stage: 'context', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['i30'] }], doc: "https://docs.dynatrace.com/docs/ingest-from/fleet-management/oneagent-health-overview", text: 'cva.step.c.modules' },
  { id: 'c.owners', stage: 'context', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['sd10'] }], doc: "https://docs.dynatrace.com/docs/deliver/ownership", text: 'cva.step.c.owners' },
  { id: 'c.logs', stage: 'context', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['l4', 'l18'] }, { kind: 'poc', fact: 'pipeline' }], doc: "https://docs.dynatrace.com/docs/platform/openpipeline", builder: 'openpipeline', text: 'cva.step.c.logs' },
  { id: 'c.dashboards', stage: 'context', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'poc', fact: 'dashboards' }], doc: "https://docs.dynatrace.com/docs/analyze-explore-automate/dashboards-and-notebooks/dashboards-new", builder: 'dashboards', text: 'cva.step.c.dashboards' },
  { id: 'c.workshop', stage: 'context', owner: 'ps', track: null, exit: true, proofs: [{ kind: 'declared' }], doc: "https://docs.dynatrace.com/docs/deliver/ownership", text: 'cva.step.c.workshop' },
  { id: 'c.ai', stage: 'context', owner: 'ps', track: 'ai', exit: false, proofs: [{ kind: 'pulse', ids: ['ai2', 'ai1'] }], doc: "https://docs.dynatrace.com/docs/observe/dynatrace-for-ai-observability/get-started", text: 'cva.step.c.ai' },
  { id: 'c.sec', stage: 'context', owner: 'ps', track: 'security', exit: false, proofs: [{ kind: 'pulse', ids: ['s13'] }], doc: "https://docs.dynatrace.com/docs/license/capabilities/application-security/runtime-vulnerability-analytics", text: 'cva.step.c.sec' },
  { id: 'c.mcp', stage: 'context', owner: 'dt', track: 'mcp', exit: false, proofs: [{ kind: 'pulse', ids: ['g9', 'i26'] }], doc: "https://docs.dynatrace.com/docs/dynatrace-intelligence/dynatrace-mcp", text: 'cva.step.c.mcp' },
  { id: 'k.rca', stage: 'cause', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['a14', 'i23'] }], doc: "https://docs.dynatrace.com/docs/dynatrace-intelligence/root-cause-analysis", text: 'cva.step.k.rca' },
  { id: 'k.tuning', stage: 'cause', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['g11', 'g12'] }, { kind: 'poc', fact: 'detectors' }], doc: "https://docs.dynatrace.com/docs/dynatrace-intelligence/anomaly-detection", builder: 'anomaly', text: 'cva.step.k.tuning' },
  { id: 'k.notify', stage: 'cause', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['g6'] }], doc: "https://docs.dynatrace.com/docs/analyze-explore-automate/workflows", builder: 'workflows', text: 'cva.step.k.notify' },
  { id: 'k.validate', stage: 'cause', owner: 'ps', track: null, exit: true, proofs: [{ kind: 'declared' }], doc: "https://docs.dynatrace.com/docs/dynatrace-intelligence/root-cause-analysis", text: 'cva.step.k.validate' },
  { id: 'k.noise', stage: 'cause', owner: 'ps', track: null, exit: false, proofs: [{ kind: 'declared' }], doc: null, text: 'cva.step.k.noise' },
  { id: 'k.ai', stage: 'cause', owner: 'ps', track: 'ai', exit: false, proofs: [{ kind: 'pulse', ids: ['ai15'] }], doc: "https://docs.dynatrace.com/docs/observe/dynatrace-for-ai-observability", text: 'cva.step.k.ai' },
  { id: 'k.sec', stage: 'cause', owner: 'ps', track: 'security', exit: false, proofs: [{ kind: 'pulse', ids: ['s16'] }], doc: null, text: 'cva.step.k.sec' },
  { id: 'k.mcp', stage: 'cause', owner: 'dt', track: 'mcp', exit: false, proofs: [{ kind: 'declared' }], doc: "https://docs.dynatrace.com/docs/platform/dtctl", text: 'cva.step.k.mcp' },
  { id: 'i.rum', stage: 'impact', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['d1', 'd2'] }], doc: "https://docs.dynatrace.com/docs/observe/digital-experience", text: 'cva.step.i.rum' },
  { id: 'i.synthetic', stage: 'impact', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['d7', 'd8'] }, { kind: 'poc', fact: 'monitors' }], doc: "https://docs.dynatrace.com/docs/observe/digital-experience/synthetic", builder: 'synthetic', text: 'cva.step.i.synthetic' },
  { id: 'i.biz', stage: 'impact', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['b1', 'b3'] }], doc: "https://docs.dynatrace.com/docs/observe/business-observability", text: 'cva.step.i.biz' },
  { id: 'i.value', stage: 'impact', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['b5'] }], doc: "https://docs.dynatrace.com/docs/observe/business-observability", text: 'cva.step.i.value' },
  { id: 'i.journeys', stage: 'impact', owner: 'ps', track: null, exit: true, proofs: [{ kind: 'declared' }], doc: null, text: 'cva.step.i.journeys' },
  { id: 'i.privacy', stage: 'impact', owner: 'ps', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['g16', 'g17'] }], doc: "https://docs.dynatrace.com/docs/observe/digital-experience/rum/data-privacy", text: 'cva.step.i.privacy' },
  { id: 'i.ai', stage: 'impact', owner: 'ps', track: 'ai', exit: false, proofs: [{ kind: 'pulse', ids: ['ai8'] }], doc: "https://docs.dynatrace.com/docs/observe/dynatrace-for-ai-observability", text: 'cva.step.i.ai' },
  { id: 'i.sec', stage: 'impact', owner: 'ps', track: 'security', exit: false, proofs: [{ kind: 'declared' }], doc: null, text: 'cva.step.i.sec' },
  { id: 'i.mcp', stage: 'impact', owner: 'dt', track: 'mcp', exit: false, proofs: [{ kind: 'declared' }], doc: "https://docs.dynatrace.com/docs/dynatrace-intelligence/dynatrace-mcp", text: 'cva.step.i.mcp' },
  { id: 'a.workflows', stage: 'action', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['a15', 'i24'] }], doc: "https://docs.dynatrace.com/docs/analyze-explore-automate/workflows", text: 'cva.step.a.workflows' },
  { id: 'a.success', stage: 'action', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['g5'] }], doc: "https://docs.dynatrace.com/docs/analyze-explore-automate/workflows/running", text: 'cva.step.a.success' },
  { id: 'a.approval', stage: 'action', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['g8'] }], doc: "https://docs.dynatrace.com/docs/analyze-explore-automate/workflows", text: 'cva.step.a.approval' },
  { id: 'a.agents', stage: 'action', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['ai14', 'ai12'] }], doc: "https://docs.dynatrace.com/docs/dynatrace-intelligence", text: 'cva.step.a.agents' },
  { id: 'a.catalog', stage: 'action', owner: 'ps', track: null, exit: true, proofs: [{ kind: 'declared' }], doc: null, text: 'cva.step.a.catalog' },
  { id: 'a.stop', stage: 'action', owner: 'ps', track: null, exit: false, proofs: [{ kind: 'declared' }], doc: null, text: 'cva.step.a.stop' },
  { id: 'a.ai', stage: 'action', owner: 'ps', track: 'ai', exit: false, proofs: [{ kind: 'pulse', ids: ['ai7'] }], doc: "https://docs.dynatrace.com/docs/observe/dynatrace-for-ai-observability", text: 'cva.step.a.ai' },
  { id: 'a.sec', stage: 'action', owner: 'ps', track: 'security', exit: false, proofs: [{ kind: 'pulse', ids: ['t13'] }], doc: null, text: 'cva.step.a.sec' },
  { id: 'a.mcp', stage: 'action', owner: 'dt', track: 'mcp', exit: false, proofs: [{ kind: 'pulse', ids: ['g9', 'i26'] }], doc: "https://docs.dynatrace.com/docs/dynatrace-intelligence/dynatrace-mcp", text: 'cva.step.a.mcp' },
  { id: 'p.slos', stage: 'prevention', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['g10'] }, { kind: 'poc', fact: 'slos' }], doc: "https://docs.dynatrace.com/docs/analyze-explore-automate/service-level-objectives", builder: 'slos', text: 'cva.step.p.slos' },
  { id: 'p.srg', stage: 'prevention', owner: 'dt', track: null, exit: true, proofs: [{ kind: 'pulse', ids: ['sd13'] }], doc: "https://docs.dynatrace.com/docs/deliver/site-reliability-guardian", text: 'cva.step.p.srg' },
  { id: 'p.cicd', stage: 'prevention', owner: 'dt', track: null, exit: false, proofs: [{ kind: 'pulse', ids: ['sd2', 'sd14'] }], doc: "https://docs.dynatrace.com/docs/deliver", text: 'cva.step.p.cicd' },
  { id: 'p.review', stage: 'prevention', owner: 'ps', track: null, exit: true, proofs: [{ kind: 'declared' }], doc: null, builder: 'workflows', text: 'cva.step.p.review' },
  { id: 'p.qbr', stage: 'prevention', owner: 'ps', track: null, exit: false, proofs: [{ kind: 'declared' }], doc: null, text: 'cva.step.p.qbr' },
  { id: 'p.ai', stage: 'prevention', owner: 'ps', track: 'ai', exit: false, proofs: [{ kind: 'declared' }], doc: "https://docs.dynatrace.com/docs/observe/dynatrace-for-ai-observability", text: 'cva.step.p.ai' },
  { id: 'p.sec', stage: 'prevention', owner: 'ps', track: 'security', exit: false, proofs: [{ kind: 'declared' }], doc: null, text: 'cva.step.p.sec' },
  { id: 'p.mcp', stage: 'prevention', owner: 'dt', track: 'mcp', exit: false, proofs: [{ kind: 'declared' }], doc: "https://docs.dynatrace.com/docs/platform/dtctl", text: 'cva.step.p.mcp' },
];
