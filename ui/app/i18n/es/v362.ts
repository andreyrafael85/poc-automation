/** Spanish (es) for the keys of `i18n/v362.ts` (3.8.5; translated from en and pt-BR, reviewed by tests). */
export const es_v362: Readonly<Record<string, string>> = {
  "catalog.purpose.rum.funnel": "El embudo de experiencia por aplicación, solo usuarios reales: todas las acciones de los usuarios, las acciones sin frustración (satisfechas o toleradas) y las satisfechas, según el nivel de experiencia que la plataforma asigna a cada acción; y las solicitudes, las respondidas sin 4xx ni 5xx y las que tienen alguno. Cada escalón es parte del anterior, en la misma unidad.",
  "exp.funnel.title": "De la acción a la experiencia satisfecha",
  "exp.funnel.subtitle": "Lo que los usuarios reales hicieron en el período en {apps} aplicaciones, cada escalón parte del anterior — el nivel de experiencia que Dynatrace asigna a cada acción.",
  "exp.funnel.unit.actions": "Acciones de usuarios",
  "exp.funnel.unit.requests": "Solicitudes",
  "exp.funnel.step.actions": "Todas las acciones",
  "exp.funnel.step.notFrustrated": "Sin frustración",
  "exp.funnel.step.satisfied": "Satisfechas",
  "exp.funnel.step.requests": "Todas las solicitudes",
  "exp.funnel.step.requestsOk": "Respondidas sin 4xx/5xx",
  "exp.funnel.drop.frustrated": "−{count} con frustración",
  "exp.funnel.drop.tolerating": "−{count} toleradas",
  "exp.funnel.drop.failed": "−{count} con 4xx/5xx",
  "exp.funnel.worst": "Dónde mirar primero: {app} — {count} de sus {actions} acciones con frustración ({pct} %).",
  "exp.funnel.legend": "Dynatrace clasifica cada acción del usuario como satisfecha, tolerada o frustrada según su duración y sus errores; el embudo suma las aplicaciones del período (rum.funnel, métricas dt.frontend.*, usuarios reales). Cuenta acciones de usuarios, la unidad que clasifica la plataforma.",
  "help.whatsNew.i104": "3.6.2 — El embudo de Experiencia y medidores nuevos. Experiencia digital abre con un embudo de lo que hicieron los usuarios reales: todas las acciones, las sin frustración y las satisfechas — el nivel de experiencia que Dynatrace asigna a cada acción —, cada escalón parte del anterior, junto a las solicitudes respondidas sin 4xx ni 5xx y la aplicación a mirar primero. Todos los medidores del app — el encabezado de la Visión general, la postura de Dynatrace Intelligence, los anillos de cada página y los Core Web Vitals — pasan a ser un arco de segmentos encendido hasta la lectura, como las barras de marcas de la v6; las tarjetas de valor más antiguas quedaron planas como las demás.",
};
