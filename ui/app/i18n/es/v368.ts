/** Spanish (es) for the keys of `i18n/v368.ts` (3.8.5; translated from en and pt-BR, reviewed by tests). */
export const es_v368: Readonly<Record<string, string>> = {
  "catalog.purpose.log.errors.grouped": "Los registros de error de todos los buckets legibles en el período seleccionado, agrupados por mensaje — números escritos como # e ids como <id>, para que un error repetido cuente como uno —, con cuántas veces apareció cada uno, cuándo se vio por última vez y en cuántos hosts. Los 12 vistos más recientemente; una lista de conteos, nunca sumada.",
  "v6.logconsole.col.last": "Última vez",
  "v6.logconsole.col.origin": "Origen",
  "v6.logconsole.col.message": "Mensaje",
  "v6.logconsole.col.count": "Conteo",
  "v6.logconsole.hosts": "{n} hosts",
  "v6.logconsole.countAria": "Apareció {n} veces en el período",
  "v6.logconsole.atLeast": "≥ {n}",
  "v6.logconsole.noneWindow": "Ningún registro de error en el período seleccionado.",
  "v6.logconsole.grouped": "Los {shown} errores vistos más recientemente en el período seleccionado, cada uno con cuántas veces apareció (log.errors.grouped). Los números en un mensaje aparecen como # y los ids como <id>, para que un error repetido se cuente junto; los conteos no se suman.",
  "v6.logconsole.groupedTotal": "Los {shown} errores vistos más recientemente en el período seleccionado, cada uno con cuántas veces apareció (log.errors.grouped). Los números en un mensaje aparecen como # y los ids como <id>, para que un error repetido se cuente junto; los conteos no se suman. En los últimos 30 minutos: {total} registros de error en total (log.quality).",
  "assumption.consumption.lab.errorCountPerHour": "Tenant de laboratorio: GiB de logs que el conteo de la consola de Logs lee por hora de período",
  "assumption.consumption.lab.errorCountPerHour.basis": "Medido el 2026-11-22: 1,72 GiB en 24 horas; crece con el período y con los logs por hora del tenant.",
  "help.whatsNew.i110": "3.6.8 — Más limpio para el cliente, más cerca de v6. El modo ejecutivo ya no muestra Configuración: la última etapa sale del menú, y la app muestra al cliente solo las funcionalidades. En Logs, cada uno de los errores más recientes gana el conteo de cuántas veces apareció en el período seleccionado, con las repeticiones agrupadas. Y los mapas — la pila, quién llama a quién, la ruta del RCA — adoptan los tonos calmos de los paneles v6, con la luz y la causa raíz en turquesa.",
};
