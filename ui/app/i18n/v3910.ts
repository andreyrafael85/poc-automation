import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.10 (the owner's order of 2026-12-08): the spans section of AI Observability (agents, tools and
 * models from the traces), the First-day report back to its own reads without the Pulse pages, where its security part
 * comes from (Runtime Vulnerability Analytics, often still off on a PoC's first day), the PDF's link first in the report
 * e-mails, and the incident p90 read only from minutes with enough requests. Merged in `strings.ts`; en, pt-BR and es.
 */
export const v3910Strings = {
  'help.whatsNew.i138': {
    en: '3.9.10 — AI Observability now reads the traces too: the agents, tools and models your AI apps call, how often each one shows, the share that failed and its p50 and p90 time (a 1:10 sample of the last 24 hours). The First-day report goes back to the environment’s own figures, without the Pulse pages, and runs again as the service user saved in Settings; its kit says how to turn on Runtime Vulnerability Analytics when the security part is still empty on a PoC’s first day. The report e-mails put the PDF’s download link first. On the screen decks, an incident’s worst-minute p90 counts only minutes with enough requests, so one slow request no longer reads as the whole service.',
    'pt-BR': '3.9.10 — A Observabilidade de IA agora lê também os traces: os agentes, ferramentas e modelos que os seus apps de IA chamam, com que frequência cada um aparece, a parcela que falhou e o tempo p50 e p90 (uma amostra 1:10 das últimas 24 horas). O relatório do Primeiro dia volta aos números do próprio ambiente, sem as páginas do Pulse, e volta a rodar como o usuário de serviço salvo em Configurações; o kit explica como ligar o Runtime Vulnerability Analytics quando a parte de segurança ainda vem vazia no primeiro dia da PoC. Os e-mails dos relatórios trazem o link para baixar o PDF logo no início. Nos decks de telas, o p90 do pior minuto de um incidente conta só minutos com requisições suficientes, então uma única requisição lenta não representa mais o serviço inteiro.',
    es: '3.9.10 — La Observabilidad de IA ahora lee también los traces: los agentes, herramientas y modelos que llaman sus apps de IA, con qué frecuencia aparece cada uno, la parte que falló y su tiempo p50 y p90 (una muestra 1:10 de las últimas 24 horas). El informe del Primer día vuelve a las cifras del propio entorno, sin las páginas de Pulse, y vuelve a ejecutarse como el usuario de servicio guardado en Configuración; el kit explica cómo activar Runtime Vulnerability Analytics cuando la parte de seguridad aún llega vacía el primer día de la PoC. Los correos de los informes traen el enlace para descargar el PDF al inicio. En los decks de pantallas, el p90 del peor minuto de un incidente cuenta solo minutos con suficientes solicitudes, así que una única solicitud lenta ya no representa el servicio entero.',
  },
  'help.whatsNew.i140': {
    en: '3.9.12 — The fix of 3.9.11: in Settings, “Apply all changes” now says the changes are saved on the tenant, and the bar no longer stays on “Unsaved changes” when a field ended with a space.',
    'pt-BR': '3.9.12 — A correção da 3.9.11: em Configurações, “Aplicar todas as alterações” agora avisa que as alterações foram salvas no tenant, e a barra não fica mais presa em “Alterações não salvas” quando um campo terminava com espaço.',
    es: '3.9.12 — La corrección de 3.9.11: en Configuración, “Aplicar todos los cambios” ahora avisa que los cambios se guardaron en el tenant, y la barra ya no queda en “Cambios sin guardar” cuando un campo terminaba con un espacio.',
  },
  'help.whatsNew.i139': {
    en: '3.9.11 — The fix of 3.9.10: the header is compact again — the customer card is as tall as the other controls, with a smaller logo tile — and the language and the window show their icons, a globe and a clock. SE Report → Tech Wrapup App now says that its pictures are this app’s own screens, from the pages of the Autonomous Value Cycle (00 to 05) and of the AI Observability and Security tracks.',
    'pt-BR': '3.9.11 — A correção da 3.9.10: o cabeçalho volta a ficar compacto — o cartão do cliente tem a altura dos outros controles, com o quadro da logo menor — e o idioma e a janela mostram seus ícones, um globo e um relógio. SE Report → Tech Wrapup App agora diz que as fotos são telas do próprio app, das páginas do Ciclo de Valor Autônomo (00 a 05) e das trilhas de Observabilidade de IA e Segurança.',
    es: '3.9.11 — La corrección de 3.9.10: el encabezado vuelve a ser compacto — la tarjeta del cliente tiene la altura de los demás controles, con el recuadro del logo más pequeño — y el idioma y la ventana muestran sus iconos, un globo y un reloj. SE Report → Tech Wrapup App ahora dice que sus fotos son pantallas de esta propia app, de las páginas del Ciclo de Valor Autónomo (00 a 05) y de las rutas de Observabilidad de IA y Seguridad.',
  },
  'catalog.purpose.ai.spans': {
    en: 'The generative-AI operations recorded in the traces over the last 24 hours — agents, tools and models by operation and service, with how often each one shows in a 1:10 sample, the share that failed and its p50 and p90 duration.',
    'pt-BR': 'As operações de IA generativa registradas nos traces nas últimas 24 horas — agentes, ferramentas e modelos por operação e serviço, com a frequência de cada um numa amostra 1:10, a parcela que falhou e a duração p50 e p90.',
    es: 'Las operaciones de IA generativa registradas en los traces en las últimas 24 horas — agentes, herramientas y modelos por operación y servicio, con la frecuencia de cada uno en una muestra 1:10, la parte que falló y su duración p50 y p90.',
  },
  'p.ai.spans.title': { en: 'Agents, tools and models in the traces', 'pt-BR': 'Agentes, ferramentas e modelos nos traces', es: 'Agentes, herramientas y modelos en los traces' },
  'p.ai.spans.caption': {
    en: 'What each AI operation calls and how long it takes, from a 1:10 sample of the last 24 hours. The numbers show the shape — which ones show most, fail and take longest —, not a count.',
    'pt-BR': 'O que cada operação de IA chama e quanto tempo leva, de uma amostra 1:10 das últimas 24 horas. Os números mostram o formato — quais aparecem mais, falham e demoram mais —, não uma contagem.',
    es: 'Lo que llama cada operación de IA y cuánto tarda, de una muestra 1:10 de las últimas 24 horas. Las cifras muestran la forma — cuáles aparecen más, fallan y tardan más —, no un conteo.',
  },
  'p.ai.spans.empty': {
    en: 'No AI operation in the traces of the last 24 hours. Instrumenting the AI apps with OpenTelemetry (or OpenLLMetry) brings their agents, tools and models here.',
    'pt-BR': 'Nenhuma operação de IA nos traces das últimas 24 horas. Instrumentar os apps de IA com OpenTelemetry (ou OpenLLMetry) traz para cá os agentes, ferramentas e modelos.',
    es: 'Ninguna operación de IA en los traces de las últimas 24 horas. Instrumentar las apps de IA con OpenTelemetry (u OpenLLMetry) trae aquí sus agentes, herramientas y modelos.',
  },
  'p.ai.spans.noAgentsTitle': { en: 'The next step', 'pt-BR': 'O próximo passo', es: 'El próximo paso' },
  'p.ai.spans.noAgents': {
    en: 'The traces already show the models and their calls. Naming the agents and tools in the spans (gen_ai.agent.name, gen_ai.tool.name) lets you follow each answer step by step.',
    'pt-BR': 'Os traces já mostram os modelos e as chamadas. Nomear os agentes e as ferramentas nos spans (gen_ai.agent.name, gen_ai.tool.name) permite seguir cada resposta passo a passo.',
    es: 'Los traces ya muestran los modelos y sus llamadas. Nombrar los agentes y las herramientas en los spans (gen_ai.agent.name, gen_ai.tool.name) permite seguir cada respuesta paso a paso.',
  },
  'p.ai.spans.none': { en: 'not reported', 'pt-BR': 'não informado', es: 'no informado' },
  'p.ai.spans.ms': { en: '{n} ms', 'pt-BR': '{n} ms', es: '{n} ms' },
  'p.ai.spans.h.operation': { en: 'Operation', 'pt-BR': 'Operação', es: 'Operación' },
  'p.ai.spans.h.agentTool': { en: 'Agent → tool', 'pt-BR': 'Agente → ferramenta', es: 'Agente → herramienta' },
  'p.ai.spans.h.sampled': { en: 'In the sample', 'pt-BR': 'Na amostra', es: 'En la muestra' },
  'p.ai.spans.h.failed': { en: 'Failed', 'pt-BR': 'Com falha', es: 'Con falla' },
  'fdk.security.title': { en: 'When the security part is empty', 'pt-BR': 'Quando a parte de segurança vem vazia', es: 'Cuando la parte de seguridad llega vacía' },
  'fdk.security.body': {
    en: 'The vulnerabilities come from Runtime Vulnerability Analytics (Application Security), often still off on a PoC’s first day. To turn it on: Settings → Analyze and alert → Application Security → Vulnerability analytics → “Enable Third-party Vulnerability Analytics”, with deep monitoring on for the process groups. It needs the Runtime Vulnerability Analytics capability on the licence; until it reports, the report leaves the security part out.',
    'pt-BR': 'As vulnerabilidades vêm do Runtime Vulnerability Analytics (Application Security), que muitas vezes ainda está desligado no primeiro dia da PoC. Para ligar: Settings → Analyze and alert → Application Security → Vulnerability analytics → “Enable Third-party Vulnerability Analytics”, com o deep monitoring ligado nos process groups. Exige a capacidade Runtime Vulnerability Analytics no licenciamento; enquanto ela não reporta, o relatório deixa a parte de segurança de fora.',
    es: 'Las vulnerabilidades vienen de Runtime Vulnerability Analytics (Application Security), que a menudo aún está apagado el primer día de la PoC. Para activarlo: Settings → Analyze and alert → Application Security → Vulnerability analytics → “Enable Third-party Vulnerability Analytics”, con el deep monitoring activo en los process groups. Requiere la capacidad Runtime Vulnerability Analytics en la licencia; mientras no reporta, el informe deja fuera la parte de seguridad.',
  },
  'sa.lens.firefox.title': { en: 'The lens works in Chrome and Edge', 'pt-BR': 'A Lente funciona no Chrome e no Edge', es: 'La Lente funciona en Chrome y Edge' },
  'sa.lens.firefox.body': {
    en: 'Firefox does not give extensions the two things the lens needs: the browser’s developer tools, which it uses to open each screen at a fixed size and take its picture, and a channel from this page to the extension. Open this tab in Chrome or Edge with your Dynatrace sign-in, or add the screens by hand in Tech Wrapup Manual.',
    'pt-BR': 'O Firefox não dá às extensões as duas coisas de que a Lente precisa: as ferramentas de desenvolvedor do navegador, que ela usa para abrir cada tela num tamanho fixo e tirar a foto, e um canal desta página até a extensão. Abra esta guia no Chrome ou no Edge, com o seu login do Dynatrace, ou adicione as telas à mão em Tech Wrapup Manual.',
    es: 'Firefox no da a las extensiones las dos cosas que la Lente necesita: las herramientas de desarrollo del navegador, que usa para abrir cada pantalla en un tamaño fijo y tomar la foto, y un canal de esta página a la extensión. Abra esta pestaña en Chrome o Edge con su sesión de Dynatrace, o agregue las pantallas a mano en Tech Wrapup Manual.',
  },
  // 3.9.10: the password field's hint in the app's own language (Strato's default followed the platform's language).
  'gate.password.placeholder': { en: 'Type the password', 'pt-BR': 'Digite a senha', es: 'Escriba la contraseña' },
  // 3.9.10 (proposal v13, option A): the header — the PoC's day under the customer's name, the read time in Refresh.
  'hdr.poc.dayOf': { en: 'PoC · day {n} of {total}', 'pt-BR': 'PoC · dia {n} de {total}', es: 'PoC · día {n} de {total}' },
  'hdr.poc.day': { en: 'PoC · day {n}', 'pt-BR': 'PoC · dia {n}', es: 'PoC · día {n}' },
  'hdr.poc.before': { en: 'PoC starts on {day}', 'pt-BR': 'PoC começa em {day}', es: 'La PoC empieza el {day}' },
  'hdr.poc.after': { en: 'PoC ended on {day}', 'pt-BR': 'PoC encerrada em {day}', es: 'PoC terminada el {day}' },
  'hdr.refreshAt': { en: 'Refresh · {time}', 'pt-BR': 'Atualizar · {time}', es: 'Actualizar · {time}' },
  // 3.9.11: what the Settings bar says after Apply.
  'settings.saved.tenant': { en: '✓ Saved on the tenant: every page and report now uses it.', 'pt-BR': '✓ Salvo no tenant: todas as páginas e relatórios já usam.', es: '✓ Guardado en el tenant: todas las páginas e informes ya lo usan.' },
  'settings.saved.saving': { en: 'Saving on the tenant…', 'pt-BR': 'Salvando no tenant…', es: 'Guardando en el tenant…' },
  'settings.saved.session': { en: '✓ Applied in this session.', 'pt-BR': '✓ Aplicado nesta sessão.', es: '✓ Aplicado en esta sesión.' },
} satisfies Record<string, Entry>;
