import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.20 (the environment's profile: the owner's orders of 2026-12-16 after a platform notice that
 * the classic entity functions are deprecated — "precisamos garantir essa inteligência no App" and "ainda existirá clientes
 * com a licença classic, então o app precisa ter a inteligência de decidir e descobrir"). Merged in `strings.ts`; en,
 * pt-BR and es.
 */
export const v3920Strings = {
  // ---- Settings → overview, "This environment"
  'env.profile.title': { en: 'This environment', 'pt-BR': 'Este ambiente', es: 'Este entorno' },
  'env.profile.body': {
    en: 'What the app found here by itself, in reads of 0 B. It decides by what the environment answers, never by its licence.',
    'pt-BR': 'O que o app descobriu aqui sozinho, em leituras de 0 B. Ele decide pelo que o ambiente responde, nunca pela licença.',
    es: 'Lo que la app descubrió aquí por sí sola, en lecturas de 0 B. Decide por lo que el entorno responde, nunca por su licencia.',
  },
  'env.profile.checking': { en: 'Checking…', 'pt-BR': 'Verificando…', es: 'Verificando…' },
  'env.profile.model': { en: 'Entity model', 'pt-BR': 'Modelo de entidades', es: 'Modelo de entidades' },
  'env.profile.model.classic': { en: 'Classic', 'pt-BR': 'Clássico', es: 'Clásico' },
  'env.profile.model.smartscape': { en: 'Smartscape', 'pt-BR': 'Smartscape', es: 'Smartscape' },
  'env.profile.why.table-answers': {
    en: 'The classic entity tables answer here, so every reading keeps its classic form.',
    'pt-BR': 'As tabelas clássicas de entidades respondem aqui, então cada leitura segue na forma clássica.',
    es: 'Las tablas clásicas de entidades responden aquí, así que cada lectura sigue en su forma clásica.',
  },
  'env.profile.why.dimension-present': {
    en: 'The metrics here carry the classic entity dimension, so every reading keeps its classic form.',
    'pt-BR': 'As métricas daqui trazem a dimensão clássica de entidade, então cada leitura segue na forma clássica.',
    es: 'Las métricas de aquí traen la dimensión clásica de entidad, así que cada lectura sigue en su forma clásica.',
  },
  'env.profile.why.table-refused': {
    en: 'This environment has the Smartscape entity model alone (it refuses the classic tables): every entity is read through Smartscape.',
    'pt-BR': 'Este ambiente tem só o modelo de entidades Smartscape (recusa as tabelas clássicas): cada entidade é lida pelo Smartscape.',
    es: 'Este entorno tiene solo el modelo de entidades Smartscape (rechaza las tablas clásicas): cada entidad se lee a través de Smartscape.',
  },
  'env.profile.why.dimension-gone': {
    en: 'The metrics here carry the Smartscape entity and no longer the classic one: every entity is read through Smartscape.',
    'pt-BR': 'As métricas daqui trazem a entidade Smartscape e não mais a clássica: cada entidade é lida pelo Smartscape.',
    es: 'Las métricas de aquí traen la entidad Smartscape y ya no la clásica: cada entidad se lee a través de Smartscape.',
  },
  'env.profile.why.function-gone': {
    en: 'The classic tables answer, entityName() no longer does, and Smartscape answers: every entity is read through Smartscape.',
    'pt-BR': 'As tabelas clássicas respondem, o entityName() não responde mais, e o Smartscape responde: cada entidade é lida pelo Smartscape.',
    es: 'Las tablas clásicas responden, entityName() ya no responde, y Smartscape responde: cada entidad se lee a través de Smartscape.',
  },
  'env.profile.why.function-gone-kept': {
    en: 'entityName() did not answer here and neither did Smartscape, so every reading keeps its classic form.',
    'pt-BR': 'O entityName() não respondeu aqui, nem o Smartscape, então cada leitura segue na forma clássica.',
    es: 'entityName() no respondió aquí, ni Smartscape, así que cada lectura sigue en su forma clásica.',
  },
  'env.profile.why.read-refused': {
    en: 'A classic reading was refused before the check answered: every entity is read through Smartscape.',
    'pt-BR': 'Uma leitura clássica foi recusada antes de a verificação responder: cada entidade é lida pelo Smartscape.',
    es: 'Una lectura clásica fue rechazada antes de que la verificación respondiera: cada entidad se lee a través de Smartscape.',
  },
  'env.profile.why.inconclusive': {
    en: 'The check had no answer (a permission or a delay), so every reading keeps its classic form.',
    'pt-BR': 'A verificação ficou sem resposta (uma permissão ou uma demora), então cada leitura segue na forma clássica.',
    es: 'La verificación quedó sin respuesta (un permiso o una demora), así que cada lectura sigue en su forma clásica.',
  },
  'env.profile.dps': { en: 'DPS usage', 'pt-BR': 'Uso DPS', es: 'Uso DPS' },
  'env.profile.dps.recorded': {
    en: 'Recorded in the last 30 days.',
    'pt-BR': 'Registrado nos últimos 30 dias.',
    es: 'Registrado en los últimos 30 días.',
  },
  'env.profile.dps.none': {
    en: 'No DPS usage event in the last 30 days.',
    'pt-BR': 'Nenhum evento de uso DPS nos últimos 30 dias.',
    es: 'Ningún evento de uso DPS en los últimos 30 días.',
  },
  'env.profile.dps.noneWhy': {
    en: 'If this environment’s licence is Classic, that is expected. Licensing opens on the Classic sizing, and its readings that come from DPS usage stay empty.',
    'pt-BR': 'Se a licença deste ambiente for Classic, é o esperado. O Licenciamento abre no dimensionamento Classic, e as leituras dele que vêm do uso DPS ficam vazias.',
    es: 'Si la licencia de este entorno es Classic, es lo esperado. Licencias abre en el dimensionamiento Classic, y sus lecturas que vienen del uso DPS quedan vacías.',
  },
  'env.profile.dps.unknown': {
    en: 'The reading had no answer (a permission or a delay).',
    'pt-BR': 'A leitura ficou sem resposta (uma permissão ou uma demora).',
    es: 'La lectura quedó sin respuesta (un permiso o una demora).',
  },
  'env.profile.traces': { en: 'Traces on Grail', 'pt-BR': 'Traces no Grail', es: 'Traces en Grail' },
  'env.profile.traces.answered': {
    en: 'Answered in this session.',
    'pt-BR': 'Respondeu nesta sessão.',
    es: 'Respondió en esta sesión.',
  },
  'env.profile.traces.not-entitled': {
    en: 'Not included in this environment: the platform said so for a spans reading.',
    'pt-BR': 'Este ambiente não inclui: a plataforma informou numa leitura de spans.',
    es: 'Este entorno no lo incluye: la plataforma lo indicó en una lectura de spans.',
  },
  'env.profile.traces.later': {
    en: 'Known after the session’s first spans reading (AI Observability).',
    'pt-BR': 'Fica conhecido com a primeira leitura de spans da sessão (Observabilidade de IA).',
    es: 'Se conoce con la primera lectura de spans de la sesión (Observabilidad de IA).',
  },

  // ---- A reading the environment does not include (an entitlement it lacks) — any page, no licence named
  'env.entitlement.title': {
    en: 'This environment does not include this data',
    'pt-BR': 'Este ambiente não inclui estes dados',
    es: 'Este entorno no incluye estos datos',
  },
  'env.entitlement.body': {
    en: 'The platform says this environment does not include {object} in Grail. No permission changes that, and nothing here counts as zero; the rest of the page comes from its other readings.',
    'pt-BR': 'A plataforma informa que este ambiente não inclui {object} no Grail. Nenhuma permissão muda isso, e nada aqui conta como zero; o restante da página vem das outras leituras.',
    es: 'La plataforma indica que este entorno no incluye {object} en Grail. Ningún permiso lo cambia, y nada aquí cuenta como cero; el resto de la página viene de sus otras lecturas.',
  },

  // ---- Licensing, when no DPS usage was recorded (the SE's and the partner's page)
  'lic.dps.none.title': {
    en: 'No DPS usage recorded in this environment in the last 30 days',
    'pt-BR': 'Nenhum uso DPS registrado neste ambiente nos últimos 30 dias',
    es: 'Ningún uso DPS registrado en este entorno en los últimos 30 días',
  },
  'lic.dps.none.body': {
    en: 'The readings that come from DPS usage — consumption by capability, log ingest, Kubernetes pod hours and the cost of the app’s queries — stay empty here. If this environment’s licence is Classic, that is expected: the Classic sizing uses what was measured in the environment.',
    'pt-BR': 'As leituras que vêm do uso DPS — consumo por capacidade, ingestão de logs, horas de pod do Kubernetes e o custo das consultas do app — ficam vazias aqui. Se a licença deste ambiente for Classic, é o esperado: o dimensionamento Classic usa o que foi medido no ambiente.',
    es: 'Las lecturas que vienen del uso DPS — consumo por capacidad, ingesta de logs, horas de pod de Kubernetes y el costo de las consultas de la app — quedan vacías aquí. Si la licencia de este entorno es Classic, es lo esperado: el dimensionamiento Classic usa lo que se midió en el entorno.',
  },

  // ---- The catalog's new reads
  'catalog.purpose.env.entity.names': {
    en: 'Whether the classic entity function still answers here, in the form the app\'s reads use it: the dimension read (env.entity.dims) with each host named through entityName(). Refused while that same read without the function answered, the function is gone — and the app reads Smartscape once a Smartscape read answers.',
    'pt-BR': 'Se a função clássica de entidade ainda responde aqui, na forma em que as leituras do app a usam: a leitura de dimensão (env.entity.dims) com cada host nomeado pelo entityName(). Recusada enquanto essa mesma leitura sem a função respondeu, a função saiu — e o app passa a ler pelo Smartscape assim que uma leitura Smartscape responde.',
    es: 'Si la función clásica de entidad aún responde aquí, en la forma en que las lecturas de la app la usan: la lectura de dimensión (env.entity.dims) con cada host nombrado por entityName(). Rechazada mientras esa misma lectura sin la función respondió, la función ya no está — y la app pasa a leer por Smartscape en cuanto una lectura Smartscape responde.',
  },
  'catalog.purpose.env.entity.dims': {
    en: 'Whether the metrics still carry the classic entity dimension: the host CPU series grouped by the classic and the Smartscape host at once. Series with the Smartscape host and never the classic one mean the classic dimension is gone, and a read grouped by it would come back as one empty row with all the traffic.',
    'pt-BR': 'Se as métricas ainda trazem a dimensão clássica de entidade: as séries de CPU de host agrupadas pelo host clássico e pelo Smartscape ao mesmo tempo. Séries com o host Smartscape e nunca o clássico significam que a dimensão clássica saiu, e uma leitura agrupada por ela voltaria como uma única linha vazia com todo o tráfego.',
    es: 'Si las métricas aún traen la dimensión clásica de entidad: las series de CPU de host agrupadas por el host clásico y el de Smartscape a la vez. Series con el host Smartscape y nunca el clásico significan que la dimensión clásica ya no está, y una lectura agrupada por ella volvería como una sola fila vacía con todo el tráfico.',
  },
  'catalog.purpose.env.smartscape': {
    en: 'Whether Smartscape answers here — read only when the classic model looks gone, so the session never moves to a model this environment cannot answer.',
    'pt-BR': 'Se o Smartscape responde aqui — lido só quando o modelo clássico parece ter saído, para a sessão nunca passar a um modelo que este ambiente não responde.',
    es: 'Si Smartscape responde aquí — leído solo cuando el modelo clásico parece haber salido, para que la sesión nunca pase a un modelo que este entorno no responde.',
  },
  'catalog.purpose.env.billing.dps': {
    en: 'Whether this environment recorded DPS usage in the last 30 days: one usage event or none. The licence itself is never read — an environment without such events reads as having none, said so in Licensing and Settings only.',
    'pt-BR': 'Se este ambiente registrou uso DPS nos últimos 30 dias: um evento de uso ou nenhum. A licença em si nunca é lida — um ambiente sem esses eventos aparece como sem nenhum, o que só o Licenciamento e as Configurações dizem.',
    es: 'Si este entorno registró uso DPS en los últimos 30 días: un evento de uso o ninguno. La licencia en sí nunca se lee — un entorno sin esos eventos aparece como sin ninguno, lo que solo Licencias y Configuración dicen.',
  },

  // ---- What's new
  'help.whatsNew.i148': {
    en: '3.9.20 — The app reads this environment’s profile by itself, in reads of 0 B, and decides by what the environment answers, never by its licence: the entity model — beside the classic tables, whether entityName() still answers and whether the metrics still carry the classic dimension, with Smartscape taken only where it answers and classic kept wherever it answers —, whether DPS usage was recorded in the last 30 days, and, once a spans reading ran, Traces on Grail. Settings shows it (“This environment”); Licensing says when no DPS usage was recorded and opens on the Classic sizing; and a reading the environment does not include says so instead of asking for a permission.',
    'pt-BR': '3.9.20 — O app lê sozinho o perfil deste ambiente, em leituras de 0 B, e decide pelo que o ambiente responde, nunca pela licença: o modelo de entidades — além das tabelas clássicas, se o entityName() ainda responde e se as métricas ainda trazem a dimensão clássica, com o Smartscape adotado só onde ele responde e o clássico mantido onde ele responde —, se houve uso DPS registrado nos últimos 30 dias e, depois da primeira leitura de spans, o Traces no Grail. As Configurações mostram isso (“Este ambiente”); o Licenciamento avisa quando não há uso DPS registrado e abre no dimensionamento Classic; e uma leitura que o ambiente não inclui diz isso, em vez de pedir uma permissão.',
    es: '3.9.20 — La app lee por sí sola el perfil de este entorno, en lecturas de 0 B, y decide por lo que el entorno responde, nunca por su licencia: el modelo de entidades — además de las tablas clásicas, si entityName() aún responde y si las métricas aún traen la dimensión clásica, con Smartscape adoptado solo donde responde y el clásico mantenido donde responde —, si hubo uso DPS registrado en los últimos 30 días y, después de la primera lectura de spans, Traces en Grail. Configuración lo muestra (“Este entorno”); Licencias avisa cuando no hay uso DPS registrado y abre en el dimensionamiento Classic; y una lectura que el entorno no incluye lo dice, en lugar de pedir un permiso.',
  },
} satisfies Record<string, Entry>;
