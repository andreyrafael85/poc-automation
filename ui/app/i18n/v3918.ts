import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.18 (the owner's order of 2026-12-15: compare the lab and the customer's Smartscape-only
 * tenant, fix what either shows wrong, check the PoC Builder, and take the best of two dashboard skills). Merged in
 * `strings.ts`; en, pt-BR and es.
 */
export const v3918Strings = {
  'exec.d0.nothingYet': {
    en: 'Nothing was monitored here yet on {day0}: every host, service and process below arrived during the PoC, and the problems per day are left out — a week with nothing monitored detects none.',
    'pt-BR': 'Em {day0} ainda não havia nada monitorado aqui: todos os hosts, serviços e processos abaixo chegaram durante a PoC, e os problemas por dia ficam de fora — uma semana sem monitoramento não detecta nenhum.',
    es: 'El {day0} todavía no había nada monitoreado aquí: cada host, servicio y proceso de abajo llegó durante la PoC, y los problemas por día quedan fuera — una semana sin monitoreo no detecta ninguno.',
  },
  'builder.mon.apiUnavailable': {
    en: 'This environment does not offer the synthetic monitors API the PoC Builder uses — the platform said: "{said}". Create the monitor in the Synthetic app; the address to use is the one above.',
    'pt-BR': 'Este ambiente não oferece a API de monitores sintéticos que o PoC Builder usa — a plataforma disse: "{said}". Crie o monitor no app Synthetic; o endereço a usar é o de cima.',
    es: 'Este entorno no ofrece la API de monitores sintéticos que usa el PoC Builder — la plataforma dijo: "{said}". Cree el monitor en la app Synthetic; la dirección a usar es la de arriba.',
  },
  'builder.mon.openSynthetic': { en: 'Open the Synthetic app', 'pt-BR': 'Abrir o app Synthetic', es: 'Abrir la app Synthetic' },
  'builder.slo.nothingToMeasure': {
    en: 'no cluster reports here, so it measures nothing — remove it in the clean-up',
    'pt-BR': 'nenhum cluster reporta aqui, então ele não mede nada — remova na limpeza',
    es: 'ningún clúster reporta aquí, así que no mide nada — elimínelo en la limpieza',
  },
  'dash.weekdays': { en: 'Mon,Tue,Wed,Thu,Fri,Sat,Sun', 'pt-BR': 'Seg,Ter,Qua,Qui,Sex,Sáb,Dom', es: 'Lun,Mar,Mié,Jue,Vie,Sáb,Dom' },
  'dash.source.metrics': { en: 'Read from metrics, at no query cost.', 'pt-BR': 'Lido das métricas, sem custo de consulta.', es: 'Leído de las métricas, sin costo de consulta.' },
  'dash.source.entities': { en: 'Read from the entity model, at no query cost.', 'pt-BR': 'Lido do modelo de entidades, sem custo de consulta.', es: 'Leído del modelo de entidades, sin costo de consulta.' },
  'dash.source.logsSample': { en: 'A 1:100 sample of the logs: shares and shapes, not counts.', 'pt-BR': 'Amostra 1:100 dos logs: proporções e formas, não contagens.', es: 'Muestra 1:100 de los logs: proporciones y formas, no conteos.' },
  'dash.source.logs': { en: 'Read from the logs.', 'pt-BR': 'Lido dos logs.', es: 'Leído de los logs.' },
  'dash.source.problems': { en: 'Problems detected by Dynatrace Intelligence.', 'pt-BR': 'Problemas detectados pela Dynatrace Intelligence.', es: 'Problemas detectados por Dynatrace Intelligence.' },
  'dash.source.events': { en: 'Events recorded by Dynatrace Intelligence.', 'pt-BR': 'Eventos registrados pela Dynatrace Intelligence.', es: 'Eventos registrados por Dynatrace Intelligence.' },
  'dash.source.security': { en: 'Runtime vulnerabilities, as last reported.', 'pt-BR': 'Vulnerabilidades em runtime, como reportadas por último.', es: 'Vulnerabilidades en runtime, según el último reporte.' },
  'dash.source.spans': { en: 'Read from the traces.', 'pt-BR': 'Lido dos traces.', es: 'Leído de las trazas.' },
  'dash.source.system': { en: "Read from the platform's own records.", 'pt-BR': 'Lido dos registros da própria plataforma.', es: 'Leído de los registros de la propia plataforma.' },
  'dash2.tile.sre.servicesScatter': {
    en: '🎯 Services: failure rate × mean response time',
    'pt-BR': '🎯 Serviços: taxa de falha × tempo médio de resposta',
    es: '🎯 Servicios: tasa de fallos × tiempo medio de respuesta',
  },
  'dash2.tile.exp.countries': { en: '🌍 Real users by country (requests)', 'pt-BR': '🌍 Usuários reais por país (requisições)', es: '🌍 Usuarios reales por país (solicitudes)' },
  'dash2.tile.aiops.heatmap': {
    en: '🗓️ When problems begin — weekday × hour (UTC)',
    'pt-BR': '🗓️ Quando os problemas começam — dia da semana × hora (UTC)',
    es: '🗓️ Cuándo empiezan los problemas — día de la semana × hora (UTC)',
  },
  'dash2.tile.responseBand': {
    en: '⏱️ Response time: the median within p10–p90, every service',
    'pt-BR': '⏱️ Tempo de resposta: a mediana na faixa p10–p90, todos os serviços',
    es: '⏱️ Tiempo de respuesta: la mediana en la franja p10–p90, todos los servicios',
  },
  'dash2.tile.aiops.toClose': {
    en: '⏳ Problems closed within 24 h, by minutes to close (log scale)',
    'pt-BR': '⏳ Problemas fechados em até 24 h, por minutos até fechar (escala log)',
    es: '⏳ Problemas cerrados en hasta 24 h, por minutos hasta cerrar (escala log)',
  },
  'dash2.tile.db.byCalls': {
    en: '🗄️ The slowest databases, as their callers see them: mean time and failures (top 20, 100 calls or more)',
    'pt-BR': '🗄️ Os bancos mais lentos, vistos por quem chama: tempo médio e falhas (top 20, 100 chamadas ou mais)',
    es: '🗄️ Las bases de datos más lentas, vistas por quien las llama: tiempo medio y fallas (top 20, 100 llamadas o más)',
  },
  'dash3.section.database.byCalls': {
    en: '🔎 {n}. The databases, through the services that call them',
    'pt-BR': '🔎 {n}. Os bancos, pelos serviços que os chamam',
    es: '🔎 {n}. Las bases de datos, por los servicios que las llaman',
  },
  'dash.axis.minutesToClose': { en: 'Minutes to close', 'pt-BR': 'Minutos até fechar', es: 'Minutos hasta cerrar' },
  'dash.axis.problemsLog': { en: 'Problems (log)', 'pt-BR': 'Problemas (log)', es: 'Problemas (log)' },
  'dash2.tile.infra.hostsByOs': { en: '💻 Hosts by operating system', 'pt-BR': '💻 Hosts por sistema operacional', es: '💻 Hosts por sistema operativo' },
  // 3.9.18 (the owner, 2026-12-16): the footer read as if a capability were not monitored ("podemos induzir ao cliente que
  // não estamos monitorando esta funcionalidade") — it now says what else the dashboard can show. It names no button of
  // this app: the customer reads it in the Dashboards app and has no access to PoC Automation (as the weekly e-mail).
  'dash.leftOut.evidence': {
    en: 'This dashboard can also show: {sections}. Once this environment has that data, these sections come in when the dashboard is updated.',
    'pt-BR': 'Também podem entrar neste dashboard: {sections}. Assim que houver esses dados neste ambiente, as seções entram quando o dashboard for atualizado.',
    es: 'Este dashboard también puede mostrar: {sections}. En cuanto este entorno tenga esos datos, estas secciones entran cuando se actualice el dashboard.',
  },
  'dash.leftOut.evidence.one': {
    en: 'This dashboard can also show: {sections}. Once this environment has that data, the section comes in when the dashboard is updated.',
    'pt-BR': 'Também pode entrar neste dashboard: {sections}. Assim que houver esses dados neste ambiente, a seção entra quando o dashboard for atualizado.',
    es: 'Este dashboard también puede mostrar: {sections}. En cuanto este entorno tenga esos datos, la sección entra cuando se actualice el dashboard.',
  },
  // On a Smartscape-only environment: what the dashboard follows, claiming nothing the app did not read.
  'dash.leftOut.model': {
    en: "This dashboard follows this environment's Smartscape entity model. The sections {sections} use the classic entity model and appear on environments that have it.",
    'pt-BR': 'Este dashboard segue o modelo de entidades Smartscape deste ambiente. As seções {sections} usam o modelo clássico de entidades e aparecem nos ambientes que o têm.',
    es: 'Este dashboard sigue el modelo de entidades Smartscape de este entorno. Las secciones {sections} usan el modelo clásico de entidades y aparecen en los entornos que lo tienen.',
  },
  'dash.leftOut.model.one': {
    en: "This dashboard follows this environment's Smartscape entity model. The section {sections} uses the classic entity model and appears on environments that have it.",
    'pt-BR': 'Este dashboard segue o modelo de entidades Smartscape deste ambiente. A seção {sections} usa o modelo clássico de entidades e aparece nos ambientes que o têm.',
    es: 'Este dashboard sigue el modelo de entidades Smartscape de este entorno. La sección {sections} usa el modelo clásico de entidades y aparece en los entornos que lo tienen.',
  },
  'help.whatsNew.i146': {
    en: '3.9.18 — The fix of 3.9.17, from comparing the lab with a customer environment read by read: a read that joins several measures no longer drops what one of them lacks — the frontends without errors, the workloads throttled without an out-of-memory kill (on the lab 74, not 1), the namespaces with errors only, the log quality on an environment without Kubernetes; "Most deployed" names a real technology; a page opened from the menu starts at its top; Day 0 says when nothing was monitored yet instead of comparing; Kubernetes with no cluster reads "no telemetry"; the Synthetic kits say when the environment does not offer their API; the six-hour log read of AIOps & RCA runs only when the incident names a namespace; the sparklines of AIOps & RCA show the latest week (they read the oldest days a long problem reached back to). And the Smart Dashboards take the best of two dashboard skills: the success share with its own line, the real users on a world map, when problems begin as a weekday × hour heat map, the services as points (failure rate × response time), one unit per bar chart, SLO rows that fill the width, every tile saying where its figures come from, weekday names in the dashboard’s language, compact tables without entity ids, the problems by category with closed and open stacked, minutes with their unit, CPU, memory and disk on a 0–100 % axis, the services’ response time as a band (the median within p10–p90), the time to close problems as a histogram, each database through the services that call it (also on an environment with only the Smartscape entity model), and a footer that says what else the dashboard can show.',
    'pt-BR': '3.9.18 — A correção da 3.9.17, a partir da comparação do laboratório com um ambiente de cliente, leitura por leitura: uma leitura que junta várias medidas não perde mais o que falta a uma delas — os frontends sem erros, os workloads com CPU retida sem kill por falta de memória (no laboratório 74, não 1), os namespaces só com erros, a qualidade dos logs num ambiente sem Kubernetes; "Mais implantada" nomeia uma tecnologia de verdade; uma página aberta pelo menu começa no topo; o Dia 0 diz quando ainda não havia nada monitorado em vez de comparar; Kubernetes sem cluster mostra "sem telemetria"; os kits de Synthetic dizem quando o ambiente não oferece a API deles; a leitura de seis horas de logs do AIOps & RCA só roda quando o incidente cita um namespace; as minicurvas do AIOps & RCA mostram a última semana (liam os dias mais antigos que um problema longo alcançava). E os Smart Dashboards trazem o melhor de duas skills de dashboard: a taxa de sucesso com a própria linha, os usuários reais num mapa-múndi, quando os problemas começam num mapa de calor dia da semana × hora, os serviços como pontos (taxa de falha × tempo de resposta), uma unidade por gráfico de barras, linhas de SLO que ocupam a largura, cada tile dizendo de onde vêm seus números, os dias da semana no idioma do dashboard, tabelas compactas sem ids de entidade, os problemas por categoria com fechados e abertos empilhados, minutos com a unidade, CPU, memória e disco no eixo de 0 a 100 %, o tempo de resposta dos serviços como faixa (a mediana entre p10 e p90), o tempo para fechar os problemas como histograma, cada banco pelos serviços que o chamam (também num ambiente só com o modelo de entidades Smartscape), e um rodapé que diz o que mais o dashboard pode mostrar.',
    es: '3.9.18 — La corrección de 3.9.17, a partir de comparar el laboratorio con un entorno de cliente, lectura por lectura: una lectura que junta varias medidas ya no pierde lo que le falta a una de ellas — los frontends sin errores, los workloads con CPU retenida sin un kill por falta de memoria (en el laboratorio 74, no 1), los namespaces solo con errores, la calidad de los logs en un entorno sin Kubernetes; "Más implementada" nombra una tecnología real; una página abierta desde el menú empieza arriba; el Día 0 dice cuándo aún no había nada monitoreado en lugar de comparar; Kubernetes sin clúster muestra "sin telemetría"; los kits de Synthetic dicen cuándo el entorno no ofrece su API; la lectura de seis horas de logs de AIOps & RCA solo corre cuando el incidente nombra un namespace; las minicurvas de AIOps & RCA muestran la última semana (leían los días más antiguos que alcanzaba un problema largo). Y los Smart Dashboards traen lo mejor de dos skills de dashboards: la tasa de éxito con su propia línea, los usuarios reales en un mapa mundial, cuándo empiezan los problemas en un mapa de calor día × hora, los servicios como puntos (tasa de fallos × tiempo de respuesta), una unidad por gráfico de barras, filas de SLO que ocupan el ancho, cada tile diciendo de dónde vienen sus cifras, los días de la semana en el idioma del dashboard, tablas compactas sin ids de entidad, los problemas por categoría con cerrados y abiertos apilados, minutos con su unidad, CPU, memoria y disco en un eje de 0 a 100 %, el tiempo de respuesta de los servicios como franja (la mediana entre p10 y p90), el tiempo para cerrar los problemas como histograma, cada base de datos por los servicios que la llaman (también en un entorno solo con el modelo de entidades Smartscape), y un pie que dice qué más puede mostrar el dashboard.',
  },
} satisfies Record<string, Entry>;
