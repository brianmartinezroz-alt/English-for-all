# English For All (EFA) — reglas para Claude

App de práctica de inglés hablado de Brian Martínez (maestro, CDMX). Alumnos adultos de México, la mayoría de nivel básico.

## Dónde vive y cómo se publica
- Este repo ES la app. Cada cambio en `main` se publica solo en Cloudflare (english-for-all.brianmartinezroz.workers.dev). GitHub Pages queda de respaldo.
- No hay paso de build: HTML/JS estático. Lo que subas a `main` lo ven los alumnos al instante; prueba antes de subir.
- `sw.js` cachea la app: si cambias archivos que el alumno ya tiene, sube la versión del caché para que les llegue.
- Las novedades para el alumno van en `novedades.js` (ventana flotante con X).
- Los servidores de Apps Script (`servidores/*.gs`) se editan aquí, pero NO se publican solos: Brian los pega en script.google.com y hace un despliegue nuevo. Dile siempre si un cambio necesita eso, con pasos numerados.
- Las voces se generan con el workflow "Voces de la app" (Kokoro, gratis) cuando cambia `voces/frases.json`.

## Reglas del producto
- La voz es lo que vende la app: el micrófono debe dejar terminar de hablar al alumno, aguantar pausas y tener botón de empezar/terminar.
- Idioma: Pre-A1 y A1 en español; desde A2 todo en inglés con vocabulario sencillo.
- El mapa vigente es el de ciudades reales (OpenStreetMap) y el pasaporte. El mapa viejo de plataformas isométricas ya no se usa.
- Fondo blanco con un poco de amarillo; botón principal = burbuja líquida.
- Los cadetes del HCM entran a EFA sin código; el público entra con código de invitación.
- Nunca borrar datos del alumno al cambiar de versión: rescatarlos ("mudanza, no incendio").

## Cómo hablarle a Brian
- Español de México, directo. Dinero siempre en pesos.
- Instrucciones técnicas: numeradas, completas, de una vez.
- No escribir llaves, contraseñas ni códigos de acceso en este repo (es público).
