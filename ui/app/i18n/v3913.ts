import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.13 (the owner's validation of 3.9.12, 2026-12-10): the register recovered from the environment
 * after a reinstall, the report PDFs always readable, the first-day report's later title, the p90 detector's query and its
 * "Update", an address typed without https, and the SE Report's PDF on landscape pages. Merged in `strings.ts`; en, pt-BR and es.
 */
export const v3913Strings = {
  'help.whatsNew.i141': {
    en: '3.9.13 — The fix of 3.9.12: the PoC Builder’s Register can recover what the Builder created when the app was reinstalled and its register started empty — the dashboards, notebook, launchpad, SLOs, guardians, detectors and pipeline are found on the environment and brought back, so the kits show them as created and the clean-up removes them; an SLO that already exists joins the register instead of failing. The First-day and problem-impact PDFs are readable by every user of the environment, whatever the workflow’s privacy, so the e-mail’s link opens for everyone; after the first day the report is titled “The first days of the PoC”. The response-time detector now watches the mean response time of the services with enough traffic (a percentile never let Dynatrace Intelligence finish training its model), and “Update” rewrites the detectors already created. An address typed without https:// is read as https in Settings and in the synthetic kits. The SE Report’s PDF prints on landscape pages with its rows of figures whole. In Tech Wrapup Auto the root-cause service’s screen opens on the incident’s own window, so its charts show the incident instead of the last 30 minutes. The two PDFs the workflows write were redesigned after the panels the owner chose: a strip with the PoC’s day under the band, figure cards with a bar of the part of a whole (requests completed with success, problems already closed, problems still open), thinner hour bars with the peak in red and its value, the problems by category as a donut with a table legend, the busiest services with a bar and a chip of their success share, a table of the day’s groups at a glance, and the SRE Agent’s hypotheses right under each group — nothing new is counted or estimated, only the layout changed.',
    'pt-BR': '3.9.13 — A correção da 3.9.12: o Registro do PoC Builder recupera o que o Builder criou quando o app foi reinstalado e o registro começou vazio — os dashboards, o notebook, o launchpad, os SLOs, os guardians, os detectores e o pipeline são encontrados no ambiente e trazidos de volta, então os kits os mostram como criados e a limpeza os remove; um SLO que já existe entra no registro em vez de falhar. Os PDFs do Primeiro dia e do impacto dos problemas ficam legíveis por qualquer usuário do ambiente, seja o workflow privado ou não, então o link do e-mail abre para todos; depois do primeiro dia o relatório se chama “Os primeiros dias da PoC”. O detector de tempo de resposta passa a vigiar o tempo de resposta médio dos serviços com tráfego suficiente (um percentil nunca deixou a Dynatrace Intelligence terminar de treinar o modelo), e “Atualizar” reescreve os detectores já criados. Um endereço digitado sem https:// é lido como https em Configurações e nos kits sintéticos. O PDF do Relatório SE sai em páginas paisagem com as linhas de números inteiras. No Tech Wrapup Auto a tela do serviço da causa raiz abre na janela do próprio incidente, então os gráficos mostram o incidente em vez dos últimos 30 minutos. Os dois PDFs que os workflows escrevem foram redesenhados no modelo dos painéis que o dono escolheu: uma faixa com o dia da PoC sob o cabeçalho, cartões de número com a barra da parte de um todo (requisições com sucesso, problemas já encerrados, problemas ainda abertos), barras por hora mais finas com o pico em vermelho e o seu valor, os problemas por categoria como uma rosca com legenda em tabela, os serviços mais acionados com barra e chip da parte com sucesso, uma tabela dos grupos do dia num relance e as hipóteses do Agente SRE logo abaixo de cada grupo — nada novo é contado ou estimado, só o layout mudou.',
    es: '3.9.13 — La corrección de 3.9.12: el Registro del PoC Builder recupera lo que el Builder creó cuando la app se reinstaló y su registro empezó vacío — los dashboards, el notebook, el launchpad, los SLO, los guardians, los detectores y el pipeline se encuentran en el entorno y vuelven, así que los kits los muestran como creados y la limpieza los elimina; un SLO que ya existe entra en el registro en vez de fallar. Los PDF del Primer día y del impacto de los problemas quedan legibles por cualquier usuario del entorno, sea el workflow privado o no, así que el enlace del correo se abre para todos; después del primer día el informe se titula “Los primeros días de la PoC”. El detector de tiempo de respuesta pasa a vigilar el tiempo de respuesta medio de los servicios con tráfico suficiente (un percentil nunca dejó que Dynatrace Intelligence terminara de entrenar el modelo), y “Actualizar” reescribe los detectores ya creados. Una dirección escrita sin https:// se lee como https en Configuración y en los kits sintéticos. El PDF del Informe del SE sale en páginas apaisadas con sus filas de cifras enteras. En Tech Wrapup Auto la pantalla del servicio de la causa raíz se abre en la ventana del propio incidente, así que sus gráficos muestran el incidente en vez de los últimos 30 minutos. Los dos PDF que escriben los workflows fueron rediseñados según los paneles que eligió el dueño: una franja con el día de la PoC bajo la cabecera, tarjetas de cifras con la barra de la parte de un todo (solicitudes con éxito, problemas ya cerrados, problemas aún abiertos), barras por hora más finas con el pico en rojo y su valor, los problemas por categoría como una rosca con leyenda en tabla, los servicios más solicitados con barra y chip de su parte con éxito, una tabla de los grupos del día de un vistazo y las hipótesis del Agente SRE justo debajo de cada grupo — nada nuevo se cuenta ni se estima, solo cambió la disposición.',
  },

  // The anomaly kit's "Update".
  'builder.ad.update': { en: 'Update {n} detector(s)', 'pt-BR': 'Atualizar {n} detector(es)', es: 'Actualizar {n} detector(es)' },
  'builder.ad.update.what': {
    en: 'Rewrites the query of the detectors this PoC created (the same signal over the same services) with the current form — the response-time detector now reads the mean response time of the services with enough traffic —, keeping their ids, their actor and their events.',
    'pt-BR': 'Reescreve a consulta dos detectores que esta PoC criou (o mesmo sinal sobre os mesmos serviços) na forma atual — o detector de tempo de resposta agora lê o tempo de resposta médio dos serviços com tráfego suficiente —, mantendo os ids, o ator e os eventos.',
    es: 'Reescribe la consulta de los detectores que esta PoC creó (la misma señal sobre los mismos servicios) en la forma actual — el detector de tiempo de respuesta ahora lee el tiempo de respuesta medio de los servicios con tráfico suficiente —, manteniendo sus ids, su actor y sus eventos.',
  },
  'builder.ad.update.notDetector': {
    en: '{name}: not found on the environment as a detector (remove it from the register with the clean-up).',
    'pt-BR': '{name}: não encontrado no ambiente como detector (remova-o do registro pela limpeza).',
    es: '{name}: no se encontró en el entorno como detector (elimínelo del registro con la limpieza).',
  },

  // The SLO kit adopting what the platform already holds.
  'builder.slo.adopted': {
    en: '{n} already existed on the environment (created by this PoC before) and joined the register.',
    'pt-BR': '{n} já existia(m) no ambiente (criado(s) por esta PoC antes) e entrou(aram) no registro.',
    es: '{n} ya existía(n) en el entorno (creado(s) por esta PoC antes) y entró(aron) en el registro.',
  },

  // Recover the register.
  'rec.title': { en: 'Recover the register', 'pt-BR': 'Recuperar o registro', es: 'Recuperar el registro' },
  'rec.body': {
    en: 'After the app is reinstalled its register starts empty, while what the kits created stays on the environment. Look for it here: each item found is listed for you to tick and comes back into the register, where the kits show it as created and the clean-up can remove it. SLOs, guardians, detectors and the pipeline carry the Builder’s own mark; a dashboard, notebook or launchpad is matched by its name only, so it starts unticked — tick it if this PoC created it. Nothing is created or removed on the environment by this.',
    'pt-BR': 'Depois de reinstalar o app o registro começa vazio, enquanto o que os kits criaram continua no ambiente. Procure aqui: cada item encontrado é listado para você marcar e volta ao registro, onde os kits o mostram como criado e a limpeza pode removê-lo. SLOs, guardians, detectores e o pipeline levam a marca do próprio Builder; um dashboard, notebook ou launchpad é reconhecido só pelo nome, então começa desmarcado — marque se esta PoC o criou. Nada é criado nem removido no ambiente por isto.',
    es: 'Después de reinstalar la app su registro empieza vacío, mientras lo que los kits crearon sigue en el entorno. Búsquelo aquí: cada elemento encontrado se lista para que lo marque y vuelve al registro, donde los kits lo muestran como creado y la limpieza puede eliminarlo. Los SLO, guardians, detectores y el pipeline llevan la marca del propio Builder; un dashboard, notebook o launchpad se reconoce solo por su nombre, así que empieza desmarcado — márquelo si esta PoC lo creó. Nada se crea ni se elimina en el entorno con esto.',
  },
  'rec.look': { en: 'Look for what this PoC created', 'pt-BR': 'Procurar o que esta PoC criou', es: 'Buscar lo que esta PoC creó' },
  'rec.looking': { en: 'Looking on the environment…', 'pt-BR': 'Procurando no ambiente…', es: 'Buscando en el entorno…' },
  'rec.found': { en: 'Found on the environment and not in the register: {n}', 'pt-BR': 'Encontrado no ambiente e fora do registro: {n}', es: 'Encontrado en el entorno y fuera del registro: {n}' },
  'rec.none': {
    en: 'Nothing found beyond what the register already holds.',
    'pt-BR': 'Nada encontrado além do que o registro já tem.',
    es: 'Nada encontrado más allá de lo que el registro ya tiene.',
  },
  'rec.add': { en: 'Add {n} to the register', 'pt-BR': 'Adicionar {n} ao registro', es: 'Añadir {n} al registro' },
  'rec.byName': { en: 'found by its name — tick it only if this PoC created it', 'pt-BR': 'encontrado pelo nome — marque só se esta PoC o criou', es: 'encontrado por su nombre — márquelo solo si esta PoC lo creó' },
  'rec.added': { en: '{n} item(s) back in the register.', 'pt-BR': '{n} item(ns) de volta ao registro.', es: '{n} elemento(s) de vuelta en el registro.' },
  'rec.failed': { en: 'The environment did not answer: {reason}', 'pt-BR': 'O ambiente não respondeu: {reason}', es: 'El entorno no respondió: {reason}' },
  'rec.monitors': {
    en: 'Synthetic monitors cannot be found this way (listing them needs a permission the app does not hold): create them again from the Synthetic kits, or remove the old ones in the Synthetic app.',
    'pt-BR': 'Monitores sintéticos não podem ser encontrados assim (listá-los exige uma permissão que o app não tem): crie-os de novo pelos kits de Sintéticos, ou remova os antigos no app Synthetic.',
    es: 'Los monitores sintéticos no pueden encontrarse así (listarlos exige un permiso que la app no tiene): créelos de nuevo desde los kits de Sintéticos, o elimine los antiguos en la app Synthetic.',
  },
} satisfies Record<string, Entry>;
