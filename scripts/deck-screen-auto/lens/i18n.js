/**
 * PoC Automation Lens — its own words in the app's three languages (0.2.3, 2026-12-05; the owner: the lens "precisa ter na
 * parte superior … a opção de escolher o idioma para acompanhar o app", English, Português, Español).
 *
 * One dictionary for the lens page, the consent window and the capture log. Text only: every value is set with
 * `textContent` (never markup), so a plan or a page can never write into the lens. The choice is kept in the lens's own
 * storage; with nothing saved, the browser's language decides (pt → Português, es → Español, anything else → English).
 * The consent window opens in the language of the app that asks, when it says one (one of the three, nothing else).
 * Values are positive and hedged, like the app's (AGENTS.md rule 13); a test checks the three languages and placeholders.
 */
'use strict';

(() => {
  // Loaded in <head>: the page stays hidden until its language is set (at most 600 ms, so a failure never leaves it blank).
  if (typeof document !== 'undefined') {
    document.documentElement.classList.add('i18n-pending');
    setTimeout(() => document.documentElement.classList.remove('i18n-pending'), 600);
  }

  const LOCALES = ['en', 'pt-BR', 'es'];
  /** The names the app's own language menu shows (`LOCALE_LABELS`), each in its own language. */
  const LABELS = { en: 'English', 'pt-BR': 'Português', es: 'Español' };
  const STORE_KEY = 'lensLocale';

  const STRINGS = {
    // ---- the bar (both pages)
    'lens.title': { en: 'PoC Automation · Lens', 'pt-BR': 'PoC Automation · Lente', es: 'PoC Automation · Lente' },
    'bar.lens': { en: 'Lens · real screens for the deck', 'pt-BR': 'Lente · telas reais para o deck', es: 'Lente · pantallas reales para el deck' },
    'bar.consent': { en: 'Lens · capture request', 'pt-BR': 'Lente · pedido de captura', es: 'Lente · solicitud de captura' },
    'bar.language': { en: 'Language', 'pt-BR': 'Idioma', es: 'Idioma' },
    'bar.version': { en: 'version {v}', 'pt-BR': 'versão {v}', es: 'versión {v}' },

    // ---- the lens page
    'hero.title': { en: 'Real PoC screens, no hand-made screenshots', 'pt-BR': 'Telas reais da PoC, sem print à mão', es: 'Pantallas reales de la PoC, sin capturas a mano' },
    'hero.lead1': { en: 'The simplest way is through the app: ', 'pt-BR': 'O jeito mais simples é pelo app: ', es: 'La forma más sencilla es por la app: ' },
    'hero.path': {
      en: 'SE Report → Tech Wrapup Auto → Capture the screens with the lens',
      'pt-BR': 'Relatório SE → Tech Wrapup Auto → Capturar as telas com a Lente',
      es: 'Informe del SE → Tech Wrapup Auto → Capturar las pantallas con la Lente',
    },
    'hero.lead2': {
      en: '. The tab sends the plan, the lens takes the pictures and the screens come back on their own. This page is the manual mode and the diagnostic.',
      'pt-BR': '. A guia manda o roteiro, a Lente fotografa e as telas voltam sozinhas. Esta página é o modo manual e o diagnóstico.',
      es: '. La pestaña envía el guion, la Lente toma las fotos y las pantallas vuelven solas. Esta página es el modo manual y el diagnóstico.',
    },
    'step1.t': { en: '1 · Plan', 'pt-BR': '1 · Roteiro', es: '1 · Guion' },
    'step1.s': { en: 'the .json file the Tech Wrapup Auto tab downloads', 'pt-BR': 'o arquivo .json que a guia Tech Wrapup Auto baixa', es: 'el archivo .json que descarga la pestaña Tech Wrapup Auto' },
    'step2.t': { en: '2 · Capture', 'pt-BR': '2 · Captura', es: '2 · Captura' },
    'step2.s': { en: 'a lens window goes through the screens with your session', 'pt-BR': 'uma janela da Lente passa pelas telas com a sua sessão', es: 'una ventana de la Lente recorre las pantallas con su sesión' },
    'step3.t': { en: '3 · Package', 'pt-BR': '3 · Pacote', es: '3 · Paquete' },
    'step3.s': { en: 'the downloaded .zip goes back to the tab, which builds the deck', 'pt-BR': 'o .zip baixado volta para a guia, que monta o deck', es: 'el .zip descargado vuelve a la pestaña, que arma el deck' },

    'plan.h': { en: 'Plan', 'pt-BR': 'Roteiro', es: 'Guion' },
    'plan.pick': { en: 'Choose the plan (.json)', 'pt-BR': 'Escolher o roteiro (.json)', es: 'Elegir el guion (.json)' },
    'plan.pickHint': {
      en: 'the file the Tech Wrapup Auto tab downloads under “Manual path”',
      'pt-BR': 'o arquivo que a guia Tech Wrapup Auto baixa em “Caminho manual”',
      es: 'el archivo que la pestaña Tech Wrapup Auto descarga en “Camino manual”',
    },
    'plan.none': { en: 'No plan loaded yet.', 'pt-BR': 'Nenhum roteiro carregado ainda.', es: 'Todavía no hay guion cargado.' },
    'plan.screens': { en: '{n} screens', 'pt-BR': '{n} telas', es: '{n} pantallas' },
    'plan.id': { en: 'plan {id}', 'pt-BR': 'roteiro {id}', es: 'guion {id}' },
    'plan.date': { en: 'generated {date}', 'pt-BR': 'gerado em {date}', es: 'generado el {date}' },
    'plan.old': {
      en: '{days} days old — generate it again in the tab before capturing',
      'pt-BR': 'de {days} dias atrás — gere de novo na guia antes de capturar',
      es: 'de hace {days} días — vuelva a generarlo en la pestaña antes de capturar',
    },
    'plan.refused': { en: 'refused', 'pt-BR': 'recusado', es: 'rechazado' },
    'plan.unread': { en: 'not read', 'pt-BR': 'não lido', es: 'no leído' },

    'capture.h': { en: 'Capture', 'pt-BR': 'Captura', es: 'Captura' },
    'capture.all': { en: 'Capture all', 'pt-BR': 'Capturar todas', es: 'Capturar todas' },
    'capture.orOnly': { en: 'or only', 'pt-BR': 'ou só', es: 'o solo' },
    'capture.pickAria': { en: 'Screen', 'pt-BR': 'Tela', es: 'Pantalla' },
    'capture.one': { en: 'Capture this one', 'pt-BR': 'Capturar esta', es: 'Capturar esta' },
    'capture.discreet': {
      en: 'Discreet capture, in the background',
      'pt-BR': 'Captura discreta, em segundo plano',
      es: 'Captura discreta, en segundo plano',
    },
    'capture.discreetHint': {
      en: 'On the first screen the lens tries where its window can work without getting in your way — behind your windows, at the edge of the screen, small in a corner, minimized — and keeps the first that paints. An empty or repeated picture is taken again in front; if a picture takes too long, the rest of the run is taken in front. The first screen is also taken in front once, to compare.',
      'pt-BR': 'Na primeira tela a Lente testa onde a janela dela pode trabalhar sem atrapalhar — atrás das suas janelas, na borda da tela, pequena num canto, minimizada — e fica com a primeira que desenha. Uma foto vazia ou repetida é tirada de novo na frente; se uma foto demorar, o resto da rodada é tirado na frente. A primeira tela também é tirada na frente uma vez, para comparar.',
      es: 'En la primera pantalla la Lente prueba dónde su ventana puede trabajar sin estorbar — detrás de sus ventanas, en el borde de la pantalla, pequeña en una esquina, minimizada — y se queda con la primera que dibuja. Una foto vacía o repetida se toma de nuevo al frente; si una foto tarda, el resto de la ronda se toma al frente. La primera pantalla también se toma al frente una vez, para comparar.',
    },
    'capture.hint': {
      en: 'Without the discreet capture, keep the lens window in front while it works: Chrome does not paint a covered window. At the end, the .zip package is downloaded.',
      'pt-BR': 'Sem a captura discreta, deixe a janela da Lente na frente enquanto ela trabalha: o Chrome não desenha uma janela coberta. No fim, o pacote .zip é baixado.',
      es: 'Sin la captura discreta, deje la ventana de la Lente al frente mientras trabaja: Chrome no dibuja una ventana tapada. Al final se descarga el paquete .zip.',
    },
    'col.screen': { en: 'Screen', 'pt-BR': 'Tela', es: 'Pantalla' },
    'col.landing': { en: 'Landing', 'pt-BR': 'Chegada', es: 'Llegada' },
    'col.labels': { en: 'Labels', 'pt-BR': 'Rótulos', es: 'Etiquetas' },
    'col.time': { en: 'Time', 'pt-BR': 'Tempo', es: 'Tiempo' },
    'row.labels': { en: '{found} of {wanted}', 'pt-BR': '{found} de {wanted}', es: '{found} de {wanted}' },
    'status.ok': { en: 'arrived', 'pt-BR': 'chegou', es: 'llegó' },
    'status.skipped': { en: 'skipped', 'pt-BR': 'pulada', es: 'omitida' },
    'status.unresolved_link': { en: 'link with no screen', 'pt-BR': 'link sem tela', es: 'enlace sin pantalla' },
    'status.unexpected_page': { en: 'another screen', 'pt-BR': 'outra tela', es: 'otra pantalla' },
    'status.session_lost': { en: 'session ended', 'pt-BR': 'sessão encerrada', es: 'sesión cerrada' },
    'status.error': { en: 'did not come back', 'pt-BR': 'não voltou', es: 'no volvió' },
    'log.summary': { en: 'Capture log', 'pt-BR': 'Registro da captura', es: 'Registro de la captura' },

    'diag.h': { en: 'App diagnostic on the tenant', 'pt-BR': 'Diagnóstico do app no tenant', es: 'Diagnóstico de la app en el tenant' },
    'diag.body': {
      en: 'Opens the Settings page of the deployed PoC Automation and measures what the app reaches: the bridge to the lens, what the iframe allows and the tenant. It clicks nothing and downloads a .json report.',
      'pt-BR': 'Abre a página de Configurações do PoC Automation já implantado e mede o que o app alcança: a ponte com a Lente, o que o iframe permite e o tenant. Não clica em nada e baixa um relatório .json.',
      es: 'Abre la página de Configuración del PoC Automation ya desplegado y mide lo que alcanza la app: el puente con la Lente, lo que permite el iframe y el tenant. No hace clic en nada y descarga un informe .json.',
    },
    'diag.run': { en: 'Run the diagnostic', 'pt-BR': 'Rodar o diagnóstico', es: 'Ejecutar el diagnóstico' },
    'footer.privacy': {
      en: 'The lens uses the session you already have open. It does not read cookies or passwords, does not click and sends nothing anywhere.',
      'pt-BR': 'A Lente usa a sessão que você já tem aberta. Não lê cookies nem senhas, não clica e não envia nada para lugar nenhum.',
      es: 'La Lente usa la sesión que ya tiene abierta. No lee cookies ni contraseñas, no hace clic y no envía nada a ninguna parte.',
    },

    // ---- the capture log (the page's own lines and the engine's)
    'log.downloaded': { en: 'package downloaded: {name}', 'pt-BR': 'pacote baixado: {name}', es: 'paquete descargado: {name}' },
    'log.stopped': { en: 'stopped: {reason}', 'pt-BR': 'parou: {reason}', es: 'se detuvo: {reason}' },
    'log.diagStopped': { en: 'diagnostic stopped: {reason}', 'pt-BR': 'o diagnóstico parou: {reason}', es: 'el diagnóstico se detuvo: {reason}' },
    'log.shot': { en: '{n}/{total} {id} …', 'pt-BR': '{n}/{total} {id} …', es: '{n}/{total} {id} …' },
    'log.result': {
      en: '   {status} · {found}/{wanted} labels · {masks} suggested masks',
      'pt-BR': '   {status} · {found}/{wanted} rótulos · {masks} máscaras sugeridas',
      es: '   {status} · {found}/{wanted} etiquetas · {masks} máscaras sugeridas',
    },
    'log.sessionLost': {
      en: '   the session went back to the sign-in: sign in to the tenant in this browser and run it again.',
      'pt-BR': '   a sessão voltou para o login: entre no tenant neste navegador e rode de novo.',
      es: '   la sesión volvió al inicio de sesión: entre al tenant en este navegador y vuelva a ejecutar.',
    },
    'log.offTenant': {
      en: '   the page left the tenant: the batch stopped and nothing of it was kept.',
      'pt-BR': '   a página saiu do tenant: o lote parou e nada dela foi guardado.',
      es: '   la página salió del tenant: el lote se detuvo y no se guardó nada de ella.',
    },
    'log.done': { en: 'done: {ok} of {total} screens', 'pt-BR': 'pronto: {ok} de {total} telas', es: 'listo: {ok} de {total} pantallas' },
    'log.discreet': {
      en: 'discreet capture: {background} in the background, {front} brought to the front · background × front: {diff} %',
      'pt-BR': 'captura discreta: {background} em segundo plano, {front} trazidas para a frente · segundo plano × frente: {diff} %',
      es: 'captura discreta: {background} en segundo plano, {front} traídas al frente · segundo plano × frente: {diff} %',
    },
    'log.placement': {
      en: '   where the window worked in the background: {placement}',
      'pt-BR': '   onde a janela trabalhou em segundo plano: {placement}',
      es: '   dónde trabajó la ventana en segundo plano: {placement}',
    },
    'log.placementNone': {
      en: '   no window position was painted in the background: the rest is taken in front',
      'pt-BR': '   nenhuma posição da janela foi desenhada em segundo plano: o resto é tirado na frente',
      es: '   ninguna posición de la ventana se dibujó en segundo plano: el resto se toma al frente',
    },
    'log.gaveUp': {
      en: '   a background picture took too long: from here on the screens are taken in front',
      'pt-BR': '   uma foto em segundo plano demorou: daqui em diante as telas são tiradas na frente',
      es: '   una foto en segundo plano tardó: desde aquí las pantallas se toman al frente',
    },
    'log.loading': {
      en: '   the screen was still loading when its picture was taken: it waits for a look in the tab',
      'pt-BR': '   a tela ainda carregava quando a foto foi tirada: ela espera uma revisão na guia',
      es: '   la pantalla todavía cargaba cuando se tomó la foto: espera una revisión en la pestaña',
    },
    'log.window': { en: '   the screen showed: {window}', 'pt-BR': '   a tela mostrou: {window}', es: '   la pantalla mostró: {window}' },
    'log.noData': {
      en: '   a panel showed "No data available": it waits for a look in the tab',
      'pt-BR': '   um painel mostrou "No data available": ela espera uma revisão na guia',
      es: '   un panel mostró "No data available": espera una revisión en la pestaña',
    },
    'log.notFound': {
      en: '   the page says it was not found (a plan from before?): it waits for a look — generate the plan again in the tab',
      'pt-BR': '   a página diz que não foi encontrada (um roteiro antigo?): ela espera uma revisão — gere o roteiro de novo na guia',
      es: '   la página dice que no se encontró (¿un guion anterior?): espera una revisión — vuelva a generar el guion en la pestaña',
    },
    'log.plan': { en: 'plan {id} of {date}', 'pt-BR': 'roteiro {id} de {date}', es: 'guion {id} del {date}' },
    'log.planOld': {
      en: 'this plan is {days} days old: generate it again in the tab before capturing, its screens may have changed',
      'pt-BR': 'este roteiro tem {days} dias: gere de novo na guia antes de capturar, as telas podem ter mudado',
      es: 'este guion tiene {days} días: vuelva a generarlo en la pestaña antes de capturar, las pantallas pueden haber cambiado',
    },
    'log.openingApp': { en: 'opening the app on the tenant…', 'pt-BR': 'abrindo o app no tenant…', es: 'abriendo la app en el tenant…' },
    'log.diagDone': { en: 'diagnostic done', 'pt-BR': 'diagnóstico pronto', es: 'diagnóstico listo' },

    // ---- the consent window
    'consent.title': { en: 'PoC Automation · allow the capture?', 'pt-BR': 'PoC Automation · permitir a captura?', es: 'PoC Automation · ¿permitir la captura?' },
    'consent.h': { en: 'Allow the capture?', 'pt-BR': 'Permitir a captura?', es: '¿Permitir la captura?' },
    'consent.body': {
      en: 'A Dynatrace app asks to take pictures of the tenant’s screens in this browser, with your session. The pictures go back only to it; nothing is sent anywhere else.',
      'pt-BR': 'Um app da Dynatrace pede para fotografar telas do tenant neste navegador, com a sua sessão. As fotos voltam só para ele; nada é enviado a outro lugar.',
      es: 'Una app de Dynatrace pide fotografiar pantallas del tenant en este navegador, con su sesión. Las fotos vuelven solo a ella; no se envía nada a otro lugar.',
    },
    'consent.app': { en: 'App', 'pt-BR': 'App', es: 'App' },
    'consent.tenant': { en: 'Tenant', 'pt-BR': 'Tenant', es: 'Tenant' },
    'consent.screens': { en: 'Screens', 'pt-BR': 'Telas', es: 'Pantallas' },
    'consent.once': { en: 'Allow this time', 'pt-BR': 'Permitir desta vez', es: 'Permitir esta vez' },
    'consent.always': { en: 'Always allow for this app', 'pt-BR': 'Sempre permitir para este app', es: 'Permitir siempre para esta app' },
    'consent.refuse': { en: 'Refuse', 'pt-BR': 'Recusar', es: 'Rechazar' },
    'consent.hint': {
      en: '“Always” holds only for this app on this tenant. A lens window will open and go through the screens on its own; keep it in front until it finishes.',
      'pt-BR': '“Sempre” vale só para este app neste tenant. Uma janela da Lente vai abrir e passar pelas telas sozinha; deixe-a na frente até terminar.',
      es: '“Siempre” vale solo para esta app en este tenant. Se abrirá una ventana de la Lente que recorrerá las pantallas sola; manténgala al frente hasta que termine.',
    },
  };

  /** One of the three languages, or null for anything else (a value from an app or from storage is never trusted). */
  const pick = (value) => (typeof value === 'string' && LOCALES.includes(value) ? value : null);

  /** The browser's language, folded onto the three. */
  const fromBrowser = (tag) => {
    const lower = String(tag ?? '').toLowerCase();
    if (lower.startsWith('pt')) return 'pt-BR';
    if (lower.startsWith('es')) return 'es';
    return 'en';
  };

  const has = (key) => Object.prototype.hasOwnProperty.call(STRINGS, key);

  /** The text of a key in a language (English when that language lacks it), with its {placeholders} filled. */
  const t = (locale, key, vars = {}) => {
    const entry = STRINGS[key];
    const text = entry === undefined ? key : (entry[pick(locale) ?? 'en'] ?? entry.en);
    return text.replace(/\{(\w+)\}/g, (whole, name) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole));
  };

  const storage = () => globalThis.chrome?.storage?.local ?? null;

  /** The saved choice, or null (nothing saved, or no storage here). */
  async function stored() {
    const area = storage();
    if (area === null) return null;
    try {
      const got = await area.get(STORE_KEY);
      return pick(got?.[STORE_KEY]);
    } catch {
      return null;
    }
  }

  async function save(locale) {
    const area = storage();
    const value = pick(locale);
    if (area === null || value === null) return;
    try {
      await area.set({ [STORE_KEY]: value });
    } catch {
      // Not kept: the page still shows the chosen language until it closes.
    }
  }

  /** Writes a language into a page: `data-i18n` (text), `data-i18n-aria` (aria-label), the title and `<html lang>`. */
  function apply(locale, root = document) {
    const lang = pick(locale) ?? 'en';
    for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(lang, el.getAttribute('data-i18n'));
    for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(lang, el.getAttribute('data-i18n-aria')));
    const titleKey = document.documentElement.getAttribute('data-i18n-title');
    if (titleKey !== null) document.title = t(lang, titleKey);
    document.documentElement.lang = lang;
    const select = document.getElementById('lang');
    if (select !== null) {
      if (select.options.length === 0) {
        for (const code of LOCALES) {
          const option = document.createElement('option');
          option.value = code;
          option.textContent = LABELS[code];
          option.lang = code;
          select.append(option);
        }
      }
      select.value = lang;
    }
    return lang;
  }

  /**
   * Starts a page in its language: `preferred` (the app's, for the consent window) wins, then the saved choice, then the
   * browser's. The page shows once its language is set (`html.i18n-pending`, added when this file loads, hides it until then).
   * A change in the language menu is saved and applied; `onChange` runs after every apply, the first one included.
   */
  async function boot({ preferred = null, onChange = () => undefined } = {}) {
    const reveal = () => document.documentElement.classList.remove('i18n-pending');
    let current = apply(pick(preferred) ?? fromBrowser(globalThis.navigator?.language));
    if (pick(preferred) === null) {
      const saved = await stored();
      if (saved !== null) current = apply(saved);
    }
    reveal();
    onChange(current);
    document.getElementById('lang')?.addEventListener('change', (event) => {
      current = apply(pick(event.target.value) ?? 'en');
      void save(current);
      onChange(current);
    });
    return { locale: () => current };
  }

  globalThis.PvsLensI18n = { LOCALES, LABELS, STORE_KEY, STRINGS, pick, fromBrowser, has, t, stored, save, apply, boot };
})();
