import { type Entry } from './locales';

/**
 * Ported from release 3.8.5 into this branch: "metrics first" (the log counts from a metric, one shared read of the
 * problems), economy mode and the PoC read budget, and the data the app read on the tenant. Merged in `strings.ts`.
 */
export const port38Strings = {
  // ------------------------------------------------------------------ catalog purposes of the new reads
  'catalog.purpose.log.quality.metric': {
    en: "Log records by status, with a host and with a Kubernetes namespace, over the last 30 minutes, from the default OpenPipeline metric dt.log.status_per_entity_count — the same counts as reading the logs, at no query cost.",
    'pt-BR': "Registros de log por status, com host e com namespace do Kubernetes, nos últimos 30 minutos, da métrica padrão do OpenPipeline dt.log.status_per_entity_count — as mesmas contagens da leitura dos logs, sem custo de consulta.",
  },
  'catalog.purpose.log.quality.service': {
    en: "The share of log records that carry a service, by status, from a 1:10 sample of the last 30 minutes — the one part of the log quality the metric cannot give. A proportion, shown as an estimate.",
    'pt-BR': "A parcela dos registros de log que trazem um serviço, por status, de uma amostra 1:10 dos últimos 30 minutos — a única parte da qualidade dos logs que a métrica não dá. Uma proporção, mostrada como estimativa.",
  },
  'catalog.purpose.rca.logs.metric': {
    en: "Error and warning log lines by Kubernetes namespace over the last 6 hours, from the OpenPipeline metric dt.log.status_per_entity_count — the same counts as the log read, at no query cost.",
    'pt-BR': "Linhas de log de erro e de aviso por namespace do Kubernetes nas últimas 6 horas, da métrica do OpenPipeline dt.log.status_per_entity_count — as mesmas contagens da leitura dos logs, sem custo de consulta.",
  },
  'catalog.purpose.prob.digest': {
    en: "One row per problem record of the last 7 days (duplicates excluded): category, status, start, time open, root cause and affected entities — read once, so several problem panels need no read of their own.",
    'pt-BR': "Uma linha por registro de problema dos últimos 7 dias (sem duplicados): categoria, situação, início, tempo aberto, causa raiz e entidades afetadas — lida uma vez, para que vários painéis de problemas não precisem de leitura própria.",
  },
} as const satisfies Record<string, Entry>;
