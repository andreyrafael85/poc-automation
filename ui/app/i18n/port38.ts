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
    es: "Registros de log por estado, con host y con namespace de Kubernetes, en los últimos 30 minutos, de la métrica predeterminada de OpenPipeline dt.log.status_per_entity_count — los mismos conteos que la lectura de los logs, sin costo de consulta.",
  },
  'catalog.purpose.log.quality.service': {
    en: "The log records that carry a service, by status, over the last 30 minutes — the one part of the log quality the metric cannot give. Read in full (no sample), so the count is exact; it waits for a click in economy mode.",
    'pt-BR': "Os registros de log que trazem um serviço, por status, nos últimos 30 minutos — a única parte da qualidade dos logs que a métrica não dá. Lidos por inteiro (sem amostra), então a contagem é exata; no modo econômico, espera um clique.",
    es: "Los registros de log que traen un servicio, por estado, en los últimos 30 minutos — la única parte de la calidad de los logs que la métrica no da. Se leen completos (sin muestra), así que el conteo es exacto; en modo económico, espera un clic.",
  },
  'catalog.purpose.rca.logs.metric': {
    en: "Error and warning log lines by Kubernetes namespace over the last 6 hours, from the OpenPipeline metric dt.log.status_per_entity_count — the same counts as the log read, at no query cost.",
    'pt-BR': "Linhas de log de erro e de aviso por namespace do Kubernetes nas últimas 6 horas, da métrica do OpenPipeline dt.log.status_per_entity_count — as mesmas contagens da leitura dos logs, sem custo de consulta.",
    es: "Líneas de log de error y de advertencia por namespace de Kubernetes en las últimas 6 horas, de la métrica de OpenPipeline dt.log.status_per_entity_count — los mismos conteos que la lectura de los logs, sin costo de consulta.",
  },
  'catalog.purpose.prob.digest': {
    en: "One row per problem record of the last 7 days (duplicates excluded): category, status, start, time open, root cause and affected entities — read once, so several problem panels need no read of their own.",
    'pt-BR': "Uma linha por registro de problema dos últimos 7 dias (sem duplicados): categoria, situação, início, tempo aberto, causa raiz e entidades afetadas — lida uma vez, para que vários painéis de problemas não precisem de leitura própria.",
    es: "Una fila por registro de problema de los últimos 7 días (sin duplicados): categoría, estado, inicio, tiempo abierto, causa raíz y entidades afectadas — leída una vez, para que varios paneles de problemas no necesiten lectura propia.",
  },
  'catalog.purpose.app.query.daily': {
    en: "What this app (and its two earlier app ids) read on this tenant per day over the last 30 days, from the platform's query execution events: queries run and bytes read on demand.",
    'pt-BR': "O que este app (e seus dois ids anteriores) leu neste ambiente por dia nos últimos 30 dias, dos eventos de execução de consulta da plataforma: consultas executadas e bytes lidos sob demanda.",
    es: "Lo que esta app (y sus dos ids anteriores) leyó en este entorno por día en los últimos 30 días, de los eventos de ejecución de consultas de la plataforma: consultas ejecutadas y bytes leídos bajo demanda.",
  },
  'catalog.purpose.app.query.top': {
    en: "The queries of this app that read most on this tenant over the last 30 days (their text, runs and bytes), from the query execution events — a list, so the heaviest can be matched to the catalog and tuned.",
    'pt-BR': "As consultas deste app que mais leram neste ambiente nos últimos 30 dias (texto, execuções e bytes), dos eventos de execução de consulta — uma lista, para ligar as mais pesadas ao catálogo e ajustá-las.",
    es: "Las consultas de esta app que más leyeron en este entorno en los últimos 30 días (texto, ejecuciones y bytes), de los eventos de ejecución de consultas — una lista, para vincular las más pesadas al catálogo y ajustarlas.",
  },

  // ------------------------------------------------------------------ economy mode: a read that waits for a click
  'econ.deferred.title': { en: 'Waiting for your click (economy mode)', 'pt-BR': 'Aguardando o seu clique (modo econômico)', es: "Esperando su clic (modo económico)" },
  'econ.deferred.gib': { en: '{gib} GiB of data per read (lab)', 'pt-BR': '{gib} GiB de dados por leitura (laboratório)', es: "{gib} GiB de datos por lectura (laboratorio)" },
  'econ.deferred.short': { en: 'Economy mode: this read waits for a click.', 'pt-BR': 'Modo econômico: esta leitura aguarda um clique.', es: "Modo económico: esta lectura espera un clic." },
  'econ.deferred.read': { en: 'Read now', 'pt-BR': 'Ler agora', es: "Leer ahora" },

  // ------------------------------------------------------------------ the PoC read budget
  'econ.banner.warn': { en: 'The app has read {pct} % of the PoC budget', 'pt-BR': 'O app já leu {pct} % do orçamento da PoC', es: "La app ya leyó el {pct} % del presupuesto de la PoC" },
  'econ.banner.warnBody': { en: '{used} of {budget} GiB of data read', 'pt-BR': '{used} de {budget} GiB de dados lidos', es: "{used} de {budget} GiB de datos leídos" },
  'econ.banner.spent': { en: 'The PoC budget is used ({pct} %)', 'pt-BR': 'O orçamento da PoC foi usado ({pct} %)', es: "Se usó el presupuesto de la PoC ({pct} %)" },
  'econ.banner.spentBody': { en: '{used} of {budget} GiB of data read · economy mode on', 'pt-BR': '{used} de {budget} GiB de dados lidos · modo econômico ligado', es: "{used} de {budget} GiB de datos leídos · modo económico activo" },
  'econ.budget.title': { en: 'Read budget of the app (optional)', 'pt-BR': 'Orçamento de leitura do app (opcional)', es: "Presupuesto de lectura de la app (opcional)" },
  'econ.budget.hint': { en: 'A ceiling in GiB for the data the app may read on this tenant during the PoC, counted from the start date with the platform\'s own record of the app\'s queries. At 80 % the app warns; at 100 % the heavier reads wait for a click. Data read is load, not the bill. Leave it empty for no budget.', 'pt-BR': 'Um teto em GiB para os dados que o app pode ler neste ambiente durante a PoC, contado a partir da data de início com o registro da própria plataforma das consultas do app. Em 80 % o app avisa; em 100 % as leituras mais pesadas aguardam um clique. Dados lidos são carga, não a fatura. Deixe vazio para não ter orçamento.', es: "Un tope en GiB para los datos que la app puede leer en este entorno durante la PoC, contado desde la fecha de inicio con el registro de la propia plataforma de las consultas de la app. Al 80 % la app avisa; al 100 % las lecturas más pesadas esperan un clic. Los datos leídos son carga, no la factura. Déjelo vacío para no tener presupuesto." },
  'econ.budget.field': { en: 'Budget (GiB)', 'pt-BR': 'Orçamento (GiB)', es: "Presupuesto (GiB)" },
  'econ.budget.placeholder': { en: 'e.g. 500', 'pt-BR': 'ex.: 500', es: "p. ej.: 500" },
  'econ.budget.save': { en: 'Save the budget', 'pt-BR': 'Salvar o orçamento', es: "Guardar el presupuesto" },
  'econ.budget.clear': { en: 'No budget', 'pt-BR': 'Sem orçamento', es: "Sin presupuesto" },
  'econ.budget.none': { en: 'No budget set', 'pt-BR': 'Sem orçamento definido', es: "Sin presupuesto definido" },
  'econ.budget.reading': { en: 'Budget {budget} GiB — reading the data used so far…', 'pt-BR': 'Orçamento {budget} GiB — lendo os dados já usados…', es: "Presupuesto {budget} GiB — leyendo los datos ya usados…" },
  'econ.budget.used': { en: '{used} of {budget} GiB of data read since the PoC began · warning at {warn} %', 'pt-BR': '{used} de {budget} GiB de dados lidos desde o início da PoC · aviso em {warn} %', es: "{used} de {budget} GiB de datos leídos desde el inicio de la PoC · aviso al {warn} %" },

  // ------------------------------------------------------------------ economy mode
  'econ.mode.title': { en: 'Economy mode', 'pt-BR': 'Modo econômico', es: "Modo económico" },
  'econ.mode.hint': { en: 'For a large tenant: the heavier log, business-event and session reads listed here wait for a click ("Read now") instead of running on their own; metrics, entities and problems read as usual. GiB as measured on the lab for one read; a larger tenant reads more. A read released with "Read now" runs for the rest of the session.', 'pt-BR': 'Para um ambiente grande: as leituras mais pesadas de logs, eventos de negócio e sessões listadas aqui aguardam um clique ("Ler agora") em vez de rodar sozinhas; métricas, entidades e problemas são lidos como sempre. GiB medidos no laboratório para uma leitura; um ambiente maior lê mais. Uma leitura liberada com "Ler agora" roda pelo resto da sessão.', es: "Para un entorno grande: las lecturas más pesadas de logs, eventos de negocio y sesiones listadas aquí esperan un clic (\"Leer ahora\") en lugar de ejecutarse solas; métricas, entidades y problemas se leen como siempre. GiB medidos en el laboratorio para una lectura; un entorno mayor lee más. Una lectura liberada con \"Leer ahora\" se ejecuta el resto de la sesión." },
  'econ.mode.switch': { en: 'Economy mode on this PoC', 'pt-BR': 'Modo econômico nesta PoC', es: "Modo económico en esta PoC" },
  'econ.mode.forced': { en: 'On: the PoC budget is used', 'pt-BR': 'Ligado: o orçamento da PoC foi usado', es: "Activo: se usó el presupuesto de la PoC" },
  'econ.mode.col.read': { en: 'Read that waits', 'pt-BR': 'Leitura que aguarda', es: "Lectura que espera" },
  'econ.mode.col.gib': { en: 'GiB of data (lab)', 'pt-BR': 'GiB de dados (laboratório)', es: "GiB de datos (laboratorio)" },

  // ------------------------------------------------------------------ the data the app read on the tenant
  'econ.real.title': { en: 'Data the app read on this tenant (30 days)', 'pt-BR': 'Dados que o app leu neste ambiente (30 dias)', es: "Datos que la app leyó en este entorno (30 días)" },
  'econ.real.hint': { en: 'From the platform\'s own record of every query this app (and its earlier ids) ran here, read from dt.system.events at no query cost: the data read, by day, and the queries that read most. A query is named by its catalog id when its text is the same. Data read is load, not the bill.', 'pt-BR': 'Do registro da própria plataforma de cada consulta que este app (e seus ids anteriores) rodou aqui, lido de dt.system.events sem custo de consulta: os dados lidos, por dia, e as consultas que mais leram. Uma consulta leva o id do catálogo quando o texto é o mesmo. Dados lidos são carga, não a fatura.', es: "Del registro de la propia plataforma de cada consulta que esta app (y sus ids anteriores) ejecutó aquí, leído de dt.system.events sin costo de consulta: los datos leídos, por día, y las consultas que más leyeron. Una consulta lleva el id del catálogo cuando el texto es el mismo. Los datos leídos son carga, no la factura." },
  'econ.real.unread': { en: 'The platform\'s query record could not be read here.', 'pt-BR': 'O registro de consultas da plataforma não pôde ser lido aqui.', es: "El registro de consultas de la plataforma no se pudo leer aquí." },
  'econ.real.total': { en: 'Data read', 'pt-BR': 'Dados lidos', es: "Datos leídos" },
  'econ.real.queries': { en: '{n} queries', 'pt-BR': '{n} consultas', es: "{n} consultas" },
  'econ.real.days': { en: 'Days with reads', 'pt-BR': 'Dias com leituras', es: "Días con lecturas" },
  'econ.real.peak': { en: 'Busiest day: {gib} GiB', 'pt-BR': 'Dia de maior leitura: {gib} GiB', es: "Día de mayor lectura: {gib} GiB" },
  'econ.real.byDay': { en: 'GiB of data read per day', 'pt-BR': 'GiB de dados lidos por dia', es: "GiB de datos leídos por día" },
  'econ.real.topCaption': { en: 'The {n} queries that read most', 'pt-BR': 'As {n} consultas que mais leram', es: "Las {n} consultas que más leyeron" },
  'econ.real.col.query': { en: 'Catalog query', 'pt-BR': 'Consulta do catálogo', es: "Consulta del catálogo" },
  'econ.real.col.table': { en: 'Data', 'pt-BR': 'Dados', es: "Datos" },
  'econ.real.col.gib': { en: 'GiB read', 'pt-BR': 'GiB lidos', es: "GiB leídos" },
  'econ.real.col.runs': { en: 'Runs', 'pt-BR': 'Execuções', es: "Ejecuciones" },
  'econ.real.other': { en: 'Another query (a dashboard tile or a template)', 'pt-BR': 'Outra consulta (um tile de dashboard ou um modelo)', es: "Otra consulta (un tile de dashboard o una plantilla)" },
  'help.whatsNew.i131': {
    en: '3.9.1 — The menu is the Autonomous Value Cycle: Preparation and Follow-up, then 00 Foundation to 05 Prevention, with each PoC Builder kit marked by its stage. Built on 3.8.8, with everything from 3.8.0 to 3.8.8 (the PoC Builder and Settings pages, the PoC road, the Cloud dashboard, the service user). Pulse Assessment is the analysis engine: Capabilities, Overall score and Evolution come from Pulse, with platform governance (platform tokens, IP allowlist, DQL query guardrails). Log counts come from the metric at once; the records with a service are read in full, never sampled. The data the app reads is shown in GiB and never priced. "Fill in" lands on the exact field. On a phone the menu closes once a page is chosen.',
    'pt-BR': '3.9.1 — O menu é o Ciclo de Valor Autônomo: Preparação e Acompanhar, depois de 00 Fundação a 05 Prevenção, com cada kit do PoC Builder marcado pela sua etapa. Construída sobre a 3.8.8, com tudo da 3.8.0 à 3.8.8 (as páginas do PoC Builder e das Configurações, a estrada da PoC, o dashboard de Cloud, o usuário de serviço). O Pulse Assessment é o motor de análise: Capacidades, Score geral e Evolução vêm do Pulse, com governança da plataforma (tokens de plataforma, IP allowlist, guardrails de consulta DQL). As contagens de logs vêm da métrica na hora; os registros com serviço são lidos por inteiro, nunca por amostra. Os dados que o app lê aparecem em GiB e nunca são precificados. "Preencher" leva ao campo exato. No celular, o menu fecha ao escolher uma página.',
    es: '3.9.1 — El menú es el Ciclo de Valor Autónomo: Preparación y Seguimiento, luego de 00 Fundación a 05 Prevención, con cada kit del PoC Builder marcado por su etapa. Construida sobre la 3.8.8, con todo lo de la 3.8.0 a la 3.8.8 (las páginas del PoC Builder y de Configuración, el camino de la PoC, el dashboard de Cloud, el usuario de servicio). Pulse Assessment es el motor de análisis: Capacidades, Puntaje general y Evolución vienen de Pulse, con gobernanza de la plataforma (tokens de plataforma, lista de IP permitidas, guardrails de consultas DQL). Los conteos de logs vienen de la métrica al instante; los registros con un servicio se leen completos, nunca por muestra. Los datos que la app lee se muestran en GiB y nunca se les pone precio. "Completar" lleva al campo exacto. En el teléfono, el menú se cierra al elegir una página.',
  },
} as const satisfies Record<string, Entry>;
