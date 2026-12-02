import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — next release: Pulse Assessment inside the PoC (request: "implementar a cópia fiel do app Pulse
 * Assessment… Cada página do Pulse Assessment deve ser uma página nova"; "o Pulse Assessment deve ser o item 3 do menu e
 * se chamar Assessment"). A stage of its own, after the PoC objectives, with Pulse's four pages. The Tech Wrapup deck and
 * the SE Report keep reading the PoC's own Coverage: nothing they depend on changes. Merged in `strings.ts`.
 */

export const v390aStrings = {
  // Next release: the menu in the order a partner runs the PoC.
  'stage.intelligence': { en: 'Intelligence & automation', 'pt-BR': 'Inteligência e automação' },
  'stage.intelligence.blurb': {
    en: 'What Dynatrace found on its own, the root cause behind it, and what was answered automatically.',
    'pt-BR': 'O que a Dynatrace encontrou sozinha, a causa raiz por trás e o que foi respondido automaticamente.',
  },
  'stage.result': { en: 'Result', 'pt-BR': 'Resultado' },
  'stage.result.blurb': {
    en: 'The headline for the sponsors, the value the PoC demonstrated and the SE report.',
    'pt-BR': 'O resumo para os patrocinadores, o valor que a PoC demonstrou e o SE Report.',
  },
  'stage.evidence.group.platform': { en: 'Platform', 'pt-BR': 'Plataforma' },
  'stage.evidence.group.applications': { en: 'Applications', 'pt-BR': 'Aplicações' },
  'stage.assessment': { en: 'Assessment', 'pt-BR': 'Assessment' },
  'stage.assessment.blurb': {
    en: 'How far the environment uses each platform capability, the value the PoC already delivered and who uses the platform.',
    'pt-BR': 'Quanto o ambiente usa cada capacidade da plataforma, o valor que a PoC já entregou e quem usa a plataforma.',
  },
  // The Coverage page keeps the value cycle, what is mapped and the depth map; its index, findings and history are
  // Pulse's now, one click away. The page's engine still feeds the deck and the SE Report, unchanged.
  'nav.valueCycle': { en: 'Value cycle', 'pt-BR': 'Ciclo de valor' },
  'p.cycle.title': { en: 'Value cycle', 'pt-BR': 'Ciclo de valor' },
  'p.cycle.question': {
    en: 'Where is the PoC in the value cycle, and what to do next to move it forward?',
    'pt-BR': 'Onde a PoC está no ciclo de valor e o que fazer agora para avançar?',
  },
  'p.cycle.takeaway': {
    en: 'The guide follows the Autonomous Value Cycle framework: each stage has an exit criterion and a value event. A step shows as done only when a reading proves it (Pulse or this PoC); workshops, validations and approvals are confirmed with the customer.',
    'pt-BR': 'O roteiro segue o framework do Ciclo de Valor Autônomo: cada etapa tem um critério de saída e um evento de valor. Um passo só aparece como feito quando uma leitura comprova (Pulse ou esta PoC); oficinas, validações e aprovações são confirmadas com o cliente.',
  },

  'cycle.pulse.title': { en: 'Coverage by capability, gaps and history', 'pt-BR': 'Cobertura por capacidade, lacunas e histórico' },
  'cycle.pulse.caption': {
    en: 'They are read by Pulse Assessment, capability by capability, with the action for each gap.',
    'pt-BR': 'São lidos pelo Pulse Assessment, capacidade por capacidade, com a ação para cada lacuna.',
  },
  'cycle.pulse.overview': { en: 'Open the overview', 'pt-BR': 'Abrir a visão geral' },
  'cycle.pulse.score': { en: 'Open the capability summary', 'pt-BR': 'Abrir o resumo das capacidades' },
  'cycle.pulse.evolution': { en: 'Open the evolution', 'pt-BR': 'Abrir a evolução' },
  // OpenTelemetry as a data source (cov.telemetry, the probe Pulse Assessment runs).
  'catalog.purpose.cov.telemetry': {
    en: 'Where the telemetry comes from: hosts reported by OneAgent, hosts and Kubernetes nodes reported only through OpenTelemetry, and those both report — so an OpenTelemetry-fed estate is counted, not missed.',
    'pt-BR': 'De onde vem a telemetria: hosts reportados pelo OneAgent, hosts e nós Kubernetes reportados só via OpenTelemetry, e os que os dois reportam — para que um ambiente alimentado por OpenTelemetry seja contado, não perdido.',
  },
  'telemetry.tile.label': { en: 'Hosts via OpenTelemetry only', 'pt-BR': 'Hosts só via OpenTelemetry' },
  'telemetry.tile.caption': {
    en: '{strategy} · OneAgent {oneAgent} · both {shared}',
    'pt-BR': '{strategy} · OneAgent {oneAgent} · ambos {shared}',
  },
  'telemetry.strategy.oneagent': { en: 'Full OneAgent', 'pt-BR': 'OneAgent completo' },
  'telemetry.strategy.mixed': { en: 'Mixed', 'pt-BR': 'Misto' },
  'telemetry.strategy.otel': { en: 'Pure OpenTelemetry', 'pt-BR': 'OpenTelemetry puro' },
  // The menu in the Infrastructure & Operations model: a search box over the pages.
  'nav.search': { en: 'Search pages', 'pt-BR': 'Buscar páginas' },
  'nav.expandAll': { en: 'Expand all', 'pt-BR': 'Expandir tudo' },
  'nav.collapseAll': { en: 'Collapse all', 'pt-BR': 'Recolher tudo' },
  'nav.searchEmpty': { en: 'No page matches the search.', 'pt-BR': 'Nenhuma página corresponde à busca.' },
  // Request: "temos 2 páginas de overview" — Pulse's overview is the capability radar, so it is named for that.
  // The Overview's summary of the last Pulse reading (in place of the PoC Value Scorecard).
  'pulse.summary.title': { en: 'Platform assessment', 'pt-BR': 'Assessment da plataforma' },
  'pulse.summary.overall': {
    en: 'Overall score {score}% in the last Pulse reading, {when}',
    'pt-BR': 'Pontuação geral de {score}% na última leitura do Pulse, {when}',
  },
  'pulse.summary.chart': { en: 'Score by capability', 'pt-BR': 'Pontuação por capacidade' },
  'pulse.summary.parts': { en: 'Parts of the score', 'pt-BR': 'Partes da pontuação' },
  'pulse.summary.coverage': { en: 'Coverage', 'pt-BR': 'Cobertura' },
  'pulse.summary.utilization': { en: 'Utilization', 'pt-BR': 'Utilização' },
  'pulse.summary.adoption': { en: 'Adoption', 'pt-BR': 'Adoção' },
  'pulse.summary.before': { en: 'was {value}', 'pt-BR': 'antes {value}' },
  'pulse.summary.since': { en: '{change} on {when}', 'pt-BR': '{change} em {when}' },
  'pulse.summary.evolution': { en: 'Evolution — the last {count} readings', 'pt-BR': 'Evolução — as últimas {count} leituras' },
  'pulse.summary.overallName': { en: 'Overall score', 'pt-BR': 'Pontuação geral' },
  'pulse.summary.openEvolution': { en: 'Open the evolution', 'pt-BR': 'Abrir a evolução' },
  'pulse.summary.open': { en: 'Open the capabilities', 'pt-BR': 'Abrir as capacidades' },
  'pulse.summary.none': {
    en: 'No Pulse reading saved yet — open the capabilities to run the assessment.',
    'pt-BR': 'Ainda não há leitura do Pulse salva — abra as capacidades para rodar o assessment.',
  },
  // The network layer inside Infrastructure (infra.network).
  'catalog.purpose.infra.network': {
    en: 'The network layer: network devices and their interfaces, how many of them report metrics and status, and the network flow records the environment stores — so the network is part of the estate, not left out of it.',
    'pt-BR': 'A camada de rede: dispositivos de rede e suas interfaces, quantos reportam métricas e status, e os registros de fluxo de rede que o ambiente guarda — para que a rede faça parte do inventário, e não fique de fora.',
  },
  'network.title': { en: 'Network', 'pt-BR': 'Rede' },
  'network.devices': { en: 'Network devices', 'pt-BR': 'Dispositivos de rede' },
  'network.devicesDetail': { en: '{reporting} report metrics', 'pt-BR': '{reporting} enviam métricas' },
  'network.interfaces': { en: 'Network interfaces', 'pt-BR': 'Interfaces de rede' },
  'network.interfacesDetail': { en: '{reporting} report their status', 'pt-BR': '{reporting} reportam status' },
  'network.flows': { en: 'Network flow records', 'pt-BR': 'Registros de fluxo de rede' },
  'network.flowsDetail': { en: 'stored in the network flows bucket', 'pt-BR': 'guardados no bucket de fluxos de rede' },
  'network.none': {
    en: 'No network device is monitored on this environment and no network flow is stored.',
    'pt-BR': 'Nenhum dispositivo de rede é monitorado neste ambiente e nenhum fluxo de rede é guardado.',
  },
  // Key discoveries: the findings of every capability of the last Pulse reading.
  'pulse.findings.title': { en: 'Findings by capability', 'pt-BR': 'Achados por capacidade' },
  'pulse.findings.caption': {
    en: 'For each capability of the last Pulse reading, the first criterion it does not meet, in the order to work on it.',
    'pt-BR': 'Para cada capacidade da última leitura do Pulse, o primeiro critério não atendido, na ordem em que vale trabalhar.',
  },
  'pulse.findings.capability': { en: 'Capability', 'pt-BR': 'Capacidade' },
  'pulse.findings.score': { en: 'Score', 'pt-BR': 'Pontuação' },
  'pulse.findings.finding': { en: 'Main finding', 'pt-BR': 'Principal achado' },
  'pulse.findings.value': { en: 'Measured', 'pt-BR': 'Medido' },
  'pulse.findings.tier': { en: 'Tier', 'pt-BR': 'Nível' },
  'pulse.findings.more': { en: 'Other findings', 'pt-BR': 'Outros achados' },
  'pulse.findings.allMet': { en: 'Every assessed criterion is met', 'pt-BR': 'Todos os critérios avaliados estão atendidos' },
  'nav.pulseOverview': { en: 'Capabilities', 'pt-BR': 'Capacidades' },
  'nav.pulseScore': { en: 'Overall score', 'pt-BR': 'Pontuação geral' },
  'nav.pulseEvolution': { en: 'Evolution', 'pt-BR': 'Evolução' },
  'nav.pulseGuide': { en: 'Assessment guide', 'pt-BR': 'Guia do assessment' },
} satisfies Record<string, Entry>;
