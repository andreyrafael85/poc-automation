import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.5 (proposal v10, item 6): the Tech Wrapup's new slides and speaker notes, and the real-proofs deck's new screens.
 * Merged in `strings.ts`; every entry carries en, pt-BR and es.
 */
export const v395dStrings = {
  // ------------------------------------------------------------------ the executive summary that opens the deck
  'tw.sum.title': { en: 'Executive summary', 'pt-BR': 'Resumo executivo', es: 'Resumen ejecutivo' },
  'tw.sum.subtitle': {
    en: 'The PoC in three figures, the success criteria and what comes next',
    'pt-BR': 'A PoC em três números, os critérios de sucesso e o que vem depois',
    es: 'La PoC en tres cifras, los criterios de éxito y lo que viene después',
  },
  'tw.sum.k.criteria': { en: 'Success criteria met', 'pt-BR': 'Critérios de sucesso atendidos', es: 'Criterios de éxito cumplidos' },
  'tw.sum.i.criteria': {
    en: '{met} of the {total} success criteria agreed for the PoC are met so far.',
    'pt-BR': '{met} dos {total} critérios de sucesso combinados para a PoC já estão atendidos.',
    es: '{met} de los {total} criterios de éxito acordados para la PoC ya se cumplen.',
  },
  'tw.sum.i.next': { en: 'First next step: {title}.', 'pt-BR': 'Primeiro próximo passo: {title}.', es: 'Primer paso siguiente: {title}.' },
  'tw.sum.assist.next': { en: '{title} — {body}', 'pt-BR': '{title} — {body}', es: '{title} — {body}' },

  // ------------------------------------------------------------------ what the PoC built
  'tw.built.title': { en: 'What the PoC built', 'pt-BR': 'O que a PoC construiu', es: 'Lo que construyó la PoC' },
  'tw.built.subtitle': {
    en: 'Created on your environment with the PoC Builder, each one by a click and after a confirmation',
    'pt-BR': 'Criado no seu ambiente com o PoC Builder, cada item por um clique e depois de uma confirmação',
    es: 'Creado en su entorno con el PoC Builder, cada elemento con un clic y después de una confirmación',
  },
  'tw.built.k.dashboards': { en: 'Dashboards', 'pt-BR': 'Dashboards', es: 'Dashboards' },
  'tw.built.k.documents': { en: 'Notebooks and launchpads', 'pt-BR': 'Notebooks e launchpads', es: 'Notebooks y launchpads' },
  'tw.built.k.slos': { en: 'SLOs', 'pt-BR': 'SLOs', es: 'SLO' },
  'tw.built.k.monitors': { en: 'Synthetic monitors', 'pt-BR': 'Monitores sintéticos', es: 'Monitores sintéticos' },
  'tw.built.k.detectors': { en: 'Anomaly detectors', 'pt-BR': 'Detectores de anomalia', es: 'Detectores de anomalías' },
  'tw.built.k.guardians': { en: 'Guardians', 'pt-BR': 'Guardians', es: 'Guardians' },
  'tw.built.k.pipeline': { en: 'OpenPipeline pipelines', 'pt-BR': 'Pipelines do OpenPipeline', es: 'Pipelines de OpenPipeline' },
  'tw.built.n1': {
    en: '{n} items created on the environment during the PoC, each one kept in the PoC Builder’s register.',
    'pt-BR': '{n} itens criados no ambiente durante a PoC, cada um guardado no registro do PoC Builder.',
    es: '{n} elementos creados en el entorno durante la PoC, cada uno guardado en el registro del PoC Builder.',
  },
  'tw.built.n2': {
    en: 'Nothing was created on its own: each item came from a click and a confirmation, and the clean-up at the end removes them.',
    'pt-BR': 'Nada foi criado sozinho: cada item veio de um clique e de uma confirmação, e a limpeza do fim os remove.',
    es: 'Nada se creó solo: cada elemento vino de un clic y de una confirmación, y la limpieza del final los quita.',
  },
  'tw.built.i.span': {
    en: 'The first one on {first}, the latest on {last}.',
    'pt-BR': 'O primeiro em {first}, o mais recente em {last}.',
    es: 'El primero el {first}, el más reciente el {last}.',
  },
  'tw.built.table': { en: 'What was created', 'pt-BR': 'O que foi criado', es: 'Lo que se creó' },
  'tw.built.h.name': { en: 'Name', 'pt-BR': 'Nome', es: 'Nombre' },
  'tw.built.h.kind': { en: 'Kind', 'pt-BR': 'Tipo', es: 'Tipo' },
  'tw.built.h.where': { en: 'Opens in', 'pt-BR': 'Abre em', es: 'Se abre en' },
  'tw.built.where.dashboard': { en: 'Dashboards', 'pt-BR': 'Dashboards', es: 'Dashboards' },
  'tw.built.where.notebook': { en: 'Notebooks', 'pt-BR': 'Notebooks', es: 'Notebooks' },
  'tw.built.where.launchpad': { en: 'Launchpads', 'pt-BR': 'Launchpads', es: 'Launchpads' },
  'tw.built.where.slo': { en: 'Service-Level Objectives', 'pt-BR': 'Service-Level Objectives', es: 'Service-Level Objectives' },
  'tw.built.where.monitor': { en: 'Synthetic', 'pt-BR': 'Synthetic', es: 'Synthetic' },
  'tw.built.where.detector': { en: 'Settings → alerts', 'pt-BR': 'Configurações → alertas', es: 'Configuración → alertas' },
  'tw.built.where.pipeline': { en: 'OpenPipeline', 'pt-BR': 'OpenPipeline', es: 'OpenPipeline' },
  'tw.built.where.guardian': { en: 'Site Reliability Guardian', 'pt-BR': 'Site Reliability Guardian', es: 'Site Reliability Guardian' },
  'tw.built.assist.se': {
    en: 'Each item opens from the PoC Builder’s register; the speaker notes of this slide carry the links.',
    'pt-BR': 'Cada item abre a partir do registro do PoC Builder; as notas do apresentador deste slide trazem os links.',
    es: 'Cada elemento se abre desde el registro del PoC Builder; las notas del presentador de esta diapositiva traen los enlaces.',
  },
  'tw.built.assist.customer': {
    en: 'Everything stays on your environment, ready for your teams to keep using after the PoC.',
    'pt-BR': 'Tudo fica no seu ambiente, pronto para os seus times continuarem usando depois da PoC.',
    es: 'Todo queda en su entorno, listo para que sus equipos lo sigan usando después de la PoC.',
  },
  'tw.built.note.link': { en: '{name} — {url}', 'pt-BR': '{name} — {url}', es: '{name} — {url}' },

  // ------------------------------------------------------------------ the PoC's SLOs
  'tw.slos.title': { en: 'PoC SLOs', 'pt-BR': 'SLOs da PoC', es: 'SLO de la PoC' },
  'tw.slos.subtitle': {
    en: 'The service-level objectives the PoC created, each with the target it is held to',
    'pt-BR': 'Os objetivos de nível de serviço que a PoC criou, cada um com a meta que precisa alcançar',
    es: 'Los objetivos de nivel de servicio que creó la PoC, cada uno con la meta que debe alcanzar',
  },
  'tw.slos.k.total': { en: 'SLOs created', 'pt-BR': 'SLOs criados', es: 'SLO creados' },
  'tw.slos.k.services': { en: 'Services covered', 'pt-BR': 'Serviços cobertos', es: 'Servicios cubiertos' },
  'tw.slos.k.fleet': { en: 'Fleet-wide SLOs', 'pt-BR': 'SLOs de toda a frota', es: 'SLO de toda la flota' },
  'tw.slos.n1': {
    en: 'The platform evaluates each SLO itself over a rolling 7-day window; its status and error budget are read in the SLO app, never estimated here.',
    'pt-BR': 'A própria plataforma avalia cada SLO numa janela móvel de 7 dias; o estado e o orçamento de erro são lidos no app de SLOs, nunca estimados aqui.',
    es: 'La propia plataforma evalúa cada SLO en una ventana móvil de 7 días; el estado y el presupuesto de error se leen en la app de SLO, nunca se estiman aquí.',
  },
  'tw.slos.n2': {
    en: '{services} SLOs on services and {fleet} on the whole fleet of hosts and Kubernetes workloads.',
    'pt-BR': '{services} SLOs de serviços e {fleet} de toda a frota de hosts e workloads do Kubernetes.',
    es: '{services} SLO de servicios y {fleet} de toda la flota de hosts y workloads de Kubernetes.',
  },
  'tw.slos.table': { en: 'Each SLO and its target', 'pt-BR': 'Cada SLO e a sua meta', es: 'Cada SLO y su meta' },
  'tw.slos.h.name': { en: 'SLO', 'pt-BR': 'SLO', es: 'SLO' },
  'tw.slos.h.target': { en: 'Target', 'pt-BR': 'Meta', es: 'Meta' },
  'tw.slos.h.status': { en: 'Status', 'pt-BR': 'Estado', es: 'Estado' },
  'tw.slos.status': { en: 'In the SLO app', 'pt-BR': 'No app de SLOs', es: 'En la app de SLO' },
  'tw.slos.target': { en: '≥ {target}%', 'pt-BR': '≥ {target}%', es: '≥ {target}%' },
  'tw.slos.assist': {
    en: 'Open the SLO app with the customer to read each SLO’s status and error budget live.',
    'pt-BR': 'Abra o app de SLOs com o cliente para ler ao vivo o estado e o orçamento de erro de cada SLO.',
    es: 'Abra la app de SLO con el cliente para leer en vivo el estado y el presupuesto de error de cada SLO.',
  },

  // ------------------------------------------------------------------ the road of the PoC
  'tw.road.title': { en: 'The road of the PoC', 'pt-BR': 'A estrada da PoC', es: 'El camino de la PoC' },
  'tw.road.subtitle': {
    en: 'The milestones the PoC really had, from the kick-off to the end, each on its measured day',
    'pt-BR': 'Os marcos que a PoC realmente teve, do kick-off ao fim, cada um no seu dia medido',
    es: 'Los hitos que la PoC realmente tuvo, del kick-off al final, cada uno en su día medido',
  },
  'tw.road.k.day': { en: 'Day of the PoC', 'pt-BR': 'Dia da PoC', es: 'Día de la PoC' },
  'tw.road.k.dayOf': { en: '{n} of {total}', 'pt-BR': '{n} de {total}', es: '{n} de {total}' },
  'tw.road.k.milestones': { en: 'Milestones', 'pt-BR': 'Marcos', es: 'Hitos' },
  'tw.road.k.built': { en: 'Created with the Builder', 'pt-BR': 'Criados com o Builder', es: 'Creados con el Builder' },
  'tw.road.n1': {
    en: 'Every milestone has a measured day — problems, automation, real users and what the PoC Builder created; nothing is estimated.',
    'pt-BR': 'Cada marco tem um dia medido — problemas, automação, usuários reais e o que o PoC Builder criou; nada é estimado.',
    es: 'Cada hito tiene un día medido — problemas, automatización, usuarios reales y lo que creó el PoC Builder; nada se estima.',
  },
  'tw.road.i.more': {
    en: '{n} more milestones are listed in the speaker notes.',
    'pt-BR': 'Mais {n} marcos estão nas notas do apresentador.',
    es: 'Otros {n} hitos están en las notas del presentador.',
  },
  'tw.road.table': { en: 'Milestones, in order', 'pt-BR': 'Os marcos, em ordem', es: 'Los hitos, en orden' },
  'tw.road.h.milestone': { en: 'Milestone', 'pt-BR': 'Marco', es: 'Hito' },
  'tw.road.h.when': { en: 'When', 'pt-BR': 'Quando', es: 'Cuándo' },
  'tw.road.cell': { en: '{title} — {value}', 'pt-BR': '{title} — {value}', es: '{title} — {value}' },
  'tw.road.when': { en: 'Day {n} · {date}', 'pt-BR': 'Dia {n} · {date}', es: 'Día {n} · {date}' },
  'tw.road.kickoff': { en: 'The PoC begins', 'pt-BR': 'A PoC começa', es: 'La PoC comienza' },
  'tw.road.today': { en: 'Where the PoC stands', 'pt-BR': 'Onde a PoC está', es: 'Dónde está la PoC' },
  'tw.road.note.line': { en: 'Day {n} ({date}) — {title}: {value}', 'pt-BR': 'Dia {n} ({date}) — {title}: {value}', es: 'Día {n} ({date}) — {title}: {value}' },

  // ------------------------------------------------------------------ platform maturity (Pulse)
  'tw.pulse.title': { en: 'Platform maturity (Pulse)', 'pt-BR': 'Maturidade da plataforma (Pulse)', es: 'Madurez de la plataforma (Pulse)' },
  'tw.pulse.subtitle': {
    en: 'The latest Pulse reading: the score by capability and the next steps, in Pulse’s order of the work',
    'pt-BR': 'A leitura mais recente do Pulse: a nota por capacidade e os próximos passos, na ordem de trabalho do Pulse',
    es: 'La lectura más reciente de Pulse: la nota por capacidad y los próximos pasos, en el orden de trabajo de Pulse',
  },
  'tw.pulse.k.overall': { en: 'Overall score', 'pt-BR': 'Nota geral', es: 'Nota general' },
  'tw.pulse.k.coverage': { en: 'Coverage', 'pt-BR': 'Cobertura', es: 'Cobertura' },
  'tw.pulse.k.utilization': { en: 'Utilization', 'pt-BR': 'Utilização', es: 'Utilización' },
  'tw.pulse.k.adoption': { en: 'Adoption', 'pt-BR': 'Adoção', es: 'Adopción' },
  'tw.pulse.k.capabilities': { en: 'Capabilities read', 'pt-BR': 'Capacidades lidas', es: 'Capacidades leídas' },
  'tw.pulse.n1': {
    en: 'Pulse scores how the platform is used, capability by capability; this is its reading of {when}.',
    'pt-BR': 'O Pulse dá nota ao uso da plataforma, capacidade por capacidade; esta é a leitura de {when}.',
    es: 'Pulse califica el uso de la plataforma, capacidad por capacidad; esta es su lectura del {when}.',
  },
  'tw.pulse.i.change': {
    en: 'The overall score was {before} in the reading before, and is {now} now.',
    'pt-BR': 'A nota geral era {before} na leitura anterior e agora é {now}.',
    es: 'La nota general era {before} en la lectura anterior y ahora es {now}.',
  },
  'tw.pulse.i.room': {
    en: 'Most room to grow next: {names}.',
    'pt-BR': 'Onde há mais espaço para avançar: {names}.',
    es: 'Donde hay más espacio para avanzar: {names}.',
  },
  'tw.pulse.table': { en: 'Score by capability', 'pt-BR': 'Nota por capacidade', es: 'Nota por capacidad' },
  'tw.pulse.h.score': { en: 'Score', 'pt-BR': 'Nota', es: 'Nota' },
  'tw.pulse.h.capabilityNext': { en: 'Capability — next step', 'pt-BR': 'Capacidade — próximo passo', es: 'Capacidad — próximo paso' },
  'tw.pulse.cell': { en: '{capability} — {step}', 'pt-BR': '{capability} — {step}', es: '{capability} — {step}' },
  'tw.pulse.allMet': { en: 'Every criterion met', 'pt-BR': 'Todos os critérios atendidos', es: 'Todos los criterios cumplidos' },
  'tw.pulse.assist.step': { en: '{capability}: {step}', 'pt-BR': '{capability}: {step}', es: '{capability}: {step}' },

  // ------------------------------------------------------------------ the next 30-60-90 days
  'tw.plan.title': { en: 'Next 30-60-90 days', 'pt-BR': 'Próximos 30-60-90 dias', es: 'Próximos 30-60-90 días' },
  'tw.plan.subtitle': {
    en: 'The action plan from Opportunities, placed in three horizons by effort and dependency',
    'pt-BR': 'O plano de ação de Oportunidades, distribuído em três horizontes por esforço e dependência',
    es: 'El plan de acción de Oportunidades, distribuido en tres horizontes por esfuerzo y dependencia',
  },
  'tw.plan.n1': {
    en: 'Each action comes from a measurement of this environment; an item with nothing measured behind it is not here.',
    'pt-BR': 'Cada ação vem de uma medição deste ambiente; um item sem medição por trás não aparece aqui.',
    es: 'Cada acción viene de una medición de este entorno; un elemento sin medición detrás no aparece aquí.',
  },
  'tw.plan.i.count': {
    en: '{h1} actions for the first 30 days, {h2} for days 31–60 and {h3} for days 61–90.',
    'pt-BR': '{h1} ações para os primeiros 30 dias, {h2} para os dias 31–60 e {h3} para os dias 61–90.',
    es: '{h1} acciones para los primeros 30 días, {h2} para los días 31–60 y {h3} para los días 61–90.',
  },
  'tw.plan.table': { en: 'The plan, horizon by horizon', 'pt-BR': 'O plano, horizonte a horizonte', es: 'El plan, horizonte por horizonte' },
  'tw.plan.h.horizon': { en: 'Horizon', 'pt-BR': 'Horizonte', es: 'Horizonte' },
  'tw.plan.h.action': { en: 'Action', 'pt-BR': 'Ação', es: 'Acción' },
  'tw.plan.note.owner': {
    en: '{horizon} · {title} — suggested owner: {owner}',
    'pt-BR': '{horizon} · {title} — responsável sugerido: {owner}',
    es: '{horizon} · {title} — responsable sugerido: {owner}',
  },
  'tw.plan.assist.first': { en: '{horizon}: {title}', 'pt-BR': '{horizon}: {title}', es: '{horizon}: {title}' },

  // ------------------------------------------------------------------ speaker notes
  'tw.notes.preview': { en: 'Speaker notes', 'pt-BR': 'Notas do apresentador', es: 'Notas del presentador' },
  'tw.notes.reading': { en: 'The reading', 'pt-BR': 'A leitura', es: 'La lectura' },
  'tw.notes.points': { en: 'What to say', 'pt-BR': 'O que dizer', es: 'Qué decir' },
  'tw.notes.question': { en: 'Question for the customer', 'pt-BR': 'Pergunta para o cliente', es: 'Pregunta para el cliente' },
  'tw.notes.more': { en: 'More', 'pt-BR': 'Mais', es: 'Más' },
  'tw.notes.cover': {
    en: 'Open with who is in the room and what the PoC set out to prove; every figure that follows was read from your environment.',
    'pt-BR': 'Abra com quem está na sala e o que a PoC se propôs a provar; cada número a seguir foi lido do seu ambiente.',
    es: 'Abra con quién está en la sala y lo que la PoC se propuso probar; cada cifra que sigue se leyó de su entorno.',
  },
  'tw.notes.agenda': {
    en: 'Walk the {n} topics in order, and offer to go deeper wherever the customer leans in.',
    'pt-BR': 'Percorra os {n} tópicos em ordem e ofereça aprofundar onde o cliente demonstrar mais interesse.',
    es: 'Recorra los {n} temas en orden y ofrezca profundizar donde el cliente muestre más interés.',
  },
  'tw.notes.divider': {
    en: 'A pause before the next part: {kicker}.',
    'pt-BR': 'Uma pausa antes da próxima parte: {kicker}.',
    es: 'Una pausa antes de la próxima parte: {kicker}.',
  },
  'tw.notes.end': {
    en: 'Thank the team, agree on the next meeting and on who owns each next step.',
    'pt-BR': 'Agradeça ao time, combine a próxima reunião e quem cuida de cada próximo passo.',
    es: 'Agradezca al equipo, acuerde la próxima reunión y quién se encarga de cada próximo paso.',
  },
  'tw.notes.q.cover': {
    en: 'Before we start: what would make this PoC a clear success for you?',
    'pt-BR': 'Antes de começarmos: o que faria desta PoC um sucesso claro para vocês?',
    es: 'Antes de empezar: ¿qué haría de esta PoC un éxito claro para ustedes?',
  },
  'tw.notes.q.agenda': {
    en: 'Which of these topics matters most to you today?',
    'pt-BR': 'Qual destes tópicos importa mais para vocês hoje?',
    es: '¿Cuál de estos temas les importa más hoy?',
  },
  'tw.notes.q.executive': {
    en: 'Which of these three answers would you take to your leadership first?',
    'pt-BR': 'Qual destas três respostas vocês levariam primeiro para a liderança?',
    es: '¿Cuál de estas tres respuestas llevarían primero a su dirección?',
  },
  'tw.notes.q.divider': {
    en: 'Anything from the last part you would like to revisit before we move on?',
    'pt-BR': 'Algo da parte anterior que vocês gostariam de rever antes de seguirmos?',
    es: '¿Algo de la parte anterior que quieran revisar antes de seguir?',
  },
  'tw.notes.q.end': {
    en: 'Who on your side will own the next step, and when do we meet again?',
    'pt-BR': 'Quem do lado de vocês vai cuidar do próximo passo, e quando nos falamos de novo?',
    es: '¿Quién de su lado se encargará del próximo paso, y cuándo volvemos a reunirnos?',
  },
  'tw.notes.q.default': {
    en: 'How does this compare with what your teams see today?',
    'pt-BR': 'Como isso se compara com o que os seus times veem hoje?',
    es: '¿Cómo se compara esto con lo que sus equipos ven hoy?',
  },
  'tw.notes.q.summary': {
    en: 'If you had to decide today, which of these figures would carry the decision?',
    'pt-BR': 'Se vocês precisassem decidir hoje, qual destes números sustentaria a decisão?',
    es: 'Si tuvieran que decidir hoy, ¿cuál de estas cifras sostendría la decisión?',
  },
  'tw.notes.q.problems': {
    en: 'How do your teams find out about these problems today, and how long does it take?',
    'pt-BR': 'Como os seus times ficam sabendo destes problemas hoje, e quanto tempo isso leva?',
    es: '¿Cómo se enteran hoy sus equipos de estos problemas, y cuánto tiempo les lleva?',
  },
  'tw.notes.q.rca': {
    en: 'How long would this root cause have taken your team to find without Dynatrace?',
    'pt-BR': 'Quanto tempo o seu time levaria para achar esta causa raiz sem o Dynatrace?',
    es: '¿Cuánto tiempo le habría llevado a su equipo encontrar esta causa raíz sin Dynatrace?',
  },
  'tw.notes.q.infrastructure': {
    en: 'Which of these hosts would you resize first, and who decides it?',
    'pt-BR': 'Quais destes hosts vocês redimensionariam primeiro, e quem decide isso?',
    es: '¿Cuáles de estos hosts redimensionarían primero, y quién lo decide?',
  },
  'tw.notes.q.cloud': {
    en: 'Which cloud services matter most to your business, and are they all in view?',
    'pt-BR': 'Quais serviços de nuvem importam mais para o negócio de vocês, e todos estão à vista?',
    es: '¿Qué servicios de nube importan más para su negocio, y están todos a la vista?',
  },
  'tw.notes.q.kubernetes': {
    en: 'Who owns these workloads, and how do they learn about a restart today?',
    'pt-BR': 'Quem cuida destes workloads, e como fica sabendo de um restart hoje?',
    es: '¿Quién se encarga de estos workloads, y cómo se entera hoy de un reinicio?',
  },
  'tw.notes.q.services': {
    en: 'Which of these services carries the most revenue or the most users?',
    'pt-BR': 'Quais destes serviços levam mais receita ou mais usuários?',
    es: '¿Cuáles de estos servicios llevan más ingresos o más usuarios?',
  },
  'tw.notes.q.technologies': {
    en: 'Is any technology here on its way out, or on its way in?',
    'pt-BR': 'Alguma tecnologia daqui está saindo, ou chegando?',
    es: '¿Alguna tecnología de aquí está saliendo, o llegando?',
  },
  'tw.notes.q.logs': {
    en: 'Which logs would your teams want in context of a problem first?',
    'pt-BR': 'Quais logs os seus times gostariam de ver primeiro no contexto de um problema?',
    es: '¿Qué logs querrían sus equipos ver primero en el contexto de un problema?',
  },
  'tw.notes.q.consumption': {
    en: 'How do you plan data volume and retention today?',
    'pt-BR': 'Como vocês planejam hoje o volume de dados e a retenção?',
    es: '¿Cómo planifican hoy el volumen de datos y la retención?',
  },
  'tw.notes.q.security': {
    en: 'Who decides what gets fixed first, and how do they prioritise today?',
    'pt-BR': 'Quem decide o que é corrigido primeiro, e como prioriza hoje?',
    es: '¿Quién decide qué se corrige primero, y cómo prioriza hoy?',
  },
  'tw.notes.q.experience': {
    en: 'Which user journey matters most to your business?',
    'pt-BR': 'Qual jornada do usuário importa mais para o negócio de vocês?',
    es: '¿Qué recorrido del usuario importa más para su negocio?',
  },
  'tw.notes.q.competitor': {
    en: 'Which of these tools would you be glad to retire?',
    'pt-BR': 'Quais destas ferramentas vocês gostariam de aposentar?',
    es: '¿Cuáles de estas herramientas les gustaría retirar?',
  },
  'tw.notes.q.objectives': {
    en: 'Do these objectives still describe what success looks like for you?',
    'pt-BR': 'Estes objetivos ainda descrevem o que é sucesso para vocês?',
    es: '¿Estos objetivos siguen describiendo lo que es el éxito para ustedes?',
  },
  'tw.notes.q.road': {
    en: 'Which of these milestones made the biggest difference for your team?',
    'pt-BR': 'Qual destes marcos fez mais diferença para o seu time?',
    es: '¿Cuál de estos hitos marcó la mayor diferencia para su equipo?',
  },
  'tw.notes.q.built': {
    en: 'Which of these would your teams keep using after the PoC?',
    'pt-BR': 'Quais destes os seus times continuariam usando depois da PoC?',
    es: '¿Cuáles de estos seguirían usando sus equipos después de la PoC?',
  },
  'tw.notes.q.slos': {
    en: 'Which of these targets would you commit to with your own customers?',
    'pt-BR': 'Com quais destas metas vocês se comprometeriam com os seus próprios clientes?',
    es: '¿Con cuáles de estas metas se comprometerían con sus propios clientes?',
  },
  'tw.notes.q.assessment': {
    en: 'Which gap would you close first?',
    'pt-BR': 'Qual lacuna vocês fechariam primeiro?',
    es: '¿Qué brecha cerrarían primero?',
  },
  'tw.notes.q.pulse': {
    en: 'Which capability would you like to see grow in the next reading?',
    'pt-BR': 'Qual capacidade vocês gostariam de ver crescer na próxima leitura?',
    es: '¿Qué capacidad les gustaría ver crecer en la próxima lectura?',
  },
  'tw.notes.q.overview': {
    en: 'Is there any part of your estate we have not seen yet?',
    'pt-BR': 'Existe alguma parte do ambiente de vocês que ainda não vimos?',
    es: '¿Hay alguna parte de su entorno que todavía no hayamos visto?',
  },
  'tw.notes.q.roi': {
    en: 'How would you measure this value inside your organisation?',
    'pt-BR': 'Como vocês mediriam este valor dentro da organização?',
    es: '¿Cómo medirían este valor dentro de su organización?',
  },
  'tw.notes.q.plan': {
    en: 'Who on your side would own the first 30 days?',
    'pt-BR': 'Quem do lado de vocês cuidaria dos primeiros 30 dias?',
    es: '¿Quién de su lado se encargaría de los primeros 30 días?',
  },
  // ------------------------------------------------------------------ the real-proofs deck: what the PoC created, and why each screen matters
  'prt.title.builtDashboard': { en: 'Dashboard · {name}', 'pt-BR': 'Dashboard · {name}', es: 'Dashboard · {name}' },
  'prt.title.builtSlos': { en: 'The PoC’s SLOs', 'pt-BR': 'Os SLOs da PoC', es: 'Los SLO de la PoC' },
  'prt.title.builtWorkflows': { en: 'Workflow runs', 'pt-BR': 'Execuções dos workflows', es: 'Ejecuciones de los workflows' },
  'prt.what.builtDashboard': {
    en: 'A dashboard the PoC created with the PoC Builder, live on the environment.',
    'pt-BR': 'Um dashboard que a PoC criou com o PoC Builder, ao vivo no ambiente.',
    es: 'Un dashboard que la PoC creó con el PoC Builder, en vivo en el entorno.',
  },
  'prt.what.builtSlos': {
    en: 'The SLO app: each SLO the PoC created, with its status and error budget.',
    'pt-BR': 'O app de SLOs: cada SLO que a PoC criou, com o estado e o orçamento de erro.',
    es: 'La app de SLO: cada SLO que creó la PoC, con su estado y su presupuesto de error.',
  },
  'prt.what.builtWorkflows': {
    en: 'The Workflows app: the runs of the workflows saved during the PoC.',
    'pt-BR': 'O app Workflows: as execuções dos workflows salvos durante a PoC.',
    es: 'La app Workflows: las ejecuciones de los workflows guardados durante la PoC.',
  },
  'prt.headline.builtDashboard': { en: 'What the PoC built, in use', 'pt-BR': 'O que a PoC construiu, em uso', es: 'Lo que construyó la PoC, en uso' },
  'prt.headline.builtSlos': { en: 'Reliability agreed as a number', 'pt-BR': 'Confiabilidade combinada em número', es: 'Confiabilidad acordada en un número' },
  'prt.headline.builtWorkflows': { en: 'Automation that already runs', 'pt-BR': 'Automação que já roda', es: 'Automatización que ya funciona' },
  'prt.why.builtDashboard': {
    en: 'The “{name}” dashboard, created by the PoC Builder on {date}: the PoC’s own view, on the platform.',
    'pt-BR': 'O dashboard “{name}”, criado pelo PoC Builder em {date}: a visão da própria PoC, na plataforma.',
    es: 'El dashboard “{name}”, creado por el PoC Builder el {date}: la vista de la propia PoC, en la plataforma.',
  },
  'prt.why.builtSlos': {
    en: '{count} SLOs the PoC created, evaluated by the platform’s SLO app.',
    'pt-BR': '{count} SLOs que a PoC criou, avaliados pelo app de SLOs da plataforma.',
    es: '{count} SLO que creó la PoC, evaluados por la app de SLO de la plataforma.',
  },
  'prt.why.builtWorkflows': {
    en: 'The runs of the workflows the PoC Builder handed to Workflows (triage, weekly summary, forecasts), once they were saved there.',
    'pt-BR': 'As execuções dos workflows que o PoC Builder entregou ao Workflows (triagem, resumo semanal, previsões), depois de salvos lá.',
    es: 'Las ejecuciones de los workflows que el PoC Builder entregó a Workflows (triaje, resumen semanal, pronósticos), una vez guardados allí.',
  },
  'prt.biz.problem': {
    en: 'One problem, its cause and its impact in one place: less time in war rooms.',
    'pt-BR': 'Um problema, a causa e o impacto num só lugar: menos tempo em sala de guerra.',
    es: 'Un problema, su causa y su impacto en un solo lugar: menos tiempo en salas de crisis.',
  },
  'prt.biz.rootCause': {
    en: 'The team that owns the fix sees it first, so the answer comes sooner.',
    'pt-BR': 'O time que cuida da correção vê primeiro, e a resposta chega mais cedo.',
    es: 'El equipo que se encarga de la corrección lo ve primero, y la respuesta llega antes.',
  },
  'prt.biz.frontend': {
    en: 'What customers feel, measured: the experience that drives revenue and loyalty.',
    'pt-BR': 'O que os clientes sentem, medido: a experiência que move receita e fidelidade.',
    es: 'Lo que sienten los clientes, medido: la experiencia que mueve ingresos y fidelidad.',
  },
  'prt.biz.k8s': {
    en: 'Capacity reserved where it is used: fewer outages and less spend on idle room.',
    'pt-BR': 'Capacidade reservada onde é usada: menos quedas e menos gasto com espaço ocioso.',
    es: 'Capacidad reservada donde se usa: menos caídas y menos gasto en espacio ocioso.',
  },
  'prt.biz.failing': {
    en: 'Effort goes to the service that fails beyond its traffic, not to the loudest one.',
    'pt-BR': 'O esforço vai para o serviço que falha além do tráfego, não para o mais barulhento.',
    es: 'El esfuerzo va al servicio que falla más allá de su tráfico, no al más ruidoso.',
  },
  'prt.biz.failed': {
    en: 'Every failed request a user met, traced to the call behind it.',
    'pt-BR': 'Cada requisição com falha que um usuário encontrou, ligada à chamada por trás dela.',
    es: 'Cada solicitud fallida que encontró un usuario, ligada a la llamada detrás de ella.',
  },
  'prt.biz.logs': {
    en: 'The errors that matter, apart from the noise: teams act on the right lines.',
    'pt-BR': 'Os erros que importam, separados do ruído: os times agem nas linhas certas.',
    es: 'Los errores que importan, separados del ruido: los equipos actúan sobre las líneas correctas.',
  },
  'prt.biz.smartscape': {
    en: 'A live map of what depends on what: change with less risk.',
    'pt-BR': 'Um mapa vivo do que depende do quê: mudar com menos risco.',
    es: 'Un mapa vivo de qué depende de qué: cambiar con menos riesgo.',
  },
  'prt.biz.vulns': {
    en: 'Fix first what is exposed and running: less risk for the same effort.',
    'pt-BR': 'Corrigir primeiro o que está exposto e rodando: menos risco com o mesmo esforço.',
    es: 'Corregir primero lo que está expuesto y en ejecución: menos riesgo con el mismo esfuerzo.',
  },
  'prt.biz.host': {
    en: 'Capacity where it is needed: fewer slowdowns and room to consolidate.',
    'pt-BR': 'Capacidade onde é preciso: menos lentidão e espaço para consolidar.',
    es: 'Capacidad donde hace falta: menos lentitud y espacio para consolidar.',
  },
  'prt.biz.builtDashboard': {
    en: 'The PoC leaves a view your teams keep using after the PoC.',
    'pt-BR': 'A PoC deixa uma visão que os seus times seguem usando depois dela.',
    es: 'La PoC deja una vista que sus equipos siguen usando después de ella.',
  },
  'prt.biz.builtSlos': {
    en: 'Reliability as an agreed number the business can follow every week.',
    'pt-BR': 'Confiabilidade como um número combinado que o negócio acompanha toda semana.',
    es: 'Confiabilidad como un número acordado que el negocio sigue cada semana.',
  },
  'prt.biz.builtWorkflows': {
    en: 'Routine work done by the platform: people free for what needs them.',
    'pt-BR': 'O trabalho de rotina feito pela plataforma: as pessoas livres para o que precisa delas.',
    es: 'El trabajo de rutina hecho por la plataforma: las personas libres para lo que las necesita.',
  },
  'prt.biz.custom': {
    en: 'A screen chosen for what matters most to this customer.',
    'pt-BR': 'Uma tela escolhida pelo que mais importa para este cliente.',
    es: 'Una pantalla elegida por lo que más importa a este cliente.',
  },
} as const satisfies Record<string, Entry>;
