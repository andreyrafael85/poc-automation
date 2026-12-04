import { type Entry } from './locales';

/**
 * PoC Automation 3.0 — 3.9.6, the fix of 3.9.5 (the owner's validation of the SRE Agent on 2026-12-04): the workflow runs as
 * the service user saved in Settings → Automation, and its e-mail goes out whether the agent answered or not.
 * Merged in `strings.ts`; every entry carries en, pt-BR and es. The workflow texts here end up inside a Jinja string literal:
 * no double quote, no backslash, no braces (a test checks it). Its values are not `as const`: with one more literal-typed
 * fragment the merged dictionary's type grew past what the compiler serialises (TS7056); the keys stay typed.
 */
export const v396Strings = {
  'help.whatsNew.i134': {
    en: '3.9.6 — The fix of 3.9.5. The SRE Agent workflow runs as the service user saved in Settings → Automation, and the policy shown there now includes ai:operator:execute, which running the agent needs. Its e-mail goes out whether the agent answered or not — with the agent’s reading, or with the note that there was none, and the PoC triage — so a failed agent no longer ends the run in error.',
    'pt-BR': '3.9.6 — A correção da 3.9.5. O workflow do Agente SRE roda como o usuário de serviço salvo em Configurações → Automação, e a política mostrada ali agora inclui ai:operator:execute, que rodar o agente exige. O e-mail sai com ou sem resposta do agente — com a leitura do agente, ou com o aviso de que não houve análise, e a triagem da PoC —, então uma falha do agente não termina mais a execução em erro.',
    es: '3.9.6 — La corrección de la 3.9.5. El workflow del Agente SRE se ejecuta como el usuario de servicio guardado en Configuración → Automatización, y la política que se muestra allí ahora incluye ai:operator:execute, que ejecutar el agente requiere. El correo sale con o sin respuesta del agente — con la lectura del agente, o con el aviso de que no hubo análisis, y el triaje de la PoC —, así que una falla del agente ya no termina la ejecución en error.',
  },

  // ------------------------------------------------------------------ who the SRE Agent runs as
  'sre.kit.actor.title': { en: 'Who the workflow runs as', 'pt-BR': 'Como quem o workflow roda', es: 'Como quién se ejecuta el workflow' },
  'sre.kit.actor.saved': {
    en: 'As the service user {name}, saved in Settings → Automation. It needs the policy shown there, with ai:operator:execute to run the agent. Whoever saves the workflow needs permission to use service users.',
    'pt-BR': 'Como o usuário de serviço {name}, salvo em Configurações → Automação. Ele precisa da política mostrada ali, com ai:operator:execute para rodar o agente. Quem salva o workflow precisa de permissão para usar usuários de serviço.',
    es: 'Como el usuario de servicio {name}, guardado en Configuración → Automatización. Necesita la política que se muestra allí, con ai:operator:execute para ejecutar el agente. Quien guarda el workflow necesita permiso para usar usuarios de servicio.',
  },
  'sre.kit.actor.none': {
    en: 'No service user is saved in Settings → Automation yet, so the workflow will run as whoever saves it — and that person needs ai:operator:execute to run the agent. Saving one there first is recommended.',
    'pt-BR': 'Ainda não há usuário de serviço salvo em Configurações → Automação, então o workflow vai rodar como quem o salvar — e essa pessoa precisa de ai:operator:execute para rodar o agente. Vale salvar um ali antes.',
    es: 'Todavía no hay un usuario de servicio guardado en Configuración → Automatización, así que el workflow se ejecutará como quien lo guarde — y esa persona necesita ai:operator:execute para ejecutar el agente. Conviene guardar uno allí antes.',
  },
  'sre.kit.actor.open': { en: 'Open Settings → Automation', 'pt-BR': 'Abrir Configurações → Automação', es: 'Abrir Configuración → Automatización' },

  // ------------------------------------------------------------------ the workflow, when a task gives nothing
  'sre.wf.triageMissing': {
    en: 'The PoC triage gave no context for this problem this time; start from the problem itself.',
    'pt-BR': 'Desta vez a triagem da PoC não trouxe contexto para este problema; parta do próprio problema.',
    es: 'Esta vez el triaje de la PoC no entregó contexto para este problema; parta del propio problema.',
  },
  'sre.wf.triageHeading': { en: '### PoC triage', 'pt-BR': '### Triagem da PoC', es: '### Triaje de la PoC' },
} satisfies Record<string, Entry>;
