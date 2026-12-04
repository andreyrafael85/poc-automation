import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.5 (proposal v10, items 3 and 5): the PoC Builder's kits in a modal window, and the SRE Agent kit.
 * Merged in `strings.ts`; every entry carries en, pt-BR and es.
 */
export const v395bStrings = {
  // ------------------------------------------------------------------ item 3: a kit in a window over its feature's page
  'builder.modal.close': { en: 'Close', 'pt-BR': 'Fechar', es: 'Cerrar' },
  'builder.modal.prev': { en: 'Previous kit', 'pt-BR': 'Kit anterior', es: 'Kit anterior' },
  'builder.modal.prevName': { en: 'Previous kit: {name}', 'pt-BR': 'Kit anterior: {name}', es: 'Kit anterior: {name}' },

  // ------------------------------------------------------------------ item 5: the SRE Agent kit (Workflows)
  'sre.kit.title': { en: 'SRE Agent', 'pt-BR': 'Agente SRE', es: 'Agente SRE' },
  'sre.kit.why': {
    en: 'As soon as a problem opens, Dynatrace Intelligence’s incident agent investigates it and writes its reading on the problem.',
    'pt-BR': 'Assim que um problema abre, o agente de incidentes da Dynatrace Intelligence investiga e escreve a leitura no próprio problema.',
    es: 'En cuanto se abre un problema, el agente de incidentes de Dynatrace Intelligence lo investiga y escribe su lectura en el propio problema.',
  },
  'sre.kit.product': { en: 'Workflow · Run agent · action PoC Automation · Triage', 'pt-BR': 'Workflow · Run agent · ação PoC Automation · Triage', es: 'Workflow · Run agent · acción PoC Automation · Triage' },
  'sre.kit.cost': {
    en: 'About 0.3 GB per problem for the triage (lab), plus the agent’s own reads',
    'pt-BR': 'Cerca de 0,3 GB por problema na triagem (laboratório), mais as leituras do próprio agente',
    es: 'Cerca de 0,3 GB por problema en el triaje (laboratorio), más las lecturas del propio agente',
  },
  'sre.pre.agentic': { en: 'Agentic AI on the environment', 'pt-BR': 'IA agêntica no ambiente', es: 'IA agéntica en el entorno' },
  'sre.kit.heading': { en: 'SRE Agent: an AI investigation as soon as a problem opens', 'pt-BR': 'Agente SRE: uma investigação por IA assim que um problema abre', es: 'Agente SRE: una investigación por IA en cuanto se abre un problema' },
  'sre.kit.what': {
    en: 'A workflow for analysed problems that are not duplicates and have a root cause. It notes on the problem that the investigation started, runs the PoC triage (the root cause, the error logs and the callers), hands that context to Dynatrace Intelligence’s incident agent, and writes the agent’s reading back on the problem. The app builds it and opens it in the Workflows app, where you save it; it runs as the service user saved in Settings → Automation (without one, as whoever saves it).',
    'pt-BR': 'Um workflow para os problemas já analisados, não duplicados e com causa raiz. Ele anota no problema que a investigação começou, roda a triagem da PoC (a causa raiz, os logs de erro e quem chama o serviço), entrega esse contexto ao agente de incidentes da Dynatrace Intelligence e escreve a leitura do agente no próprio problema. O app monta o fluxo e o abre no app Workflows, onde você o salva; ele roda como o usuário de serviço salvo em Configurações → Automação (sem um, como quem o salva).',
    es: 'Un workflow para los problemas ya analizados, no duplicados y con causa raíz. Anota en el problema que la investigación comenzó, ejecuta el triaje de la PoC (la causa raíz, los logs de error y quién llama al servicio), entrega ese contexto al agente de incidentes de Dynatrace Intelligence y escribe la lectura del agente en el propio problema. La app arma el flujo y lo abre en la app Workflows, donde usted lo guarda; se ejecuta como el usuario de servicio guardado en Configuración → Automatización (sin uno, como quien lo guarda).',
  },
  'sre.kit.step1': {
    en: 'Trigger: a Dynatrace Intelligence problem, analysed, not a duplicate and with a root cause.',
    'pt-BR': 'Gatilho: um problema da Dynatrace Intelligence, com a análise pronta, não duplicado e com causa raiz.',
    es: 'Disparador: un problema de Dynatrace Intelligence, ya analizado, no duplicado y con causa raíz.',
  },
  'sre.kit.step2': {
    en: 'The problem gets a note “SRE Agent — investigation started”, and the PoC triage gathers its context.',
    'pt-BR': 'O problema recebe a anotação “Agente SRE — investigação iniciada” e a triagem da PoC junta o contexto.',
    es: 'El problema recibe la anotación “Agente SRE — investigación iniciada” y el triaje de la PoC reúne el contexto.',
  },
  'sre.kit.step3': {
    en: 'Run agent: the incident agent starts from the triage, in the screen’s language, and gives the kind of problem, the severity, the probable cause, the impact and the next step.',
    'pt-BR': 'Run agent: o agente de incidentes parte da triagem, no idioma da tela, e traz o tipo de problema, a severidade, a causa provável, o impacto e o próximo passo.',
    es: 'Run agent: el agente de incidentes parte del triaje, en el idioma de la pantalla, y entrega el tipo de problema, la severidad, la causa probable, el impacto y el siguiente paso.',
  },
  'sre.kit.step4': {
    en: 'The reading is written on the problem (and e-mailed when you give addresses); when the agent gives none, the note says why.',
    'pt-BR': 'A leitura fica anotada no problema (e vai por e-mail quando você informa endereços); quando o agente não traz leitura, a anotação diz o motivo.',
    es: 'La lectura queda anotada en el problema (y va por correo cuando usted indica direcciones); cuando el agente no entrega lectura, la anotación dice el motivo.',
  },
  'sre.kit.needs.title': { en: 'What the workflow needs to run', 'pt-BR': 'O que o workflow precisa para rodar', es: 'Lo que el workflow necesita para ejecutarse' },
  'sre.kit.needs.body': {
    en: 'Dynatrace Intelligence’s agentic AI and generative AI (Dynatrace Assist) turned on for this environment, and a workflow actor allowed to run agents: the IAM permission ai:operator:execute on the service user that runs it (or, without one, on whoever saves it). It is the actor’s permission, not one of this app.',
    'pt-BR': 'A IA agêntica e a IA generativa (Dynatrace Assist) da Dynatrace Intelligence ativadas neste ambiente, e um ator do workflow com permissão para rodar agentes: a permissão de IAM ai:operator:execute no usuário de serviço que o roda (ou, sem um, em quem o salva). É uma permissão do ator, não deste app.',
    es: 'La IA agéntica y la IA generativa (Dynatrace Assist) de Dynatrace Intelligence activadas en este entorno, y un actor del workflow con permiso para ejecutar agentes: el permiso de IAM ai:operator:execute en el usuario de servicio que lo ejecuta (o, sin uno, en quien lo guarda). Es un permiso del actor, no de esta app.',
  },
  'sre.kit.to': { en: 'Also e-mail the reading to (optional, separated by commas)', 'pt-BR': 'Enviar a leitura também por e-mail para (opcional, separados por vírgula)', es: 'Enviar la lectura también por correo a (opcional, separados por comas)' },
  'sre.kit.noMail': { en: 'No address: the reading stays on the problem only.', 'pt-BR': 'Sem endereço: a leitura fica só no problema.', es: 'Sin dirección: la lectura queda solo en el problema.' },
  'sre.kit.withMail': { en: 'The reading goes on the problem and to these addresses.', 'pt-BR': 'A leitura fica no problema e vai para estes endereços.', es: 'La lectura queda en el problema y va a estas direcciones.' },
  'sre.kit.opened': {
    en: 'The Workflows app opened the SRE Agent with its trigger on. Save it there; the next analysed problem with a root cause starts it.',
    'pt-BR': 'O app Workflows abriu o Agente SRE com o gatilho ligado. Salve por lá; o próximo problema analisado com causa raiz já o inicia.',
    es: 'La app Workflows abrió el Agente SRE con su disparador activo. Guárdelo allí; el próximo problema analizado con causa raíz lo inicia.',
  },

  // ------------------------------------------------------------------ the SRE Agent workflow, in the screen's language
  'sre.wf.name': { en: 'PoC SRE Agent — {customer}', 'pt-BR': 'Agente SRE da PoC — {customer}', es: 'Agente SRE de la PoC — {customer}' },
  'sre.wf.description': {
    en: 'From PoC Automation: on an analysed problem with a root cause, the PoC triage and Dynatrace Intelligence’s incident agent investigate it and the reading is written on the problem.',
    'pt-BR': 'Do PoC Automation: num problema analisado e com causa raiz, a triagem da PoC e o agente de incidentes da Dynatrace Intelligence investigam e a leitura fica anotada no problema.',
    es: 'De PoC Automation: ante un problema analizado y con causa raíz, el triaje de la PoC y el agente de incidentes de Dynatrace Intelligence lo investigan y la lectura queda anotada en el problema.',
  },
  'sre.wf.startName': { en: 'SRE Agent — investigation started', 'pt-BR': 'Agente SRE — investigação iniciada', es: 'Agente SRE — investigación iniciada' },
  'sre.wf.startDescription': {
    en: 'The PoC triage is gathering the root cause, the error logs and the callers; Dynatrace Intelligence’s incident agent investigates next.',
    'pt-BR': 'A triagem da PoC está juntando a causa raiz, os logs de erro e quem chama o serviço; em seguida o agente de incidentes da Dynatrace Intelligence investiga.',
    es: 'El triaje de la PoC está reuniendo la causa raíz, los logs de error y quién llama al servicio; luego investiga el agente de incidentes de Dynatrace Intelligence.',
  },
  'sre.wf.startTask': { en: 'Note on the problem that the investigation started', 'pt-BR': 'Anotar no problema que a investigação começou', es: 'Anotar en el problema que la investigación comenzó' },
  'sre.wf.agentTask': {
    en: 'Dynatrace Intelligence’s incident agent investigates, starting from the triage',
    'pt-BR': 'O agente de incidentes da Dynatrace Intelligence investiga, a partir da triagem',
    es: 'El agente de incidentes de Dynatrace Intelligence investiga, a partir del triaje',
  },
  'sre.wf.prompt': {
    en: 'Run a root cause analysis of problem {problem}. The PoC triage below already gathered the root cause, the error logs around the incident and who calls the affected service: use it as your starting point and do not repeat the queries it already answered. Say what kind of problem it is and whether it needs attention (flag synthetic or test noise as such), and confirm the severity, the probable cause, the impact and the first next step. Answer in English, in short Markdown bullet points, with no emoji, and add no note about language support.',
    'pt-BR': 'Faça uma análise de causa raiz do problema {problem}. A triagem da PoC abaixo já juntou a causa raiz, os logs de erro em volta do incidente e quem chama o serviço afetado: use-a como ponto de partida e não repita as consultas que ela já respondeu. Diga que tipo de problema é e se ele precisa de atenção (indique ruído sintético ou de teste como tal) e confirme a severidade, a causa provável, o impacto e o primeiro próximo passo. Responda em português do Brasil, em tópicos curtos de Markdown, sem emoji, e não acrescente observações sobre suporte a idiomas.',
    es: 'Realice un análisis de causa raíz del problema {problem}. El triaje de la PoC de abajo ya reunió la causa raíz, los logs de error alrededor del incidente y quién llama al servicio afectado: úselo como punto de partida y no repita las consultas que ya respondió. Diga qué tipo de problema es y si necesita atención (indique el ruido sintético o de prueba como tal) y confirme la severidad, la causa probable, el impacto y el primer paso siguiente. Responda en español, en viñetas cortas de Markdown, sin emoji, y no agregue observaciones sobre el soporte de idiomas.',
  },
  'sre.wf.resultName': { en: 'SRE Agent — root cause analysis', 'pt-BR': 'Agente SRE — análise de causa raiz', es: 'Agente SRE — análisis de causa raíz' },
  'sre.wf.resultTask': { en: 'Write the agent’s reading on the problem', 'pt-BR': 'Anotar a leitura do agente no problema', es: 'Anotar la lectura del agente en el problema' },
  'sre.wf.failureName': { en: 'SRE Agent — no reading this time', 'pt-BR': 'Agente SRE — sem leitura desta vez', es: 'Agente SRE — sin lectura esta vez' },
  'sre.wf.failureDescription': {
    en: 'The incident agent gave no analysis for this problem this time — for example a platform limit (such as its tool-call limit) or a permission of the workflow’s actor. The workflow’s run shows what the PoC triage found.',
    'pt-BR': 'Desta vez o agente de incidentes não trouxe uma análise para este problema — por exemplo, por um limite da plataforma (como o de chamadas de ferramentas) ou por uma permissão do ator do workflow. A execução do workflow mostra o que a triagem da PoC encontrou.',
    es: 'Esta vez el agente de incidentes no entregó un análisis para este problema — por ejemplo, por un límite de la plataforma (como el de llamadas a herramientas) o por un permiso del actor del workflow. La ejecución del workflow muestra lo que encontró el triaje de la PoC.',
  },
  'sre.wf.failureTask': { en: 'Note on the problem that the agent gave no reading', 'pt-BR': 'Anotar no problema que o agente não trouxe leitura', es: 'Anotar en el problema que el agente no entregó lectura' },
  'sre.wf.subject': { en: 'SRE Agent', 'pt-BR': 'Agente SRE', es: 'Agente SRE' },
  'sre.wf.heading': { en: '### SRE Agent — root cause analysis', 'pt-BR': '### Agente SRE — análise de causa raiz', es: '### Agente SRE — análisis de causa raíz' },
} as const satisfies Record<string, Entry>;
