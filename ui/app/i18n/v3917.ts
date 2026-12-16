import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.17 (the fix of 3.9.16, from the owner's test on a new tenant with only the Smartscape entity
 * model, 2026-12-15): the app finds the environment's entity model and reads every entity through Smartscape where the
 * classic tables do not exist; the SLO kit says what the platform said and never shows a failed read as empty; the
 * findings by Dynatrace Intelligence are richer. Merged in `strings.ts`; en, pt-BR and es.
 */
export const v3917Strings = {
  'entity.unavailable.title': {
    en: 'Not available on this environment',
    'pt-BR': 'Indisponível neste ambiente',
    es: 'No disponible en este entorno',
  },
  'entity.unavailable.body': {
    en: 'This environment has only the Smartscape entity model, which has nothing to answer this reading with. It is left out — never counted as zero.',
    'pt-BR': 'Este ambiente tem só o modelo de entidades Smartscape, que não tem como responder a esta leitura. Ela fica de fora — nunca conta como zero.',
    es: 'Este entorno tiene solo el modelo de entidades Smartscape, que no tiene cómo responder a esta lectura. Queda fuera — nunca cuenta como cero.',
  },
  'builder.auto.platformSaid': {
    en: 'The platform said: “{words}”',
    'pt-BR': 'A plataforma respondeu: “{words}”',
    es: 'La plataforma respondió: “{words}”',
  },
  'builder.slo.servicesLabel': {
    en: 'Services with traffic',
    'pt-BR': 'Serviços com tráfego',
    es: 'Servicios con tráfico',
  },
  'builder.slo.servicesReading': {
    en: 'Reading the services with traffic…',
    'pt-BR': 'Lendo os serviços com tráfego…',
    es: 'Leyendo los servicios con tráfico…',
  },
  'builder.slo.servicesFailed': {
    en: 'The services could not be read now, so none is offered; the fleet SLOs below can still be created.',
    'pt-BR': 'Os serviços não puderam ser lidos agora, então nenhum é oferecido; os SLOs da frota abaixo podem ser criados mesmo assim.',
    es: 'Los servicios no se pudieron leer ahora, así que no se ofrece ninguno; los SLO de la flota de abajo se pueden crear igual.',
  },
  'builder.slo.noKubernetes': {
    en: 'no Kubernetes cluster reports here, so it would have no data',
    'pt-BR': 'nenhum cluster Kubernetes reporta aqui, então ficaria sem dados',
    es: 'ningún clúster de Kubernetes reporta aquí, así que quedaría sin datos',
  },
  'tw.intel.lineNext': {
    en: '{text} — {label}: {value}. Next step: {next}',
    'pt-BR': '{text} — {label}: {value}. Próximo passo: {next}',
    es: '{text} — {label}: {value}. Próximo paso: {next}',
  },
  'deck.intel.next': {
    en: 'Next step: {next}',
    'pt-BR': 'Próximo passo: {next}',
    es: 'Próximo paso: {next}',
  },
  'deck.intel.answered': {
    en: 'The answer had {lines} findings in the agreed form; {kept} cite only figures the app read.',
    'pt-BR': 'A resposta trouxe {lines} achados no formato combinado; {kept} citam só números que o app leu.',
    es: 'La respuesta trajo {lines} hallazgos en el formato acordado; {kept} citan solo cifras que la app leyó.',
  },
  'deck.intel.droppedNumber': {
    en: '{n} left out for citing a number the app did not read.',
    'pt-BR': '{n} ficaram de fora por citar um número que o app não leu.',
    es: '{n} quedaron fuera por citar un número que la app no leyó.',
  },
  'deck.intel.droppedFact': {
    en: '{n} left out for citing a figure that is not in the deck.',
    'pt-BR': '{n} ficaram de fora por citar um número que não está no deck.',
    es: '{n} quedaron fuera por citar una cifra que no está en el deck.',
  },
  'entity.smartscape.title': {
    en: 'This environment has only the Smartscape entity model',
    'pt-BR': 'Este ambiente tem só o modelo de entidades Smartscape',
    es: 'Este entorno tiene solo el modelo de entidades Smartscape',
  },
  'entity.smartscape.body': {
    en: 'The app reads every host, service and problem through Smartscape here. Some counts follow Smartscape’s own definitions — services without the database, queue and external ones, every configured frontend — and the few readings with no Smartscape equivalent say so instead of showing zero.',
    'pt-BR': 'Aqui o app lê todo host, serviço e problema pelo Smartscape. Algumas contagens seguem as definições do próprio Smartscape — serviços sem os de banco, fila e externos, todo frontend configurado — e as poucas leituras sem equivalente no Smartscape dizem isso em vez de mostrar zero.',
    es: 'Aquí la app lee cada host, servicio y problema a través de Smartscape. Algunos recuentos siguen las definiciones de Smartscape — servicios sin los de base de datos, cola y externos, cada frontend configurado — y las pocas lecturas sin equivalente en Smartscape lo dicen en lugar de mostrar cero.',
  },
  'entity.smartscape.close': { en: 'Got it', 'pt-BR': 'Entendi', es: 'Entendido' },
  'help.whatsNew.i145': {
    en: '3.9.17 — The fix of 3.9.16, from a test on a new environment that has only the Smartscape entity model: the app now finds which entity model an environment has and, where the classic tables do not exist, reads every host, service, process and problem through Smartscape — the pages that failed there (Infrastructure, Kubernetes, Cloud, Topology, Technologies, Services) answer, the dashboards, notebooks, SLOs, detectors, guardians, forecasts and workflows the PoC Builder writes take the Smartscape form, and the few readings Smartscape cannot answer say so instead of showing zero; environments with both models keep their reads exactly as before. Also: a refused creation shows the platform’s own words, a list that failed to load no longer reads as empty, the Kubernetes SLO is offered only where a cluster reports, and the findings by Dynatrace Intelligence come up to five, each with the next step.',
    'pt-BR': '3.9.17 — A correção da 3.9.16, a partir de um teste num ambiente novo que tem só o modelo de entidades Smartscape: o app agora descobre qual modelo de entidades o ambiente tem e, onde as tabelas clássicas não existem, lê todo host, serviço, processo e problema pelo Smartscape — as páginas que davam erro ali (Infraestrutura, Kubernetes, Cloud, Topologia, Tecnologias, Serviços) respondem, os dashboards, notebooks, SLOs, detectores, guardiões, previsões e workflows que o PoC Builder escreve saem na forma Smartscape, e as poucas leituras que o Smartscape não responde dizem isso em vez de mostrar zero; ambientes com os dois modelos continuam com as leituras exatamente como antes. E mais: uma criação recusada mostra as palavras da própria plataforma, uma lista que não carregou não aparece mais como vazia, o SLO de Kubernetes só é oferecido onde um cluster reporta, e os achados da Dynatrace Intelligence vão até cinco, cada um com o próximo passo.',
    es: '3.9.17 — La corrección de 3.9.16, a partir de una prueba en un entorno nuevo que tiene solo el modelo de entidades Smartscape: la app ahora descubre qué modelo de entidades tiene el entorno y, donde las tablas clásicas no existen, lee cada host, servicio, proceso y problema a través de Smartscape — las páginas que fallaban allí (Infraestructura, Kubernetes, Cloud, Topología, Tecnologías, Servicios) responden, los dashboards, notebooks, SLO, detectores, guardianes, pronósticos y workflows que escribe el PoC Builder salen en la forma Smartscape, y las pocas lecturas que Smartscape no responde lo dicen en lugar de mostrar cero; los entornos con los dos modelos siguen con sus lecturas exactamente como antes. Además: una creación rechazada muestra las palabras de la propia plataforma, una lista que no cargó ya no aparece como vacía, el SLO de Kubernetes se ofrece solo donde reporta un clúster, y los hallazgos de Dynatrace Intelligence llegan a cinco, cada uno con el próximo paso.',
  },
  'catalog.purpose.env.entity.model': {
    en: 'Which entity model this environment has: the classic tables answer this read, an environment with only Smartscape refuses it — and the app then reads every entity through Smartscape.',
    'pt-BR': 'Qual modelo de entidades este ambiente tem: as tabelas clássicas respondem a esta leitura, um ambiente só com o Smartscape a recusa — e então o app lê toda entidade pelo Smartscape.',
    es: 'Qué modelo de entidades tiene este entorno: las tablas clásicas responden a esta lectura, un entorno solo con Smartscape la rechaza — y entonces la app lee cada entidad a través de Smartscape.',
  },
} satisfies Record<string, Entry>;
