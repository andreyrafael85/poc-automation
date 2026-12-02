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
  'catalog.purpose.app.query.daily': {
    en: "What this app (and its two earlier app ids) read on this tenant per day over the last 30 days, from the platform's query execution events: queries run and bytes read on demand.",
    'pt-BR': "O que este app (e seus dois ids anteriores) leu neste ambiente por dia nos últimos 30 dias, dos eventos de execução de consulta da plataforma: consultas executadas e bytes lidos sob demanda.",
  },
  'catalog.purpose.app.query.top': {
    en: "The queries of this app that read most on this tenant over the last 30 days (their text, runs and bytes), from the query execution events — a list, so the heaviest can be matched to the catalog and tuned.",
    'pt-BR': "As consultas deste app que mais leram neste ambiente nos últimos 30 dias (texto, execuções e bytes), dos eventos de execução de consulta — uma lista, para ligar as mais pesadas ao catálogo e ajustá-las.",
  },

  // ------------------------------------------------------------------ economy mode: a read that waits for a click
  'econ.deferred.title': { en: 'Waiting for your click (economy mode)', 'pt-BR': 'Aguardando o seu clique (modo econômico)' },
  'econ.deferred.gib': { en: '{gib} GiB of data per read (lab)', 'pt-BR': '{gib} GiB de dados por leitura (laboratório)' },
  'econ.deferred.short': { en: 'Economy mode: this read waits for a click.', 'pt-BR': 'Modo econômico: esta leitura aguarda um clique.' },
  'econ.deferred.read': { en: 'Read now', 'pt-BR': 'Ler agora' },

  // ------------------------------------------------------------------ the PoC read budget
  'econ.banner.warn': { en: 'The app has read {pct} % of the PoC budget', 'pt-BR': 'O app já leu {pct} % do orçamento da PoC' },
  'econ.banner.warnBody': { en: '{used} of {budget} GiB of data read', 'pt-BR': '{used} de {budget} GiB de dados lidos' },
  'econ.banner.spent': { en: 'The PoC budget is used ({pct} %)', 'pt-BR': 'O orçamento da PoC foi usado ({pct} %)' },
  'econ.banner.spentBody': { en: '{used} of {budget} GiB of data read · economy mode on', 'pt-BR': '{used} de {budget} GiB de dados lidos · modo econômico ligado' },
  'econ.budget.title': { en: 'Read budget of the app (optional)', 'pt-BR': 'Orçamento de leitura do app (opcional)' },
  'econ.budget.hint': { en: 'A ceiling in GiB for the data the app may read on this tenant during the PoC, counted from the start date with the platform\'s own record of the app\'s queries. At 80 % the app warns; at 100 % the heavier reads wait for a click. Data read is load, not the bill. Leave it empty for no budget.', 'pt-BR': 'Um teto em GiB para os dados que o app pode ler neste ambiente durante a PoC, contado a partir da data de início com o registro da própria plataforma das consultas do app. Em 80 % o app avisa; em 100 % as leituras mais pesadas aguardam um clique. Dados lidos são carga, não a fatura. Deixe vazio para não ter orçamento.' },
  'econ.budget.field': { en: 'Budget (GiB)', 'pt-BR': 'Orçamento (GiB)' },
  'econ.budget.placeholder': { en: 'e.g. 500', 'pt-BR': 'ex.: 500' },
  'econ.budget.save': { en: 'Save the budget', 'pt-BR': 'Salvar o orçamento' },
  'econ.budget.clear': { en: 'No budget', 'pt-BR': 'Sem orçamento' },
  'econ.budget.none': { en: 'No budget set', 'pt-BR': 'Sem orçamento definido' },
  'econ.budget.reading': { en: 'Budget {budget} GiB — reading the data used so far…', 'pt-BR': 'Orçamento {budget} GiB — lendo os dados já usados…' },
  'econ.budget.used': { en: '{used} of {budget} GiB of data read since the PoC began · warning at {warn} %', 'pt-BR': '{used} de {budget} GiB de dados lidos desde o início da PoC · aviso em {warn} %' },

  // ------------------------------------------------------------------ economy mode
  'econ.mode.title': { en: 'Economy mode', 'pt-BR': 'Modo econômico' },
  'econ.mode.hint': { en: 'For a large tenant: the heavier log, business-event and session reads listed here wait for a click ("Read now") instead of running on their own; metrics, entities and problems read as usual. GiB as measured on the lab for one read; a larger tenant reads more. A read released with "Read now" runs for the rest of the session.', 'pt-BR': 'Para um ambiente grande: as leituras mais pesadas de logs, eventos de negócio e sessões listadas aqui aguardam um clique ("Ler agora") em vez de rodar sozinhas; métricas, entidades e problemas são lidos como sempre. GiB medidos no laboratório para uma leitura; um ambiente maior lê mais. Uma leitura liberada com "Ler agora" roda pelo resto da sessão.' },
  'econ.mode.switch': { en: 'Economy mode on this PoC', 'pt-BR': 'Modo econômico nesta PoC' },
  'econ.mode.forced': { en: 'On: the PoC budget is used', 'pt-BR': 'Ligado: o orçamento da PoC foi usado' },
  'econ.mode.col.read': { en: 'Read that waits', 'pt-BR': 'Leitura que aguarda' },
  'econ.mode.col.gib': { en: 'GiB of data (lab)', 'pt-BR': 'GiB de dados (laboratório)' },

  // ------------------------------------------------------------------ the data the app read on the tenant
  'econ.real.title': { en: 'Data the app read on this tenant (30 days)', 'pt-BR': 'Dados que o app leu neste ambiente (30 dias)' },
  'econ.real.hint': { en: 'From the platform\'s own record of every query this app (and its earlier ids) ran here, read from dt.system.events at no query cost: the data read, by day, and the queries that read most. A query is named by its catalog id when its text is the same. Data read is load, not the bill.', 'pt-BR': 'Do registro da própria plataforma de cada consulta que este app (e seus ids anteriores) rodou aqui, lido de dt.system.events sem custo de consulta: os dados lidos, por dia, e as consultas que mais leram. Uma consulta leva o id do catálogo quando o texto é o mesmo. Dados lidos são carga, não a fatura.' },
  'econ.real.unread': { en: 'The platform\'s query record could not be read here.', 'pt-BR': 'O registro de consultas da plataforma não pôde ser lido aqui.' },
  'econ.real.total': { en: 'Data read', 'pt-BR': 'Dados lidos' },
  'econ.real.queries': { en: '{n} queries', 'pt-BR': '{n} consultas' },
  'econ.real.days': { en: 'Days with reads', 'pt-BR': 'Dias com leituras' },
  'econ.real.peak': { en: 'Busiest day: {gib} GiB', 'pt-BR': 'Dia de maior leitura: {gib} GiB' },
  'econ.real.byDay': { en: 'GiB of data read per day', 'pt-BR': 'GiB de dados lidos por dia' },
  'econ.real.topCaption': { en: 'The {n} queries that read most', 'pt-BR': 'As {n} consultas que mais leram' },
  'econ.real.col.query': { en: 'Catalog query', 'pt-BR': 'Consulta do catálogo' },
  'econ.real.col.table': { en: 'Data', 'pt-BR': 'Dados' },
  'econ.real.col.gib': { en: 'GiB read', 'pt-BR': 'GiB lidos' },
  'econ.real.col.runs': { en: 'Runs', 'pt-BR': 'Execuções' },
  'econ.real.other': { en: 'Another query (a dashboard tile or a template)', 'pt-BR': 'Outra consulta (um tile de dashboard ou um modelo)' },
} as const satisfies Record<string, Entry>;
