/** Spanish (es) for the keys of `i18n/v357.ts` (3.8.5; translated from en and pt-BR, reviewed by tests). */
export const es_v357: Readonly<Record<string, string>> = {
  "cap.pin2.busiestDay": "Día más cargado: {day} — {value} problemas",
  "cap.pin2.affected": "Afectada: {name} y {count} entidades en total",
  "cap.pin2.caller": "Llama a la causa raíz: {name} — {value}",
  "cap.pin2.k8s": "Dónde se ejecutó: {value}",
  "cap.d.cal.summary": "El período en una frase: cuántos problemas comenzaron, el promedio diario y el día y la franja más cargados.",
  "cap.d.rca.caller": "Los servicios que llaman a la causa raíz, con las fallas medidas en sus traces durante el incidente.",
  "cap.d.rca.k8s": "El cluster, namespace y workload en que se ejecutó el incidente, vinculados a él por Smartscape.",
  "prt.deck.readingScreens": "Leyendo {count} pantalla(s) para posicionar sus pines — el deck estará listo para descargar en cuanto termine la lectura.",
  "prt.pin.problem.events": "Eventos: todas las señales del incidente agrupadas en un solo problema por Dynatrace Intelligence — una notificación, no una por síntoma",
  "prt.pin.problem.automation": "Remediación: el problema disparó por sí solo un workflow de AutomationEngine — la respuesta comienza antes de que alguien abra un ticket",
  "prt.read.cropped": "Esta pantalla se recortó para encajar al añadirla: pueden faltar etiquetas en los bordes. Para leerla completa y obtener más pines, use \"Reemplazar\" con la captura completa.",
  "help.whatsNew.i99": "3.5.7 — Los pines, revisados. Tech Wrapup: en el calendario de Dynatrace Intelligence el pin del día más cargado queda justo después de su total y el de la franja más cargada dentro de su propia celda, con la frase del período como nuevo pin; en la ruta de la causa raíz la entidad afectada se lee con cuántas alcanzó el problema, y los nuevos pines muestran quién llama a la causa raíz (con las fallas medidas) y dónde se ejecutó en Kubernetes; en la cadena de valor los pines ya no cubren los íconos de los pasos. Pruebas reales: la pantalla del problema gana dos pines que la lectura encuentra en cualquier pantalla — los eventos agrupados en el problema y la remediación que disparó; el deck espera a que se lean todas las pantallas (\"Leyendo N pantallas…\"); y una pantalla recortada al añadirla (antes de la 3.5.5) lo indica, con el camino para leerla completa.",
};
