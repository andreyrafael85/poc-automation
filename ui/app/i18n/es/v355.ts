/** Spanish (es) for the keys of `i18n/v355.ts` (3.8.5; translated from en and pt-BR, reviewed by tests). */
export const es_v355: Readonly<Record<string, string>> = {
  "prt.read.running": "Leyendo la pantalla: localizando las etiquetas a las que pertenecen los pines…",
  "prt.read.found": "Pines posicionados automáticamente en {count} etiquetas de la pantalla. Una lectura sin etiqueta encontrada aparece debajo de la leyenda, sin número.",
  "prt.read.none": "No se encontró con seguridad ninguna etiqueta de esta pantalla: sus lecturas van debajo de la leyenda, sin pines. Aún puede posicionar pines en el editor.",
  "prt.ed.place.progress": "{confirmed} de {total} pines en su lugar (la lectura los posicionó en las etiquetas que encontró). Para añadir uno que no encontró, elija \"Posicionar\" y haga clic en el punto, o \"Está bien aquí\" cuando la estimación sea correcta. Un pin en posición estimada no se dibuja; el deck se lee mejor con {min} o más.",
  "prt.ed.place.button": "Posicionar {n}",
  "prt.ed.place.waiting": "Haga clic en el punto del {n}",
  "prt.ed.place.confirm": "Está bien aquí",
  "prt.ed.place.inPlace": "en su lugar",
  "prt.ed.place.now": "Haga clic en la pantalla donde va el pin {n}.",
  "prt.ed.place.next": "Pin {n} posicionado. Ahora el {next}: haga clic en su punto.",
  "prt.ed.place.done": "Pin {n} posicionado. Todos los pines están en su lugar.",
  "prt.ed.place.confirmed": "Pin {n} confirmado donde está.",
  "prt.ed.place.same": "El pin ya está ahí.",
  "prt.deck.appendix": "Incluir el apéndice técnico (metodología y las consultas detrás de cada número)",
  "help.whatsNew.i97": "3.5.5 — Pruebas reales que posicionan sus propios pines: al añadir una pantalla, el app la lee en segundo plano y encuentra las etiquetas de la propia plataforma a las que pertenece cada pin (\"Root cause\", el ID del problema, \"Error rate\", el nombre del servicio…), dibujando el texto en la tipografía de la plataforma y comparándolo con la imagen, en el navegador, sin enviar nada a ningún lugar. Un pin solo se dibuja en una etiqueta encontrada con seguridad (o posicionada por usted en el editor); lo que diría un pin no encontrado va debajo de la leyenda como línea sin número — nunca un pin en un área vacía o en la columna equivocada. La pantalla cuyo nombre o ID de problema se encuentra queda verificada por sí sola. Las pantallas añadidas antes se leen una vez. Una pantalla añadida sin el menú de la plataforma ya no se corta en el borde izquierdo. Las páginas de metodología y consultas pasaron a ser una opción, desactivada por defecto (\"Incluir el apéndice técnico\").",
};
