# Pendiente: traducir al español el texto que solo está en japonés

Reanudado el 25-12-2026. Desde ese día, donde el plan dice Sonnet 5.5 u Opus 5.5 se usan **Sonnet 5.6** y **Opus 5.6**.

**Terminado el 26-12-2026.** No queda ningún texto pendiente.

- **Ejemplos:** 44.113 de 44.113. Incluye 4.497 diálogos y paráfrasis con «→» que el plan no contaba.
- **Explicaciones:** 16.235 de 16.235, en `data/translations/es.json`.
- Los 28 textos que los modelos no lograban pasar y 64 ejemplos cortos (contracciones, frases con inglés
  intercalado) los tradujo Opus 5.6 a mano. Las comprobaciones que no se les aplican están en `allowedChecks`.
- Siguen en japonés a propósito los kanji sueltos y los originales en man'yōgana de los poemas.

Lo que sigue es el plan original, del 16-12-2026.

## El problema

La edición en español traduce el inglés que escribió cada fuente. Pero hay texto que la
fuente solo trae en japonés, y la edición en inglés lo tradujo con un modelo: GPT-6 Luna en
el proyecto original de bee-san, y Claude Haiku 5.5 para lo añadido aquí. En `/es/` ese texto
se queda en japonés. No traducimos la traducción inglesa para no hacer una traducción de una
traducción automática.

La solución acordada es traducir **del japonés al español**, pasando la traducción inglesa
solo como referencia (el japonés manda).

## 1. Ejemplos (frases de ejemplo sin traducción en la fuente)

- **Cuántos:** unos 39.300 textos únicos. Sobre todo son de NINJAL, HJGP, Nihongo no Sensei,
  Edewakaru, Bunpou, Nihongo NET y Kurabete.
- **Cómo:** Claude Haiku 5.5 traduce, Haiku filtra y Claude Sonnet 5.5 revisa lo que el
  filtro marca como dudoso (y una muestra del 3 %).
- **Prueba hecha (300 ejemplos):**
  - 294 aceptados: Sonnet dio 87 por buenos y corrigió 17, y el resto pasó el filtro.
  - Las 6 que fallaron eran tablas de contracciones ("読んでいる → 読んでる"). Ahora los
    ejemplos con "→" se quedan en japonés.
  - La calidad de la muestra es buena.
- **Coste estimado:** unos 50 $ equivalentes en API (no se pagan aparte; salen del plan). Es
  más o menos el 10 % de la semana más intensa de la traducción al español.
- **Avance:** se empezó la traducción completa y se paró a los 9 minutos.
  - Hay unas 6.350 frases traducidas que aún no han pasado el filtro ni la revisión.
  - No se publican hasta pasarlo.
  - Al reanudar, el script sigue desde donde quedó.
- **Tiempo:** unas 5–6 horas con 6 procesos en paralelo.

Para reanudar:

```
PYTHONUTF8=1 PYTHONUNBUFFERED=1 PYTHONPATH=src .venv/Scripts/python scripts/translate_spanish.py \
  --snapshot website/data --reviewer sonnet --kind ja-sentence --workers 6
```

Para ver el estado: añadir `--report` al mismo comando.

Un ejemplo sin traducir no bloquea el build: se queda en japonés hasta que se traduzca.

## 2. Explicaciones escritas en japonés

- **Cuántas:** unos 16.000 textos, con 1,33 millones de caracteres japoneses. Sobre todo son de
  Edewakaru, HJGP, NINJAL, Kurabete, Nihongo no Sensei, Kurabete Joshi y Nihongo NET.
- **Cómo:** son explicaciones largas y con matices, así que debe traducir **Sonnet 5.5** (no
  Haiku). Después Haiku filtra y Sonnet revisa, con el inglés como referencia.
- **Coste estimado:** 150–200 $ equivalentes, más o menos el 35–45 % de la semana más intensa.
- **Antes de lanzar todo:** hacer una prueba con unos 100 textos para medir la calidad y el
  coste reales.
- **Falta programarlo:**
  - un tipo de petición nuevo en `src/bugd/spanish.py` para los campos en japonés
    (explicación, matiz, notas y los campos de `ninjalEntry`);
  - su prompt en `scripts/translate_spanish.py`;
  - mostrar el resultado en `/es/` en lugar del japonés, con el original en un desplegable.

## Orden propuesto

1. Terminar los ejemplos (punto 1).
2. Prueba de 100 explicaciones, revisarla y decidir.
3. Traducir las explicaciones (punto 2), quizá en otra semana para repartir el límite.

## Cambios locales sin desplegar

Además de esto, hay cambios hechos en local que aún no se han desplegado:

- La fuente みんなの日本語 初級 ya no lleva "Notas gramaticales" en el nombre.
- En `/en/`, cuando de una fuente inglesa solo se tradujeron ejemplos, la etiqueta dice
  "Examples translated" y no aparece el desplegable del original.
- El soporte para traducir ejemplos japoneses al español (`ja-sentence`).
