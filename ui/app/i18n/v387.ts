import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — release 3.8.7 (the owner approved the v9 proposal, 2026-11-29): the PoC Builder and Settings with a
 * row of pill menus on top, each menu a whole page — the overview, each feature or step, and each kit or tool on a page of
 * its own in place of the side panel. Every entry carries its Spanish (`es`). Merged in `strings.ts`.
 */

export const v387Strings = {
  'help.whatsNew.i129': {
    en: '3.8.7 — The PoC Builder and Settings in the v9 design you approved: a row of pill menus on top, each opening a whole page. The PoC Builder opens on an overview — what the PoC already created, six figures, and where to pick up —; each Dynatrace feature has its page, with the kits as cards or a list, a search and their state; and each kit opens on a page of its own, with its form and, beside it, what it creates, what it reads and what has to be ready. Settings opens on its five steps as cards, each step on a page with the customer\'s preview beside it and the bar to save and go to the next; the tools have their own page.',
    'pt-BR': '3.8.7 — O PoC Builder e as Configurações no desenho v9 que você aprovou: uma linha de menus em pílulas no topo, cada um abrindo uma página inteira. O PoC Builder abre numa visão geral — o que a PoC já criou, seis números e por onde continuar —; cada recurso do Dynatrace tem a sua página, com os kits em cartões ou em lista, uma busca e o estado de cada um; e cada kit abre numa página própria, com o formulário e, ao lado, o que ele cria, o que lê e o que precisa estar pronto. As Configurações abrem nos cinco passos em cartões, cada passo numa página com a prévia do cliente ao lado e a barra para salvar e ir para o próximo; as ferramentas têm a sua página.',
    es: '3.8.7 — El PoC Builder y la Configuración en el diseño v9 que usted aprobó: una fila de menús en píldoras arriba, cada uno abre una página entera. El PoC Builder abre en un resumen — lo que la PoC ya creó, seis cifras y por dónde seguir —; cada función de Dynatrace tiene su página, con los kits en tarjetas o en lista, una búsqueda y el estado de cada uno; y cada kit abre en una página propia, con su formulario y, al lado, lo que crea, lo que lee y lo que debe estar listo. La Configuración abre en sus cinco pasos como tarjetas, cada paso en una página con la vista previa del cliente al lado y la barra para guardar e ir al siguiente; las herramientas tienen su página.',
  },
  // ------------------------------------------------------------------ shared
  'v9.home': { en: 'Overview', 'pt-BR': 'Visão geral', es: 'Resumen' },
  'v9.crumbs': { en: 'Where you are', 'pt-BR': 'Onde você está', es: 'Dónde está' },
  // ------------------------------------------------------------------ the PoC Builder's overview
  'v9.home.title': { en: 'Your PoC on the environment', 'pt-BR': 'Sua PoC no ambiente', es: 'Su PoC en el entorno' },
  'v9.home.body': {
    en: 'What was already created, what is left and where to pick up. Nothing is created on its own: each kit creates only on your click, after its confirmation.',
    'pt-BR': 'O que já foi criado, o que falta e por onde continuar. Nada é criado sozinho: cada kit cria só com o seu clique, depois da confirmação.',
    es: 'Lo que ya se creó, lo que falta y por dónde seguir. Nada se crea solo: cada kit crea solo con su clic, después de la confirmación.',
  },
  'v9.kpi.items': { en: 'Kits created', 'pt-BR': 'Kits criados', es: 'Kits creados' },
  'v9.kpi.of': { en: 'of {total}', 'pt-BR': 'de {total}', es: 'de {total}' },
  'v9.kpi.inventory': { en: 'See the inventory', 'pt-BR': 'Ver o inventário', es: 'Ver el inventario' },
  'v9.kpi.packDone': { en: 'Starter pack created', 'pt-BR': 'Pacote inicial criado', es: 'Paquete inicial creado' },
  'v9.kpi.measuring': { en: 'measuring', 'pt-BR': 'medindo', es: 'midiendo' },
  'v9.kpi.toWorkflows': { en: 'ready to take to Workflows', 'pt-BR': 'prontos para levar ao Workflows', es: 'listos para llevar a Workflows' },
  'v9.kpi.noEmail': { en: 'Your e-mail is missing', 'pt-BR': 'Falta o seu e-mail', es: 'Falta su correo' },
  'v9.kpi.monitors': { en: 'Synthetic monitors', 'pt-BR': 'Monitores sintéticos', es: 'Monitores sintéticos' },
  'v9.kpi.monitorsUnit': { en: 'monitors', 'pt-BR': 'monitores', es: 'monitores' },
  'v9.kpi.noUrl': { en: 'Website address missing', 'pt-BR': 'Falta o endereço do site', es: 'Falta la dirección del sitio' },
  'v9.kpi.guardians': { en: 'Guardians', 'pt-BR': 'Guardians', es: 'Guardians' },
  'v9.kpi.open': { en: 'Open {name}', 'pt-BR': 'Abrir {name}', es: 'Abrir {name}' },
  'v9.next.title': { en: 'Pick up where you left off', 'pt-BR': 'Continue de onde parou', es: 'Siga donde lo dejó' },
  'v9.next.caption': { en: 'The order that usually works in a PoC', 'pt-BR': 'A ordem que costuma funcionar numa PoC', es: 'El orden que suele funcionar en una PoC' },
  // ------------------------------------------------------------------ a feature's page
  'v9.kits': { en: '{n} kits', 'pt-BR': '{n} kits', es: '{n} kits' },
  'v9.view.aria': { en: 'Show the kits as', 'pt-BR': 'Mostrar os kits em', es: 'Mostrar los kits como' },
  'v9.view.cards': { en: 'Cards', 'pt-BR': 'Cartões', es: 'Tarjetas' },
  'v9.view.list': { en: 'List', 'pt-BR': 'Lista', es: 'Lista' },
  'v9.search': { en: 'Search the kits', 'pt-BR': 'Buscar kits', es: 'Buscar kits' },
  'v9.search.none': { en: 'No kit matches “{q}”.', 'pt-BR': 'Nenhum kit corresponde a “{q}”.', es: 'Ningún kit coincide con “{q}”.' },
  'v9.filter.aria': { en: 'State', 'pt-BR': 'Estado', es: 'Estado' },
  'v9.filter.all': { en: 'All', 'pt-BR': 'Todos', es: 'Todos' },
  'v9.filter.created': { en: 'Created', 'pt-BR': 'Criados', es: 'Creados' },
  'v9.filter.todo': { en: 'To create', 'pt-BR': 'A criar', es: 'Por crear' },
  'v9.filter.none': { en: 'No kit in this state yet.', 'pt-BR': 'Ainda não há kit neste estado.', es: 'Aún no hay kits en este estado.' },
  'v9.list.kit': { en: 'Kit', 'pt-BR': 'Kit', es: 'Kit' },
  'v9.list.state': { en: 'State', 'pt-BR': 'Estado', es: 'Estado' },
  'v9.list.open': { en: 'Open', 'pt-BR': 'Abrir', es: 'Abrir' },
  // ------------------------------------------------------------------ a kit's page
  'v9.kit.see': { en: 'See and create', 'pt-BR': 'Ver e criar', es: 'Ver y crear' },
  'v9.kit.update': { en: 'Open and update', 'pt-BR': 'Abrir e atualizar', es: 'Abrir y actualizar' },
  'v9.kit.footNav': { en: 'Leave this kit', 'pt-BR': 'Sair deste kit', es: 'Salir de este kit' },
  'v9.kit.next': { en: 'Next kit: {name}', 'pt-BR': 'Próximo kit: {name}', es: 'Siguiente kit: {name}' },
  'help.whatsNew.i130': {
    en: '3.8.8 — The fix of 3.8.7, from your validation: the PoC Builder\'s and Settings\' cards no longer cover the row below them — each takes the height of its own content, a row as tall as its tallest card. A kit\'s page has its way back at its foot, "Back to <feature>", beside "Next kit"; and the "Previous / Next" pager left the foot of the app\'s pages — the menu and each page\'s own ways back lead on.',
    'pt-BR': '3.8.8 — A correção da 3.8.7, pela sua validação: os cartões do PoC Builder e das Configurações não cobrem mais a linha de baixo — cada um tem a altura do próprio conteúdo, e a linha, a do cartão mais alto. A página de um kit tem o caminho de volta no rodapé, "Voltar para <recurso>", ao lado de "Próximo kit"; e o paginador "Anterior / Próxima" saiu do rodapé das páginas do app — o menu e os caminhos de volta de cada página levam adiante.',
    es: '3.8.8 — La corrección de la 3.8.7, según su validación: las tarjetas del PoC Builder y de la Configuración ya no cubren la fila de abajo — cada una tiene la altura de su propio contenido, y la fila, la de la tarjeta más alta. La página de un kit tiene el camino de vuelta al pie, "Volver a <función>", junto a "Siguiente kit"; y el paginador "Anterior / Siguiente" salió del pie de las páginas de la app — el menú y los caminos de vuelta de cada página llevan adelante.',
  },
  'v9.kit.back': { en: 'Back to {name}', 'pt-BR': 'Voltar para {name}', es: 'Volver a {name}' },
  'v9.kit.about': { en: 'About this kit', 'pt-BR': 'Sobre este kit', es: 'Sobre este kit' },
  'v9.kit.product': { en: 'What it creates', 'pt-BR': 'O que cria', es: 'Lo que crea' },
  'v9.kit.reads': { en: 'What it reads', 'pt-BR': 'O que lê', es: 'Lo que lee' },
  'v9.kit.where': { en: 'Where it lives', 'pt-BR': 'Onde fica', es: 'Dónde queda' },
  'v9.kit.pre': { en: 'What has to be ready', 'pt-BR': 'O que precisa estar pronto', es: 'Lo que debe estar listo' },
  'v9.kit.preNone': { en: 'Nothing to prepare first.', 'pt-BR': 'Nada a preparar antes.', es: 'Nada que preparar antes.' },
  // ------------------------------------------------------------------ Settings
  'v9.set.title': { en: 'Prepare the PoC in five steps', 'pt-BR': 'Prepare a PoC em cinco passos', es: 'Prepare la PoC en cinco pasos' },
  'v9.set.body': {
    en: 'Each step is a page of its own. Open a card, fill it in and save — the bar at the bottom takes you to the next step.',
    'pt-BR': 'Cada passo é uma página própria. Abra um cartão, preencha e salve — a barra de baixo leva ao passo seguinte.',
    es: 'Cada paso es una página propia. Abra una tarjeta, complétela y guarde — la barra de abajo lo lleva al paso siguiente.',
  },
  'v9.set.continue': { en: 'Continue at step {n}', 'pt-BR': 'Continuar no passo {n}', es: 'Seguir en el paso {n}' },
  'v9.set.go': { en: 'Open the step', 'pt-BR': 'Abrir o passo', es: 'Abrir el paso' },
  'v9.set.goNext': { en: 'The next step', 'pt-BR': 'O próximo passo', es: 'El próximo paso' },
  'v9.set.open': { en: 'Open {name}', 'pt-BR': 'Abrir {name}', es: 'Abrir {name}' },
  'v9.set.toolsBody': {
    en: 'What you reach for now and then: the figures the app assumes, the consumption budget, and moving or starting another PoC.',
    'pt-BR': 'O que se usa de vez em quando: os números que o app assume, o orçamento de consumo, e levar ou começar outra PoC.',
    es: 'Lo que se usa de vez en cuando: las cifras que la app asume, el presupuesto de consumo, y llevar o empezar otra PoC.',
  },
  'v9.set.what.assumptions': { en: 'The figures the app assumes, each with its source.', 'pt-BR': 'Os números que o app assume, cada um com a sua origem.', es: 'Las cifras que la app asume, cada una con su origen.' },
  'v9.set.what.budget': { en: 'An optional limit on what the app reads during the PoC, in GiB.', 'pt-BR': 'Um limite opcional do que o app lê durante a PoC, em GiB.', es: 'Un límite opcional de lo que la app lee durante la PoC, en GiB.' },
  'v9.set.what.move': { en: 'Export this PoC to another environment, or start a new one.', 'pt-BR': 'Exportar esta PoC para outro ambiente, ou começar uma nova.', es: 'Exportar esta PoC a otro entorno, o empezar una nueva.' },
  'v9.set.side': { en: 'About this step', 'pt-BR': 'Sobre este passo', es: 'Sobre este paso' },
  'v9.set.why': { en: 'Why this step', 'pt-BR': 'Por que este passo', es: 'Por qué este paso' },
  'v9.set.why.customer': {
    en: 'The customer’s name, logo and colour appear on every page, on the dashboards the PoC Builder creates and in the reports — what you type shows in the preview above.',
    'pt-BR': 'O nome, o logo e a cor do cliente aparecem em todas as páginas, nos dashboards que o PoC Builder cria e nos relatórios — o que você digita aparece na prévia acima.',
    es: 'El nombre, el logo y el color del cliente aparecen en todas las páginas, en los dashboards que crea el PoC Builder y en los informes — lo que escribe se ve en la vista previa de arriba.',
  },
  'v9.set.why.plan': {
    en: 'The dates and the success criteria are what the PoC is measured against: the timeline, the road of the PoC and the reports read them.',
    'pt-BR': 'As datas e os critérios de sucesso são a régua da PoC: a linha do tempo, a estrada da PoC e os relatórios leem daqui.',
    es: 'Las fechas y los criterios de éxito son la medida de la PoC: la línea de tiempo, el camino de la PoC y los informes los leen de aquí.',
  },
  'v9.set.why.automation': {
    en: 'The service user runs the anomaly detectors the PoC Builder creates; the platform checks it before anything is created.',
    'pt-BR': 'O usuário de serviço roda os detectores de anomalia que o PoC Builder cria; a plataforma confere antes de qualquer criação.',
    es: 'El usuario de servicio ejecuta los detectores de anomalías que crea el PoC Builder; la plataforma lo verifica antes de crear nada.',
  },
  'v9.set.why.value': {
    en: 'The team’s cost and the price table give the value pages their figures; they are seen only by the SE and the partner.',
    'pt-BR': 'O custo da equipe e a tabela de preços dão os números das páginas de valor; só o SE e o parceiro veem.',
    es: 'El costo del equipo y la tabla de precios dan las cifras a las páginas de valor; solo el SE y el socio los ven.',
  },
  'v9.set.why.partner': {
    en: 'The partner’s brand goes beside the customer’s on the covers; the access decides who sees what; the prerequisites are in Bring your data.',
    'pt-BR': 'A marca do parceiro vai ao lado da do cliente nas capas; o acesso define quem vê o quê; os pré-requisitos estão em Traga seus dados.',
    es: 'La marca del socio va junto a la del cliente en las portadas; el acceso define quién ve qué; los prerrequisitos están en Traer sus datos.',
  },
  'v9.set.why.assumptions': {
    en: 'Every figure the app assumes is listed here with its source, so a number on a page can always be explained.',
    'pt-BR': 'Todo número que o app assume está aqui com a sua origem, para que um número numa página sempre tenha explicação.',
    es: 'Cada cifra que la app asume está aquí con su origen, para que un número en una página siempre tenga explicación.',
  },
  'v9.set.why.budget': {
    en: 'A budget keeps the app’s own reads within what was agreed for the PoC: a notice at 80 % and the economy mode at 100 %.',
    'pt-BR': 'Um orçamento mantém as leituras do próprio app dentro do combinado para a PoC: um aviso em 80 % e o modo econômico em 100 %.',
    es: 'Un presupuesto mantiene las lecturas de la propia app dentro de lo acordado para la PoC: un aviso al 80 % y el modo económico al 100 %.',
  },
  'v9.set.why.move': {
    en: 'A PoC file carries everything prepared here to another environment; a new PoC starts from a clean slate.',
    'pt-BR': 'Um arquivo da PoC leva tudo o que foi preparado aqui para outro ambiente; uma nova PoC começa do zero.',
    es: 'Un archivo de la PoC lleva todo lo preparado aquí a otro entorno; una PoC nueva empieza desde cero.',
  },
  'v9.set.next': { en: 'Go to {name} →', 'pt-BR': 'Ir para {name} →', es: 'Ir a {name} →' },
  'v9.set.saveNext': { en: 'Save and go to {name} →', 'pt-BR': 'Salvar e ir para {name} →', es: 'Guardar e ir a {name} →' },
} satisfies Record<string, Entry>;
