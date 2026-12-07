import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.8: the daily problem-impact report (the owner's workflow, validated on the lab on 2026-12-06 and
 * built as a PoC Builder kit). Merged in `strings.ts`; every entry carries en, pt-BR and es. The `imp.wf.*` and `imp.mail.*`
 * texts go into the workflow (its names, the SRE Agent's instruction, the e-mail's and the dashboard's Markdown); their
 * `{placeholders}` are filled there, by the workflow's own script or by Jinja.
 */
const raw = {
  // ---- The kit ----
  'imp.kit.title': { en: 'Daily problem impact report', 'pt-BR': 'Relatório diário de impacto dos problemas', es: 'Informe diario de impacto de los problemas' },
  'imp.kit.product': { en: 'Workflow · Run agent (SRE Agent) · PDF · Dashboards', 'pt-BR': 'Workflow · Run agent (Agente SRE) · PDF · Dashboards', es: 'Workflow · Run agent (Agente SRE) · PDF · Dashboards' },
  'imp.kit.why': {
    en: 'Every morning: the problems that reached the most users and entities in the last 24 hours, the SRE Agent’s tested hypotheses, how to fix them and who acts.',
    'pt-BR': 'Toda manhã: os problemas que mais alcançaram usuários e entidades nas últimas 24 horas, as hipóteses testadas pelo Agente SRE, como corrigir e quem age.',
    es: 'Cada mañana: los problemas que más alcanzaron usuarios y entidades en las últimas 24 horas, las hipótesis probadas por el Agente SRE, cómo corregirlos y quién actúa.',
  },
  'imp.kit.cost': {
    en: 'About 0.3 GB a day of problem reads (lab), plus up to five SRE Agent analyses',
    'pt-BR': 'Cerca de 0,3 GB por dia de leitura de problemas (laboratório), mais até cinco análises do Agente SRE',
    es: 'Cerca de 0,3 GB por día de lectura de problemas (laboratorio), más hasta cinco análisis del Agente SRE',
  },
  'imp.kit.heading': {
    en: 'Problem impact: what reached the most people yesterday, why, and who fixes it',
    'pt-BR': 'Impacto dos problemas: o que mais alcançou pessoas ontem, por quê e quem corrige',
    es: 'Impacto de los problemas: lo que más alcanzó a las personas ayer, por qué y quién lo corrige',
  },
  'imp.kit.what': {
    en: 'A daily workflow over the problems Dynatrace Intelligence opened in the last 24 hours. It groups the same kind of problem on the same entity, ranks the groups by the users and entities they reached, asks the platform’s SRE Agent to test competing hypotheses and suggest fixes for the top five, writes the report as a PDF, keeps a dashboard with it and e-mails who acts on what, with the PDF’s link. The app builds it and opens it in the Workflows app, where you save it; it runs as the service user saved in Settings → Automation (without one, as whoever saves it).',
    'pt-BR': 'Um workflow diário sobre os problemas que a Dynatrace Intelligence abriu nas últimas 24 horas. Ele junta o mesmo tipo de problema na mesma entidade, ordena os grupos pelos usuários e entidades alcançados, pede ao Agente SRE da plataforma que teste hipóteses concorrentes e sugira correções para os cinco primeiros, escreve o relatório em PDF, mantém um dashboard com ele e envia por e-mail quem age em quê, com o link do PDF. O app monta o fluxo e o abre no app Workflows, onde você o salva; ele roda como o usuário de serviço salvo em Configurações → Automação (sem um, como quem o salva).',
    es: 'Un workflow diario sobre los problemas que Dynatrace Intelligence abrió en las últimas 24 horas. Agrupa el mismo tipo de problema en la misma entidad, ordena los grupos por los usuarios y entidades alcanzados, pide al Agente SRE de la plataforma que pruebe hipótesis competidoras y sugiera correcciones para los cinco primeros, escribe el informe en PDF, mantiene un dashboard con él y envía por correo quién actúa en qué, con el enlace del PDF. La app arma el flujo y lo abre en la app Workflows, donde usted lo guarda; se ejecuta como el usuario de servicio guardado en Configuración → Automatización (sin uno, como quien lo guarda).',
  },
  'imp.kit.step1': {
    en: 'Every day at 08:00 ({timezone}) it reads the problems that started in the last 24 hours, one record per problem, duplicates out.',
    'pt-BR': 'Todo dia às 08:00 ({timezone}) ele lê os problemas que começaram nas últimas 24 horas, um registro por problema, sem duplicados.',
    es: 'Cada día a las 08:00 ({timezone}) lee los problemas que comenzaron en las últimas 24 horas, un registro por problema, sin duplicados.',
  },
  'imp.kit.step2': {
    en: 'For each of the five groups with most impact, the SRE Agent tests three to five hypotheses with its own queries, keeps a root cause and suggests up to three fixes. Each answer names its problem, so it lands on the right group.',
    'pt-BR': 'Para cada um dos cinco grupos de maior impacto, o Agente SRE testa de três a cinco hipóteses com as próprias consultas, fica com uma causa raiz e sugere até três correções. Cada resposta traz o seu problema, então cai no grupo certo.',
    es: 'Para cada uno de los cinco grupos de mayor impacto, el Agente SRE prueba de tres a cinco hipótesis con sus propias consultas, se queda con una causa raíz y sugiere hasta tres correcciones. Cada respuesta nombra su problema, así que llega al grupo correcto.',
  },
  'imp.kit.step3': {
    en: 'The report writes the PDF (the figures, the hours, what to fix and by whom, and the hypotheses tested), refreshes the dashboard and e-mails the figures and who acts on what, with the first step and the PDF’s and the dashboard’s links (Dynatrace’s e-mail takes no attachment). A day with no problem sends nothing.',
    'pt-BR': 'O relatório escreve o PDF (os números, as horas, o que corrigir e por quem, e as hipóteses testadas), atualiza o dashboard e envia por e-mail os números e quem age em quê, com o primeiro passo e os links do PDF e do dashboard (o e-mail do Dynatrace não leva anexo). Um dia sem problemas não envia nada.',
    es: 'El informe escribe el PDF (las cifras, las horas, qué corregir y quién, y las hipótesis probadas), actualiza el dashboard y envía por correo las cifras y quién actúa en qué, con el primer paso y los enlaces del PDF y del dashboard (el correo de Dynatrace no lleva adjuntos). Un día sin problemas no envía nada.',
  },
  'imp.kit.step4': {
    en: 'Open it in Workflows, check the recipients and save it. To see the report right away, run it once with Run.',
    'pt-BR': 'Abra no Workflows, confira os destinatários e salve. Para ver o relatório na hora, rode uma vez com Run.',
    es: 'Ábralo en Workflows, revise los destinatarios y guárdelo. Para ver el informe enseguida, ejecútelo una vez con Run.',
  },
  'imp.kit.needs.title': { en: 'What the workflow’s actor needs', 'pt-BR': 'O que o ator do workflow precisa', es: 'Lo que necesita el actor del workflow' },
  'imp.kit.needs.body': {
    en: 'The SRE Agent’s permissions shown in Settings → Automation (ai:operator:execute, the reads and email:emails:send), and these IAM permissions too — the actor’s, not this app’s: reading the workflow’s own results, the dashboard and the PDF, and the spans the agent reads.',
    'pt-BR': 'As permissões do Agente SRE mostradas em Configurações → Automação (ai:operator:execute, as leituras e email:emails:send) e também estas permissões de IAM — do ator, não deste app: ler os resultados do próprio workflow, o dashboard e o PDF, e os spans que o agente lê.',
    es: 'Los permisos del Agente SRE que se muestran en Configuración → Automatización (ai:operator:execute, las lecturas y email:emails:send) y también estos permisos de IAM — del actor, no de esta app: leer los resultados del propio workflow, el dashboard y el PDF, y los spans que lee el agente.',
  },
  'imp.kit.dashboard': {
    en: 'Keep a “Problem impact report” dashboard, refreshed on every run (written by the workflow; remove it in Dashboards)',
    'pt-BR': 'Manter um dashboard “Relatório de impacto dos problemas”, atualizado a cada execução (escrito pelo workflow; remova-o em Dashboards)',
    es: 'Mantener un dashboard “Informe de impacto de los problemas”, actualizado en cada ejecución (escrito por el workflow; elimínelo en Dashboards)',
  },
  'imp.kit.pdf': {
    en: 'Write the report as a PDF, refreshed on every run and linked from the e-mail (written by the workflow as a document)',
    'pt-BR': 'Escrever o relatório em PDF, atualizado a cada execução e com link no e-mail (escrito pelo workflow como um documento)',
    es: 'Escribir el informe en PDF, actualizado en cada ejecución y enlazado desde el correo (escrito por el workflow como un documento)',
  },
  // 3.9.8 (the owner, 2026-12-06: the dashboard "no padrão do PoC Builder … com markdown com as cores e a logo cliente").
  'imp.kit.look': {
    en: 'The dashboard looks like the PoC Builder’s: the customer’s logo in its corner, its header and the SRE Agent’s banner in the customer’s brand colour (Settings), fixed when the workflow is saved — after a change, open the kit again and save. The PDF carries the Dynatrace logo.',
    'pt-BR': 'O dashboard segue o padrão do PoC Builder: a logo do cliente no canto, o cabeçalho e a faixa do Agente SRE na cor da marca do cliente (Configurações), fixadas quando o workflow é salvo — depois de uma mudança, abra o kit de novo e salve. O PDF leva a logo da Dynatrace.',
    es: 'El dashboard sigue el estándar del PoC Builder: el logo del cliente en la esquina, el encabezado y la franja del Agente SRE en el color de marca del cliente (Configuración), fijados cuando se guarda el workflow — tras un cambio, abra el kit de nuevo y guarde. El PDF lleva el logo de Dynatrace.',
  },
  'imp.kit.lookNoLogo': {
    en: 'The dashboard looks like the PoC Builder’s: its header and the SRE Agent’s banner in the customer’s brand colour (Settings), fixed when the workflow is saved. No customer logo is set (Settings → Customer, and the PoC Builder’s logo option). The PDF carries the Dynatrace logo.',
    'pt-BR': 'O dashboard segue o padrão do PoC Builder: o cabeçalho e a faixa do Agente SRE na cor da marca do cliente (Configurações), fixadas quando o workflow é salvo. Não há logo do cliente (Configurações → Cliente, e a opção de logo do PoC Builder). O PDF leva a logo da Dynatrace.',
    es: 'El dashboard sigue el estándar del PoC Builder: el encabezado y la franja del Agente SRE en el color de marca del cliente (Configuración), fijados cuando se guarda el workflow. No hay logo del cliente (Configuración → Cliente, y la opción de logo del PoC Builder). El PDF lleva el logo de Dynatrace.',
  },
  'imp.kit.lookLogoLarge': {
    en: 'The dashboard looks like the PoC Builder’s, in the customer’s brand colour (Settings); the customer’s logo is too large to travel inside the workflow, so its dashboard shows none — a smaller logo in Settings brings it. The PDF carries the Dynatrace logo.',
    'pt-BR': 'O dashboard segue o padrão do PoC Builder, na cor da marca do cliente (Configurações); a logo do cliente é grande demais para ir dentro do workflow, então o dashboard fica sem ela — uma logo menor em Configurações resolve. O PDF leva a logo da Dynatrace.',
    es: 'El dashboard sigue el estándar del PoC Builder, en el color de marca del cliente (Configuración); el logo del cliente es demasiado grande para ir dentro del workflow, así que el dashboard queda sin él — un logo más pequeño en Configuración lo trae. El PDF lleva el logo de Dynatrace.',
  },
  'imp.kit.private': {
    en: 'Not shared: the PDF and the dashboard stay private to the workflow’s actor, so the e-mail’s links open only for it.',
    'pt-BR': 'Sem compartilhar: o PDF e o dashboard ficam privados do ator do workflow, então os links do e-mail só abrem para ele.',
    es: 'Sin compartir: el PDF y el dashboard quedan privados para el actor del workflow, así que los enlaces del correo solo se abren para él.',
  },
  'imp.kit.impacts': {
    en: 'User impacts add up each problem’s affected users: a person reached by two problems counts twice. Each group also shows its largest single impact.',
    'pt-BR': 'Impactos em usuários somam os usuários afetados de cada problema: uma pessoa alcançada por dois problemas conta duas vezes. Cada grupo mostra também o seu maior impacto isolado.',
    es: 'Los impactos en usuarios suman los usuarios afectados de cada problema: una persona alcanzada por dos problemas cuenta dos veces. Cada grupo muestra también su mayor impacto aislado.',
  },
  'imp.kit.invalid': {
    en: 'Correct or remove before going on — not an e-mail address: {list}',
    'pt-BR': 'Corrija ou remova para continuar — não é um e-mail: {list}',
    es: 'Corrija o quite para continuar — no es un e-mail: {list}',
  },
  'imp.kit.noTo': {
    en: 'Give at least one e-mail address to send the report to.',
    'pt-BR': 'Informe ao menos um e-mail para receber o relatório.',
    es: 'Indique al menos un e-mail para recibir el informe.',
  },
  'imp.kit.opened': {
    en: 'The Workflows app opened with the report, its schedule on. Save it there; to see the first report now, run it once with Run. If Workflows did not open with the report filled in, use “Download (.json)” and import the file there.',
    'pt-BR': 'O app Workflows abriu com o relatório e o agendamento ligado. Salve-o lá; para ver o primeiro relatório agora, rode uma vez com Run. Se o Workflows não abriu com o relatório preenchido, use “Baixar (.json)” e importe o arquivo lá.',
    es: 'La app Workflows se abrió con el informe y su programación activa. Guárdelo allí; para ver el primer informe ahora, ejecútelo una vez con Run. Si Workflows no se abrió con el informe completo, use “Descargar (.json)” e importe el archivo allí.',
  },

  // ---- The workflow ----
  'imp.wf.name': { en: 'Problem impact · daily report · {customer}', 'pt-BR': 'Impacto dos problemas · relatório diário · {customer}', es: 'Impacto de los problemas · informe diario · {customer}' },
  'imp.wf.description': {
    en: 'Every day: ranks the Dynatrace Intelligence problems of the last 24 hours that reached the most users and entities, asks the SRE Agent to test hypotheses and suggest fixes for the top five groups, writes the PDF report, refreshes its dashboard and e-mails who acts on what, from the PoC Builder of PoC Automation.',
    'pt-BR': 'Todo dia: ordena os problemas da Dynatrace Intelligence das últimas 24 horas que mais alcançaram usuários e entidades, pede ao Agente SRE que teste hipóteses e sugira correções para os cinco primeiros grupos, escreve o relatório em PDF, atualiza o dashboard e envia por e-mail quem age em quê, a partir do PoC Builder do PoC Automation.',
    es: 'Cada día: ordena los problemas de Dynatrace Intelligence de las últimas 24 horas que más alcanzaron usuarios y entidades, pide al Agente SRE que pruebe hipótesis y sugiera correcciones para los cinco primeros grupos, escribe el informe en PDF, actualiza el dashboard y envía por correo quién actúa en qué, desde el PoC Builder de PoC Automation.',
  },
  'imp.wf.selectTask': { en: 'Rank the problem groups of the last 24 hours', 'pt-BR': 'Ordenar os grupos de problemas das últimas 24 horas', es: 'Ordenar los grupos de problemas de las últimas 24 horas' },
  'imp.wf.analyzeTask': { en: 'SRE Agent: hypotheses, root cause and fixes for each top group', 'pt-BR': 'Agente SRE: hipóteses, causa raiz e correções de cada grupo principal', es: 'Agente SRE: hipótesis, causa raíz y correcciones de cada grupo principal' },
  'imp.wf.buildTask': { en: 'Write the PDF report, refresh its dashboard and write the e-mail', 'pt-BR': 'Escrever o relatório em PDF, atualizar o dashboard e escrever o e-mail', es: 'Escribir el informe en PDF, actualizar el dashboard y escribir el correo' },
  'imp.wf.sendTask': { en: 'E-mail the daily report', 'pt-BR': 'Enviar o relatório diário por e-mail', es: 'Enviar el informe diario por correo' },
  'imp.wf.dashboardName': { en: 'Problem impact report · {customer}', 'pt-BR': 'Relatório de impacto dos problemas · {customer}', es: 'Informe de impacto de los problemas · {customer}' },
  'imp.wf.pdfName': { en: 'Problem impact report · {customer} (PDF)', 'pt-BR': 'Relatório de impacto dos problemas · {customer} (PDF)', es: 'Informe de impacto de los problemas · {customer} (PDF)' },
  'imp.wf.noRoot': { en: 'not named by Dynatrace Intelligence', 'pt-BR': 'não nomeada pela Dynatrace Intelligence', es: 'no nombrada por Dynatrace Intelligence' },
  'imp.wf.prompt': {
    en: 'Problem {problem} (event.id {eventId}): “{name}” on {where}. It ran from {start} to {end}; use ABSOLUTE timeframes (ISO-8601 UTC) around that window. The same problem happened {occurrences} times in the last 24 hours, with {users} user impacts (up to {peak} in one problem) and up to {entities} entities. Affected entities: {affected}. Root-cause entity named by Dynatrace Intelligence: {root}.\n\nThis is a read-only analysis for a daily report. Use at most 15 tool calls and keep steps to write the answer.\n1. Establish what happened and when it started, with evidence.\n2. Raise 3 to 5 competing root-cause hypotheses (for example: a configuration or deployment change, a load increase, a slow dependency, a resource limit or saturation, a crash or restart loop, a code regression, infrastructure or network).\n3. Test each one with your own queries and give a verdict, confirmed, ruled out or inconclusive, with one line of evidence (numbers, entity names, times).\n4. State the root cause you keep and your confidence.\n5. Recommend 1 to 3 concrete fixes for this environment (name the workload, service, setting or value); say whether each is immediate or permanent, how to check it worked, and how to stop it from recurring.\n6. Name the team that must act. Owner registered in Dynatrace: {owners}. Team tags: {teams}. If an owner is registered, that team acts; if not, name the team role that owns the component holding the root cause, with the component’s name.\n\nAnswer with ONE fenced json block and nothing else, in the shape below. Put the problem id {problem} in “problem”. Keep the keys and the values listed with | (confidence, verdict, kind) exactly as written, in English; write every other value in English.',
    'pt-BR': 'Problema {problem} (event.id {eventId}): “{name}” em {where}. Ele durou de {start} a {end}; use períodos ABSOLUTOS (ISO-8601 UTC) em volta dessa janela. O mesmo problema aconteceu {occurrences} vezes nas últimas 24 horas, com {users} impactos em usuários (até {peak} num só problema) e até {entities} entidades. Entidades afetadas: {affected}. Entidade de causa raiz nomeada pela Dynatrace Intelligence: {root}.\n\nEsta é uma análise só de leitura para um relatório diário. Use no máximo 15 chamadas de ferramentas e guarde passos para escrever a resposta.\n1. Estabeleça o que aconteceu e quando começou, com evidências.\n2. Levante de 3 a 5 hipóteses concorrentes de causa raiz (por exemplo: uma mudança de configuração ou de deploy, um aumento de carga, uma dependência lenta, um limite ou saturação de recurso, um crash ou loop de reinício, uma regressão de código, infraestrutura ou rede).\n3. Teste cada uma com as suas próprias consultas e dê um veredito, confirmed, ruled out ou inconclusive, com uma linha de evidência (números, nomes de entidades, horários).\n4. Diga a causa raiz com que você fica e a sua confiança.\n5. Recomende de 1 a 3 correções concretas para este ambiente (nomeie o workload, o serviço, a configuração ou o valor); diga se cada uma é imediata ou permanente, como conferir que funcionou e como evitar que se repita.\n6. Nomeie a equipe que deve agir. Dono registrado no Dynatrace: {owners}. Tags de equipe: {teams}. Se houver um dono registrado, essa equipe age; se não, nomeie o papel da equipe dona do componente onde está a causa raiz, com o nome do componente.\n\nResponda com UM bloco json cercado e nada mais, no formato abaixo. Ponha o id do problema {problem} em “problem”. Mantenha as chaves e os valores listados com | (confidence, verdict, kind) exatamente como escritos, em inglês; escreva todos os outros valores em português do Brasil.',
    es: 'Problema {problem} (event.id {eventId}): “{name}” en {where}. Duró de {start} a {end}; use períodos ABSOLUTOS (ISO-8601 UTC) alrededor de esa ventana. El mismo problema ocurrió {occurrences} veces en las últimas 24 horas, con {users} impactos en usuarios (hasta {peak} en un solo problema) y hasta {entities} entidades. Entidades afectadas: {affected}. Entidad de causa raíz nombrada por Dynatrace Intelligence: {root}.\n\nEste es un análisis solo de lectura para un informe diario. Use como máximo 15 llamadas a herramientas y reserve pasos para escribir la respuesta.\n1. Establezca qué ocurrió y cuándo empezó, con evidencias.\n2. Plantee de 3 a 5 hipótesis competidoras de causa raíz (por ejemplo: un cambio de configuración o de despliegue, un aumento de carga, una dependencia lenta, un límite o saturación de recursos, un crash o bucle de reinicio, una regresión de código, infraestructura o red).\n3. Pruebe cada una con sus propias consultas y dé un veredicto, confirmed, ruled out o inconclusive, con una línea de evidencia (números, nombres de entidades, horarios).\n4. Indique la causa raíz con la que se queda y su confianza.\n5. Recomiende de 1 a 3 correcciones concretas para este entorno (nombre el workload, el servicio, la configuración o el valor); diga si cada una es inmediata o permanente, cómo verificar que funcionó y cómo evitar que se repita.\n6. Nombre el equipo que debe actuar. Responsable registrado en Dynatrace: {owners}. Etiquetas de equipo: {teams}. Si hay un responsable registrado, ese equipo actúa; si no, nombre el rol del equipo dueño del componente donde está la causa raíz, con el nombre del componente.\n\nResponda con UN bloque json delimitado y nada más, en el formato de abajo. Ponga el id del problema {problem} en “problem”. Mantenga las claves y los valores listados con | (confidence, verdict, kind) exactamente como están escritos, en inglés; escriba todos los demás valores en español.',
  },

  // ---- The e-mail and the dashboard (filled by the workflow's script) ----
  'imp.mail.headline': { en: '{problems} problems · {impacts} user impacts · {open} still open', 'pt-BR': '{problems} problemas · {impacts} impactos em usuários · {open} ainda abertos', es: '{problems} problemas · {impacts} impactos en usuarios · {open} aún abiertos' },
  'imp.mail.window': { en: '{from} → {to} UTC', 'pt-BR': '{from} → {to} UTC', es: '{from} → {to} UTC' },
  'imp.mail.same': { en: 'the same as the 24 hours before', 'pt-BR': 'igual às 24 horas anteriores', es: 'igual que las 24 horas anteriores' },
  'imp.mail.delta': { en: '{arrow} {n} against the 24 hours before', 'pt-BR': '{arrow} {n} em relação às 24 horas anteriores', es: '{arrow} {n} frente a las 24 horas anteriores' },
  'imp.mail.deltaPct': { en: '{arrow} {n} ({pct}%) against the 24 hours before', 'pt-BR': '{arrow} {n} ({pct}%) em relação às 24 horas anteriores', es: '{arrow} {n} ({pct}%) frente a las 24 horas anteriores' },
  'imp.mail.colWho': { en: 'Who acts', 'pt-BR': 'Quem age', es: 'Quién actúa' },
  'imp.mail.colProblem': { en: 'Problem', 'pt-BR': 'Problema', es: 'Problema' },
  'imp.mail.colImpacts': { en: 'User impacts', 'pt-BR': 'Impactos em usuários', es: 'Impactos en usuarios' },
  'imp.mail.colFirst': { en: 'First step', 'pt-BR': 'Primeiro passo', es: 'Primer paso' },
  'imp.mail.colHypothesis': { en: 'Hypothesis', 'pt-BR': 'Hipótese', es: 'Hipótesis' },
  'imp.mail.colVerdict': { en: 'Verdict', 'pt-BR': 'Veredito', es: 'Veredicto' },
  'imp.mail.colEvidence': { en: 'Evidence', 'pt-BR': 'Evidência', es: 'Evidencia' },
  'imp.mail.colName': { en: 'Name', 'pt-BR': 'Nome', es: 'Nombre' },
  'imp.mail.colCategory': { en: 'Category', 'pt-BR': 'Categoria', es: 'Categoría' },
  'imp.mail.colStatus': { en: 'Status', 'pt-BR': 'Situação', es: 'Estado' },
  'imp.mail.colEntities': { en: 'Entities', 'pt-BR': 'Entidades', es: 'Entidades' },
  'imp.mail.colEntity': { en: 'Entity', 'pt-BR': 'Entidade', es: 'Entidad' },
  'imp.mail.colStart': { en: 'Start', 'pt-BR': 'Início', es: 'Inicio' },
  'imp.mail.on': { en: '{name} on {where}', 'pt-BR': '{name} em {where}', es: '{name} en {where}' },
  'imp.mail.openInProblems': { en: 'Open {id} in Problems', 'pt-BR': 'Abrir {id} em Problems', es: 'Abrir {id} en Problems' },
  'imp.mail.openReport': { en: 'Open the full report', 'pt-BR': 'Abrir o relatório completo', es: 'Abrir el informe completo' },
  'imp.mail.dashboardFailed': {
    en: 'This time the report’s dashboard was not updated: {error}',
    'pt-BR': 'Desta vez o dashboard do relatório não foi atualizado: {error}',
    es: 'Esta vez el dashboard del informe no se actualizó: {error}',
  },
  'imp.mail.method': {
    en: 'Counts come from Dynatrace Intelligence problems (duplicates out, problems that started in the window). User impacts add up each problem’s affected users, so a person reached twice counts twice. Hypotheses, root causes and fixes come from the Dynatrace SRE Agent; who acts comes from Dynatrace ownership, then a team tag, then the SRE Agent.',
    'pt-BR': 'As contagens vêm dos problemas da Dynatrace Intelligence (sem duplicados, problemas que começaram na janela). Impactos em usuários somam os usuários afetados de cada problema, então uma pessoa alcançada duas vezes conta duas vezes. Hipóteses, causas raiz e correções vêm do Agente SRE da Dynatrace; quem age vem do ownership do Dynatrace, depois de uma tag de equipe, depois do Agente SRE.',
    es: 'Los conteos vienen de los problemas de Dynatrace Intelligence (sin duplicados, problemas que comenzaron en la ventana). Los impactos en usuarios suman los usuarios afectados de cada problema, así que una persona alcanzada dos veces cuenta dos veces. Hipótesis, causas raíz y correcciones vienen del Agente SRE de Dynatrace; quién actúa viene del ownership de Dynatrace, luego de una etiqueta de equipo, luego del Agente SRE.',
  },
  'imp.mail.subject': {
    en: 'Problem impact · {customer}: {problems} problems, {impacts} user impacts · first: {team}',
    'pt-BR': 'Impacto dos problemas · {customer}: {problems} problemas, {impacts} impactos em usuários · primeiro: {team}',
    es: 'Impacto de los problemas · {customer}: {problems} problemas, {impacts} impactos en usuarios · primero: {team}',
  },
  'imp.mail.shortened': {
    en: 'Shortened to fit the e-mail’s size; the full report is in the PDF and on the dashboard.',
    'pt-BR': 'Encurtado para caber no tamanho do e-mail; o relatório completo está no PDF e no dashboard.',
    es: 'Acortado para caber en el tamaño del correo; el informe completo está en el PDF y en el dashboard.',
  },
  'imp.mail.groupLine': {
    en: '{n}× · {users} user impacts (up to {peak} in one problem) · {entities} entities · analysed {id} ({start} UTC)',
    'pt-BR': '{n}× · {users} impactos em usuários (até {peak} num só problema) · {entities} entidades · analisado {id} ({start} UTC)',
    es: '{n}× · {users} impactos en usuarios (hasta {peak} en un solo problema) · {entities} entidades · analizado {id} ({start} UTC)',
  },
  'imp.mail.whoActs': { en: 'Who acts', 'pt-BR': 'Quem age', es: 'Quién actúa' },
  'imp.mail.notFinished': {
    en: 'This time the SRE Agent’s analysis did not finish for this group. Open {id} in Problems and ask the SRE Agent there.',
    'pt-BR': 'Desta vez a análise do Agente SRE não terminou para este grupo. Abra {id} em Problems e peça ao Agente SRE por lá.',
    es: 'Esta vez el análisis del Agente SRE no terminó para este grupo. Abra {id} en Problems y pídaselo al Agente SRE allí.',
  },
  'imp.mail.rootCause': { en: 'Root cause', 'pt-BR': 'Causa raiz', es: 'Causa raíz' },
  'imp.mail.confidenceOf': { en: '{c} confidence', 'pt-BR': 'confiança {c}', es: 'confianza {c}' },
  'imp.mail.howToFix': { en: 'How to fix', 'pt-BR': 'Como corrigir', es: 'Cómo corregir' },
  'imp.mail.check': { en: 'Check:', 'pt-BR': 'Conferir:', es: 'Verificar:' },
  'imp.mail.dashHeading': { en: 'Problem impact · last 24 hours', 'pt-BR': 'Impacto dos problemas · últimas 24 horas', es: 'Impacto de los problemas · últimas 24 horas' },
  'imp.mail.dashLead': {
    en: '{problems} problems in {groups} groups · the {analysed} with most impact analysed by the Dynatrace SRE Agent: {tested} hypotheses tested, {confirmed} confirmed by the data.',
    'pt-BR': '{problems} problemas em {groups} grupos · os {analysed} de maior impacto analisados pelo Agente SRE da Dynatrace: {tested} hipóteses testadas, {confirmed} confirmadas pelos dados.',
    es: '{problems} problemas en {groups} grupos · los {analysed} de mayor impacto analizados por el Agente SRE de Dynatrace: {tested} hipótesis probadas, {confirmed} confirmadas por los datos.',
  },
  'imp.mail.kpiProblems': { en: 'Problems', 'pt-BR': 'Problemas', es: 'Problemas' },
  'imp.mail.kpiImpacts': { en: 'User impacts', 'pt-BR': 'Impactos em usuários', es: 'Impactos en usuarios' },
  'imp.mail.kpiEntities': { en: 'Affected entities', 'pt-BR': 'Entidades afetadas', es: 'Entidades afectadas' },
  'imp.mail.kpiOpen': { en: 'Still open', 'pt-BR': 'Ainda abertos', es: 'Aún abiertos' },
  'imp.mail.chartPerHour': { en: 'Problems per hour, by category', 'pt-BR': 'Problemas por hora, por categoria', es: 'Problemas por hora, por categoría' },
  'imp.mail.chartCategory': { en: 'By category', 'pt-BR': 'Por categoria', es: 'Por categoría' },
  'imp.mail.chartImpactsPerHour': { en: 'User impacts per hour', 'pt-BR': 'Impactos em usuários por hora', es: 'Impactos en usuarios por hora' },
  'imp.mail.chartEntities': { en: 'Most affected entities', 'pt-BR': 'Entidades mais afetadas', es: 'Entidades más afectadas' },
  'imp.mail.foundHeading': { en: 'What the SRE Agent found', 'pt-BR': 'O que o Agente SRE encontrou', es: 'Lo que encontró el Agente SRE' },
  'imp.mail.foundLead': {
    en: 'For each group: who acts, the hypotheses tested against the data, the root cause kept and how to fix it.',
    'pt-BR': 'Para cada grupo: quem age, as hipóteses testadas contra os dados, a causa raiz escolhida e como corrigir.',
    es: 'Para cada grupo: quién actúa, las hipótesis probadas contra los datos, la causa raíz elegida y cómo corregirla.',
  },
  'imp.mail.tableAll': { en: 'Every problem in the period', 'pt-BR': 'Todos os problemas do período', es: 'Todos los problemas del período' },
  // ---- The PDF (written by the workflow's script, laid out as the owner's sample) ----
  'imp.pdf.title': { en: 'Problem impact report', 'pt-BR': 'Relatório de impacto dos problemas', es: 'Informe de impacto de los problemas' },
  'imp.pdf.chip': { en: 'DAILY · LAST 24 H', 'pt-BR': 'DIÁRIO · ÚLTIMAS 24 H', es: 'DIARIO · ÚLTIMAS 24 H' },
  'imp.pdf.leadOne': { en: '{n} group of problems needs a fix.', 'pt-BR': '{n} grupo de problemas precisa de correção.', es: '{n} grupo de problemas necesita corrección.' },
  'imp.pdf.leadMany': { en: '{n} groups of problems need a fix.', 'pt-BR': '{n} grupos de problemas precisam de correção.', es: '{n} grupos de problemas necesitan corrección.' },
  'imp.pdf.leadTeams': { en: 'Teams that must act:', 'pt-BR': 'Equipes que devem agir:', es: 'Equipos que deben actuar:' },
  'imp.pdf.delta': { en: '{n} vs the 24 h before', 'pt-BR': '{n} vs as 24 h anteriores', es: '{n} vs las 24 h anteriores' },
  'imp.pdf.deltaPct': { en: '{n} ({pct}%) vs the 24 h before', 'pt-BR': '{n} ({pct}%) vs as 24 h anteriores', es: '{n} ({pct}%) vs las 24 h anteriores' },
  'imp.pdf.groups': { en: 'in {n} groups of problems', 'pt-BR': 'em {n} grupos de problemas', es: 'en {n} grupos de problemas' },
  'imp.pdf.chartProblems': { en: 'New problems per hour', 'pt-BR': 'Novos problemas por hora', es: 'Nuevos problemas por hora' },
  'imp.pdf.chartLine': { en: 'Total {total} · peak {peak} at {hour} UTC (in red)', 'pt-BR': 'Total {total} · pico de {peak} às {hour} UTC (em vermelho)', es: 'Total {total} · pico de {peak} a las {hour} UTC (en rojo)' },
  'imp.pdf.chartNone': { en: 'Total {total}', 'pt-BR': 'Total {total}', es: 'Total {total}' },
  'imp.pdf.hours': { en: 'Hours in UTC. Each bar is one hour of the last 24 hours.', 'pt-BR': 'Horas em UTC. Cada barra é uma hora das últimas 24 horas.', es: 'Horas en UTC. Cada barra es una hora de las últimas 24 horas.' },
  'imp.pdf.fixHeading': { en: 'What must be fixed, and by whom', 'pt-BR': 'O que precisa ser corrigido, e por quem', es: 'Qué hay que corregir, y quién' },
  'imp.pdf.teamBox': { en: 'Team that must act', 'pt-BR': 'Equipe que deve agir', es: 'Equipo que debe actuar' },
  'imp.pdf.owns': { en: 'owns {component}', 'pt-BR': 'responsável por {component}', es: 'responsable de {component}' },
  'imp.pdf.wrong': { en: 'What is wrong:', 'pt-BR': 'O que está errado:', es: 'Qué está mal:' },
  'imp.pdf.whyHeading': { en: 'Why: the hypotheses the SRE Agent tested', 'pt-BR': 'Por quê: as hipóteses que o Agente SRE testou', es: 'Por qué: las hipótesis que probó el Agente SRE' },
  'imp.pdf.confidence': {
    en: 'Root cause confidence: {c} · {k} of {n} hypotheses confirmed',
    'pt-BR': 'Confiança na causa raiz: {c} · {k} de {n} hipóteses confirmadas',
    es: 'Confianza en la causa raíz: {c} · {k} de {n} hipótesis confirmadas',
  },
  'imp.pdf.stillOpen': { en: 'still open', 'pt-BR': 'ainda aberto', es: 'aún abierto' },
  'imp.pdf.idLine': {
    en: '{id} · {users} user impacts · {entities} entities · {n} times',
    'pt-BR': '{id} · {users} impactos em usuários · {entities} entidades · {n} vezes',
    es: '{id} · {users} impactos en usuarios · {entities} entidades · {n} veces',
  },
  'imp.pdf.page': { en: 'Page {n} of {total}', 'pt-BR': 'Página {n} de {total}', es: 'Página {n} de {total}' },
  'imp.pdf.download': { en: 'Download the PDF report', 'pt-BR': 'Baixar o relatório em PDF', es: 'Descargar el informe en PDF' },
  'imp.pdf.hint': {
    en: '(sign in to Dynatrace in your browser first)',
    'pt-BR': '(entre no Dynatrace no navegador antes)',
    es: '(inicie sesión en Dynatrace en el navegador antes)',
  },
  'imp.pdf.failed': {
    en: 'This time the PDF report was not written: {error}',
    'pt-BR': 'Desta vez o relatório em PDF não foi escrito: {error}',
    es: 'Esta vez el informe en PDF no se escribió: {error}',
  },
  'imp.verdict.confirmed': { en: 'CONFIRMED', 'pt-BR': 'CONFIRMADA', es: 'CONFIRMADA' },
  'imp.verdict.ruledOut': { en: 'RULED OUT', 'pt-BR': 'DESCARTADA', es: 'DESCARTADA' },
  'imp.verdict.inconclusive': { en: 'INCONCLUSIVE', 'pt-BR': 'INCONCLUSIVA', es: 'NO CONCLUYENTE' },
  'imp.kind.immediate': { en: 'FIX NOW', 'pt-BR': 'CORRIGIR JÁ', es: 'CORREGIR YA' },
  'imp.kind.permanent': { en: 'PREVENT', 'pt-BR': 'PREVENIR', es: 'PREVENIR' },
  'imp.kind.action': { en: 'ACTION', 'pt-BR': 'AÇÃO', es: 'ACCIÓN' },
  'imp.confidence.high': { en: 'high', 'pt-BR': 'alta', es: 'alta' },
  'imp.confidence.medium': { en: 'medium', 'pt-BR': 'média', es: 'media' },
  'imp.confidence.low': { en: 'low', 'pt-BR': 'baixa', es: 'baja' },
  'imp.source.owner': { en: 'owner in Dynatrace', 'pt-BR': 'dono no Dynatrace', es: 'responsable en Dynatrace' },
  'imp.source.tag': { en: 'team tag', 'pt-BR': 'tag de equipe', es: 'etiqueta de equipo' },
  'imp.source.agent': { en: 'suggested by the SRE Agent', 'pt-BR': 'sugerido pelo Agente SRE', es: 'sugerido por el Agente SRE' },
  'imp.source.none': { en: 'Team to confirm', 'pt-BR': 'Equipe a confirmar', es: 'Equipo por confirmar' },
} satisfies Record<string, Entry>;

// Each value typed as `Entry`: the merged dictionary's inferred type stays under what the compiler serialises (TS7056).
export const impactStrings: { readonly [K in keyof typeof raw]: Entry } = raw;
