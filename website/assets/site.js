"use strict";

const root = document.body.dataset.root || "";
const english = document.body.dataset.english === "true";
const spanish = document.body.dataset.edition === "es";
const edition = spanish ? "es/" : english ? "en/" : "";
const search = document.querySelector("#grammar-search");

// The Spanish edition's interface text; the other editions use the English keys.
const SPANISH = {
  "Also ": "También ", "source": "fuente", "sources": "fuentes", "Read explanations →": "Leer explicaciones →",
  "grammar entry": "entrada gramatical", "grammar entries": "entradas gramaticales",
  "Show furigana": "Mostrar furigana", "Hide furigana": "Ocultar furigana",
  "explanations": "explicaciones",
  "This source has no explanation at the chosen level": "Esta fuente no tiene explicaciones del nivel elegido",
};
const t = text => (spanish && SPANISH[text]) || text;
// True while the user types in a field or an editable text (shortcuts then do nothing).
const typing = () => {
  const active = document.activeElement;
  return !!active && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable);
};

// Study notes and marks: interface text and storage (used by the library, grammar pages and My notes).
Object.assign(SPANISH, {
  "Studied": "Estudiada", "Mark this grammar as studied": "Marcar esta gramática como estudiada",
  "Review later": "Repasar luego", "Keep this grammar to review later": "Guardar esta gramática para repasarla luego",
  "Notes": "Notas", "Open your notes on this grammar": "Abrir tus notas de esta gramática",
  "Study mode": "Modo estudio", "Shortcut: E": "Atajo: tecla E", "Copy this note": "Copiar esta nota",
  "Lock this note": "Bloquear esta nota", "Unlock this note": "Desbloquear esta nota",
  "Dark mode": "Modo oscuro", "Light mode": "Modo claro", "Shortcut: D": "Atajo: tecla D",
  "Reset": "Restablecer", "This cannot be undone.": "No se puede deshacer.", "Copied": "Copiado", "Could not copy": "No se pudo copiar",
  "Done": "Listo", "Open study mode: notes by entry and progress by source": "Abrir el modo estudio: notas por entrada y progreso por fuente",
  "Source studied": "Fuente estudiada", "Close study mode": "Cerrar el modo estudio",
  "Mark this source as studied": "Marcar esta fuente como estudiada",
  "Write a note on this entry": "Escribir una nota sobre esta entrada", "Entry": "Entrada",
  "Summary": "Resumen", "Close notes": "Cerrar notas", "Saved": "Guardado", "Saving…": "Guardando…",
  "Your summary of this grammar, in your own words… (a picture by link: ![](https://…))": "Tu resumen de esta gramática, con tus palabras… (una imagen por enlace: ![](https://…))",
  "Your note on this entry… (a picture by link: ![](https://…))": "Tu nota sobre esta entrada… (una imagen por enlace: ![](https://…))",
  "image": "imagen", "Image not found": "Imagen no encontrada", "This note is empty.": "Esta nota está vacía.",
  "Your notes by entry": "Tus notas por entrada", "Show in the page": "Ver en la página", "Edit": "Editar",
  "No notes on the entries yet. Open an entry from the tabs to write one.":
    "Aún no tienes notas en las entradas. Elige una entrada en las pestañas para escribir una.",
  "Study": "Estudio", "All entries": "Todas", "Not studied": "Pendientes", "With notes": "Con notas",
  "Your progress": "Tu progreso", "studied": "estudiadas", "Total": "Total",
  "Search your notes…": "Buscar en tus notas…", "Export (JSON)": "Exportar (JSON)", "Import": "Importar",
  "Export as Markdown": "Exportar como Markdown",
  "You have no notes or study marks yet. Open a grammar point and use Study mode (E) to write notes and mark it as studied or to review later.":
    "Aún no tienes notas ni marcas de estudio. Abre una gramática y usa el modo estudio (E) para escribir notas y marcarla como estudiada o para repasar.",
  "Nothing matches.": "Nada coincide.", "Open →": "Abrir →",
  "grammar points": "gramáticas", "with notes": "con notas", "to review": "para repasar",
  "Imported": "Importadas", "new": "nuevas", "updated": "actualizadas",
  "This file is not a notes export.": "Este archivo no es una copia de Shiori.",
  "Export a full copy": "Exportar copia completa", "Import a copy": "Importar copia", "banks": "bancos", "edits": "ediciones",
  "Markdown: your notes only, to read or print": "Markdown: solo tus notas, para leer o imprimir",
  "A Shiori copy: what is new is added; of anything in both, the version changed last is kept": "Una copia de Shiori: se añade lo nuevo y, de lo que esté en ambas, se queda la versión modificada más reciente",
  "Delete the notes and marks of this grammar point": "Borrar las notas y marcas de esta gramática",
  "Delete your notes and study marks on": "¿Borrar tus notas y marcas de estudio de", "This cannot be undone.": "No se puede deshacer.",
  "Go to this source": "Ir a esta fuente",
  "Everything: notes, questions, banks, exams, edits and pictures": "Todo: notas, preguntas, bancos, exámenes, ediciones e imágenes",
  "Source": "Fuente",
  "Sources": "Fuentes", "On screen": "En pantalla", "Filtered": "Filtradas", "Show": "Mostrar", "From the page": "Según la página", "From your study": "Según tu estudio",
  "Full screen": "Pantalla completa", "Back to the side": "Volver al lateral", "Go to the source": "Ir a la fuente",
  "Scroll the page to a source when you open its note": "Desplazar la página hasta la fuente al abrir su nota", "All": "Todas", "Studied (sources)": "Estudiadas",
  "No entry on screen right now.": "Ninguna entrada en pantalla ahora.",
  "No entry matches this filter.": "Ninguna entrada coincide con este filtro.",
  "No notes on the entries shown.": "No hay notas en las entradas mostradas.",
});

Object.assign(SPANISH, {
  "Could not save: this browser's storage is full. Export a copy of your data, then delete what you no longer need (pictures take the most space).":
    "No se pudo guardar: el almacenamiento del navegador está lleno. Exporta una copia de tus datos y borra lo que ya no necesites (las imágenes son lo que más ocupa).",
  "Could not save the picture: this browser's storage is full.": "No se pudo guardar la imagen: el almacenamiento del navegador está lleno.",
  "Export a copy": "Exportar una copia", "Later": "Más tarde", "Close": "Cerrar",
  "Your notes, questions and edits live only in this browser. It has been a while since your last copy.":
    "Tus notas, preguntas y ediciones solo existen en este navegador. Hace tiempo que no guardas una copia.",
  "You have never exported a copy of your notes, questions and edits; they live only in this browser.":
    "Nunca has exportado una copia de tus notas, preguntas y ediciones; solo existen en este navegador.",
  "Copy saved": "Copia guardada",
  "Last activity": "Última actividad", "today": "hoy", "yesterday": "ayer", "days ago": "días",
  "With questions": "Con preguntas", "question": "pregunta", "questions": "preguntas",
  "Order": "Orden", "Default": "Predeterminado", "Recent activity": "Actividad reciente", "Alphabetical": "Alfabético",
  "Previous grammar": "Gramática anterior", "Next grammar": "Gramática siguiente",
  "In the library's order, with its saved filters": "En el orden de la biblioteca, con sus filtros guardados",
  "This is the first grammar of the library with its filters.": "Es la primera gramática de la biblioteca con sus filtros.",
  "This is the last grammar of the library with its filters.": "Es la última gramática de la biblioteca con sus filtros.",
  "In progress": "En progreso", "in progress": "en progreso", "By source": "Por fuente", "By level": "Por nivel",
  "Only this level (click again for all)": "Solo este nivel (otro clic: todos)",
  "Last full copy": "Última copia completa", "You have not exported a full copy yet": "Aún no has exportado ninguna copia completa",
  "Ask the browser not to clear this site's data when it needs space": "Pedir al navegador que no borre los datos de este sitio cuando le falte espacio",
  "Done: the browser will keep your data.": "Hecho: el navegador conservará tus datos.",
  "The browser did not allow it. Export a copy now and then to be safe.": "El navegador no lo permitió. Exporta una copia de vez en cuando para estar seguro.",
});
const JLPT = ["N5", "N4", "N3", "N2", "N1"];

// --- Saving safely: every store writes through here, so a full browser storage is reported
// (once in a while) instead of silently losing what was written.
function toast(text, actions = [], ms = 7000) {
  let box = document.querySelector(".toasts");
  if (!box) {
    box = element("div", "toasts");
    box.setAttribute("aria-live", "polite");
    document.body.append(box);
  }
  const item = element("div", "toast");
  item.append(element("p", "", text));
  const row = element("div", "toast-actions");
  const close = () => { item.classList.add("leaving"); setTimeout(() => item.remove(), 200); };
  for (const [label, action, kind] of actions) {
    const node = element("button", kind || "toast-button", label);
    node.type = "button";
    node.addEventListener("click", () => { close(); action && action(); });
    row.append(node);
  }
  const x = element("button", "toast-close", "×");
  x.type = "button";
  x.title = t("Close");
  x.setAttribute("aria-label", t("Close"));
  x.addEventListener("click", close);
  if (row.children.length) item.append(row);
  item.append(x);
  box.append(item);
  if (ms) setTimeout(close, ms);
  return item;
}
const Store = {
  get(key, fallback = null) {
    try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); } catch { return fallback; }
  },
  set(key, value, quiet = false) {
    try {
      localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
      if (!quiet) this.touch();
      return true;
    } catch (error) { this.failed(error); return false; }
  },
  remove(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
  full(error) {
    return !!error && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED" || error.code === 22 || error.code === 1014);
  },
  failed(error) {
    if (!this.full(error) || Date.now() - (this.warned || 0) < 20000) return;
    this.warned = Date.now();
    toast(t("Could not save: this browser's storage is full. Export a copy of your data, then delete what you no longer need (pictures take the most space)."),
          [[t("Export a copy"), () => Backup.download()]], 20000);
  },
  // When the user's data last changed (for the backup reminder).
  touch() {
    try {
      const now = String(Date.now());
      localStorage.setItem("bees-changed", now);
      if (!localStorage.getItem("bees-data-since")) localStorage.setItem("bees-data-since", now);
    } catch { /* ignore */ }
  },
};
// Persistent storage: asks the browser not to clear this site's data (notes, questions,
// pictures) when it runs short of space or the site is not visited for a while.
const Persist = {
  async persisted() {
    try { return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch { return null; }
  },
  // Asked by itself at most once a week, once there is data; `now` asks at once (a click).
  async persist(now = false) {
    if (!navigator.storage || !navigator.storage.persist) return false;
    if (await this.persisted()) return true;
    if (!now && Date.now() - Store.get("bees-persist-asked", 0) < 7 * 864e5) return false;
    Store.set("bees-persist-asked", String(Date.now()), true);
    try { return await navigator.storage.persist(); } catch { return false; }
  },
};

const STUDY_KEY = "bees-study";
const Study = {
  data: {v: 1, grammars: {}, entries: {}},
  index: null,
  load() {
    const data = Store.get(STUDY_KEY);
    this.data = data && data.grammars ? data : {v: 1, grammars: {}};
    this.data.entries ||= {};
    this.index = null;
  },
  save() {
    this.index = null;
    for (const [id, entry] of Object.entries(this.data.entries)) if (!(entry.note || "").trim()) delete this.data.entries[id];
    for (const [key, item] of Object.entries(this.data.grammars)) if (this.empty(item, key)) delete this.data.grammars[key];
    return Store.set(STUDY_KEY, this.data);
  },
  empty(item, key) {
    return !item.studied && !item.later && !(item.summary || "").trim() && !this.notesOn(key).length &&
      Object.values(item.sources || {}).every(s => !s.studied && !(s.note || "").trim());
  },
  // Your notes are one per entry (one explanation of a source), the same wherever it appears:
  // entries[id] = {note, source, label, title, places: {slug: expression}, locked, updated}.
  entry(id) { return this.data.entries[id] || null; },
  entryNote(id) { return (this.data.entries[id] || {}).note || ""; },
  setNote(id, note, {source, label, title, places = []}) {
    const entry = this.data.entries[id] ||= {places: {}};
    Object.assign(entry, {note, source, label, title, updated: Date.now()});
    for (const {slug, expression} of places) { entry.places[slug] = expression; this.edit(slug, expression); }
    this.save();
  },
  // The entries with a note that appear on a grammar point: [[id, entry], …].
  notesOn(key) {
    if (!this.index) {
      this.index = new Map();
      for (const pair of Object.entries(this.data.entries)) {
        if ((pair[1].note || "").trim()) for (const slug of Object.keys(pair[1].places || {})) this.index.set(slug, [...(this.index.get(slug) || []), pair]);
      }
    }
    return this.index.get(key) || [];
  },
  // Where an entry is read: full screen on its source's page; one of yours, on its grammar point.
  entryHref(id, entry, note = false) {
    const slug = Object.keys(entry.places || {})[0];
    if (/^own-/.test(entry.source || "") || /^u-/.test(id)) return `${root}${edition}grammar/${slug}/#row=${encodeURIComponent(id)}`;
    return `${root}${spanish ? "es/" : ""}sources/${encodeURIComponent(entry.source)}/#${note ? "note" : "entry"}=${encodeURIComponent(id)}`;
  },
  get(key) { return this.data.grammars[key] || null; },
  edit(key, expression) {
    const item = this.data.grammars[key] ||= {expression, summary: "", studied: false, later: false, sources: {}};
    if (expression) item.expression = expression;
    item.updated = Date.now();
    return item;
  },
  source(item, name, label) {
    const source = item.sources[name] ||= {note: "", studied: false};
    if (label) source.label = label;
    return source;
  },
  hasNotes(item, key) {
    return !!this.notesOn(key).length || !!item && (!!(item.summary || "").trim() || Object.values(item.sources || {}).some(s => (s.note || "").trim()));
  },
  // Started but not finished: not marked studied, with a note or a source marked studied.
  inProgress(item, key) {
    return !!item && !item.studied && (this.hasNotes(item, key) || Object.values(item.sources || {}).some(s => s.studied));
  },
};
Study.load();

// Pictures, sound and video are written ![…](https://…). Files kept in this browser (IndexedDB,
// written ![…](img:ID)) can no longer be added, but those already there are still shown and copied.
const Images = {
  db: null,
  urls: new Map(),
  open() {
    if (!this.db) this.db = new Promise((resolve, reject) => {
      const request = indexedDB.open("bees-images", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("images");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.db;
  },
  async put(id, blob) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("images", "readwrite");
      tx.objectStore("images").put(blob, id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  },
  async get(id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const request = db.transaction("images").objectStore("images").get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  },
  refs(text) {
    return [...String(text || "").matchAll(/!\[([^\]]*)\]\((img:[\w-]+|https?:\/\/[^\s)]+)\)/g)].map(m => ({alt: m[1], ref: m[2]}));
  },
  async url(ref) {
    if (!ref.startsWith("img:")) return ref;
    if (!this.urls.has(ref)) {
      let blob = null;
      try { blob = await this.get(ref.slice(4)); } catch { /* ignore */ }
      this.urls.set(ref, blob ? URL.createObjectURL(blob) : "");
    }
    return this.urls.get(ref);
  },
  // What a reference shows: {src, kind} with kind image, audio, video or youtube.
  kinds: new Map(),
  async media(ref) {
    if (!ref.startsWith("img:")) {
      const youtube = ref.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i);
      if (youtube) return {src: `https://www.youtube-nocookie.com/embed/${youtube[1]}`, kind: "youtube"};
      const path = ref.split(/[?#]/)[0].toLowerCase();
      const kind = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/.test(path) ? "audio" : /\.(mp4|m4v|webm|mov|ogv)$/.test(path) ? "video" : "image";
      return {src: ref, kind};
    }
    const src = await this.url(ref);
    if (!this.kinds.has(ref)) {
      let blob = null;
      try { blob = await this.get(ref.slice(4)); } catch { /* ignore */ }
      const type = (blob && blob.type) || "";
      this.kinds.set(ref, type.startsWith("audio/") ? "audio" : type.startsWith("video/") ? "video" : "image");
    }
    return {src, kind: this.kinds.get(ref)};
  },
  async dataUrl(ref) {
    const blob = await this.get(ref.slice(4));
    if (!blob) return null;
    return new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
  },
  async fromDataUrl(id, data) { await this.put(id, await (await fetch(data)).blob()); },
  async keys() {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const request = db.transaction("images").objectStore("images").getAllKeys();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },
  async remove(id) {
    const db = await this.open();
    return new Promise(resolve => {
      const tx = db.transaction("images", "readwrite");
      tx.objectStore("images").delete(id);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  },
  // Every picture reference in the user's notes, questions and edited explanations.
  used() {
    const text = JSON.stringify([Study.data, Questions.data, Banks.data]);
    const ids = new Set(this.refs(text.replace(/\\"/g, '"')).filter(r => r.ref.startsWith("img:")).map(r => r.ref.slice(4)));
    for (const match of JSON.stringify(Edits.data).matchAll(/src=\\"img:([\w-]+)\\"/g)) ids.add(match[1]);
    return ids;
  },
  // A picture no note or question uses any more is deleted a week after it was first found
  // unused (so undoing a deletion, or another tab still saving, never loses it). Once a day.
  async cleanup(force = false) {
    const last = Store.get("bees-image-sweep", 0);
    if (!force && Date.now() - last < 864e5) return 0;
    Store.set("bees-image-sweep", String(Date.now()), true);
    let ids;
    try { ids = await this.keys(); } catch { return 0; }
    const used = this.used();
    const orphans = Store.get("bees-image-orphans", {}) || {};
    let removed = 0;
    for (const id of ids) {
      if (used.has(id)) { delete orphans[id]; continue; }
      if (!orphans[id]) orphans[id] = Date.now();
      else if (Date.now() - orphans[id] > 7 * 864e5) { await this.remove(id); delete orphans[id]; removed++; }
    }
    for (const id of Object.keys(orphans)) if (!ids.includes(id)) delete orphans[id];
    Store.set("bees-image-orphans", orphans, true);
    return removed;
  },
  show(src, alt) {
    const shade = element("div", "image-viewer");
    const img = element("img");
    img.src = src;
    img.alt = alt || "";
    shade.append(img);
    const close = () => { shade.remove(); document.removeEventListener("keydown", onKey, true); };
    const onKey = event => { if (event.key === "Escape") { event.stopPropagation(); close(); } };
    shade.addEventListener("click", close);
    document.addEventListener("keydown", onKey, true);
    document.body.append(shade);
  },
};

// --- Questions, banks, old exam results and edits (all in this browser, shared by every edition) ---
const DAY = 864e5;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const QUESTIONS_KEY = "bees-questions";
const Questions = {
  data: {v: 1, questions: {}},
  load() {
    const data = Store.get(QUESTIONS_KEY);
    this.data = data && data.questions ? data : {v: 1, questions: {}};
    this.cache = null;
    this.version = (this.version || 0) + 1;
  },
  save() { this.cache = null; this.version = (this.version || 0) + 1; return Store.set(QUESTIONS_KEY, this.data); },
  all() { return Object.values(this.data.questions); },
  get(id) { return this.data.questions[id] || null; },
  of(key) { return this.all().filter(q => q.grammar === key).sort((a, b) => (a.created || 0) - (b.created || 0)); },
  put(question) {
    question.id ||= newId();
    question.updated = Date.now();
    question.created ||= question.updated;
    delete question.stats;
    this.data.questions[question.id] = question;
    return this.save();
  },
  // Deleting a question takes it out of every bank too.
  remove(ids) {
    ids = [].concat(ids);
    for (const id of ids) delete this.data.questions[id];
    Banks.forget(ids);
    return this.save();
  },
  counts() {
    if (!this.cache) {
      this.cache = new Map();
      for (const q of this.all()) this.cache.set(q.grammar, (this.cache.get(q.grammar) || 0) + 1);
    }
    return this.cache;
  },
};

// Material several questions depend on: a reading text, a recording, a picture or a video. How it
// shows in a practice or exam (show): with each question ("each"), first and then with a way
// back to it ("back"), or only first ("once"). Its sound and video play `plays` times in all,
// for all its questions (0: no limit), and can start on their own (autoplay).
const MATERIALS_KEY = "bees-materials";
const MATERIAL_SHOWS = ["each", "back", "once"];
const Materials = {
  data: {v: 1, materials: {}},
  load() { const data = Store.get(MATERIALS_KEY); this.data = data && data.materials && typeof data.materials === "object" ? data : {v: 1, materials: {}}; },
  save() { return Store.set(MATERIALS_KEY, this.data); },
  all() { return Object.values(this.data.materials).sort((a, b) => (b.updated || 0) - (a.updated || 0)); },
  get(id) { return id ? this.data.materials[id] || null : null; },
  put(material) {
    const now = Date.now();
    const clean = {id: material.id || newId(), title: String(material.title || "").trim().slice(0, 120), body: String(material.body || ""),
                   show: MATERIAL_SHOWS.includes(material.show) ? material.show : "each", plays: Math.max(0, Math.min(9, Number(material.plays) || 0)),
                   autoplay: !!material.autoplay, created: material.created || now, updated: now};
    this.data.materials[clean.id] = clean;
    this.save();
    return clean;
  },
  remove(id) { delete this.data.materials[id]; this.save(); },
  questions(id) { return Questions.all().filter(q => q.material === id).sort((a, b) => (a.created || 0) - (b.created || 0)); },
  name(material) {
    if (!material) return spanish ? "Material eliminado" : "Deleted material";
    return (material.title || "").trim() || Describe.plain(material.body, 60) || (spanish ? "Material sin título" : "Untitled material");
  },
};
Materials.load();

// "My filters": filters you name once and call up wherever they fit. Three kinds:
// questions (the conditions of a bank filter), grammar points (level, source, study, notes,
// questions, words) and sources (which ones show, in what order). A bank can use one linked:
// change the filter and the bank follows.
const FILTERS_KEY_SAVED = "bees-filters";
const FILTER_KINDS = ["questions", "grammars", "banks", "sources"];
// The ready-made ones, like the ready-made formats: everyone has them, and they can be changed,
// deleted (hidden) and brought back. A change is kept under the same id.
const BASE_FILTERS = (() => {
  const say = (en, es) => spanish ? es : en;
  const levels = ["N5", "N4", "N3", "N2", "N1"];
  return [
    ...levels.map(lv => ({id: "base-g-" + lv.toLowerCase(), kind: "grammars", name: lv, rule: {levels: [lv]}})),
    {id: "base-g-pending", kind: "grammars", name: say("Not studied", "Sin estudiar"), rule: {study: ["pending"]}},
    {id: "base-g-progress", kind: "grammars", name: say("In progress", "En progreso"), rule: {study: ["progress"]}},
    {id: "base-g-studied", kind: "grammars", name: say("Studied", "Estudiadas"), rule: {study: ["studied"]}},
    {id: "base-g-later", kind: "grammars", name: say("Review later", "Para repasar"), rule: {study: ["later"]}},
    {id: "base-g-notes", kind: "grammars", name: say("With notes", "Con notas"), rule: {has: ["notes"]}},
    {id: "base-g-questions", kind: "grammars", name: say("With questions", "Con preguntas"), rule: {has: ["questions"]}},
    ...levels.map(lv => ({id: "base-q-" + lv.toLowerCase(), kind: "questions", name: say(`${lv} questions`, `Preguntas ${lv}`), rule: {levels: [lv]}})),
    {id: "base-q-new", kind: "questions", name: say("Never answered", "Sin responder"), rule: {states: ["new"]}},
    {id: "base-q-missed", kind: "questions", name: say("Missed last time", "Falladas la última vez"), rule: {states: ["missed"]}},
    {id: "base-q-low", kind: "questions", name: say("Under 50 % right", "Menos del 50 % de acierto"), rule: {max: 49}},
    {id: "base-q-mid", kind: "questions", name: say("50–79 % right", "Del 50 al 79 % de acierto"), rule: {min: 50, max: 79}},
    {id: "base-q-high", kind: "questions", name: say("80 % right or more", "80 % de acierto o más"), rule: {min: 80}},
    {id: "base-q-nobank", kind: "questions", name: say("Not in any bank", "Sin banco"), rule: {banks: [""]}},
    {id: "base-q-nogrammar", kind: "questions", name: say("Without grammar", "Sin gramática"), rule: {grammars: [""]}},
    {id: "base-b-filters", kind: "banks", name: say("With filters", "Con filtros"), rule: {kinds: ["filter"]}},
    {id: "base-b-materials", kind: "banks", name: say("With shared materials", "Con materiales compartidos"), rule: {kinds: ["material"]}},
    {id: "base-b-empty", kind: "banks", name: say("Empty", "Vacíos"), rule: {sizeMax: 0}},
    {id: "base-b-recent", kind: "banks", name: say("Changed this week", "Cambiados esta semana"), rule: {recent: 7}},
  ].map(f => ({...f, created: 0, updated: 0, base: true}));
})();
const SavedFilters = {
  data: {v: 1, filters: {}, hidden: []},
  version: 0,
  load() {
    const data = Store.get(FILTERS_KEY_SAVED);
    this.data = data && data.filters && typeof data.filters === "object" ? data : {v: 1, filters: {}, hidden: []};
    if (!Array.isArray(this.data.hidden)) this.data.hidden = [];
    this.version++;
  },
  save() { this.version++; return Store.set(FILTERS_KEY_SAVED, this.data); },
  isBase(id) { return BASE_FILTERS.some(f => f.id === id); },
  edited(id) { return this.isBase(id) && !!this.data.filters[id]; },
  // Yours first, by name; then the ready-made ones, in their order.
  all(kind = null) {
    const hidden = new Set(this.data.hidden);
    const mine = Object.values(this.data.filters).filter(f => !this.isBase(f.id)).sort((a, b) => (a.name || "").localeCompare(b.name || "", spanish ? "es" : "en"));
    const base = BASE_FILTERS.filter(f => !hidden.has(f.id)).map(f => this.data.filters[f.id] ? {...this.data.filters[f.id], base: true} : f);
    return [...mine, ...base].filter(f => !kind || f.kind === kind);
  },
  // Every filter in use by id (the ready-made ones included), e.g. to send with a bank.
  map() { return Object.fromEntries(this.all().map(f => { const {base, ...rest} = f; return [f.id, rest]; })); },
  get(id) { return id ? this.all().find(f => f.id === id) || null : null; },
  put(filter) {
    const now = Date.now();
    const clean = {id: filter.id || newId(), kind: FILTER_KINDS.includes(filter.kind) ? filter.kind : "questions", name: String(filter.name || "").trim().slice(0, 80) || (spanish ? "Filtro sin nombre" : "Untitled filter"),
                   rule: Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(filter.rule || {}))).filter(([, v]) => v !== "" && v !== null && !(Array.isArray(v) && !v.length))),
                   created: filter.created || now, updated: now};
    this.data.filters[clean.id] = clean;
    this.data.hidden = this.data.hidden.filter(id => id !== clean.id);
    this.save();
    return clean;
  },
  remove(id) {
    delete this.data.filters[id];
    if (this.isBase(id) && !this.data.hidden.includes(id)) this.data.hidden.push(id);
    this.save();
  },
  // The ready-made ones deleted or changed, to bring them back as they were.
  changedBase(kind = null) { return BASE_FILTERS.filter(f => (!kind || f.kind === kind) && (this.data.hidden.includes(f.id) || this.data.filters[f.id])); },
  restoreBase(kind = null) {
    for (const f of this.changedBase(kind)) { delete this.data.filters[f.id]; this.data.hidden = this.data.hidden.filter(id => id !== f.id); }
    this.save();
  },
};
SavedFilters.load();
// Several at once. Those that look at the same thing (two levels, say) are alternatives: one of
// them is enough. Those that look at different things (a level and your study) must all hold.
const filterIds = value => (Array.isArray(value) ? value : String(value || "").split(",")).filter((id, at, all) => id && all.indexOf(id) === at && SavedFilters.get(id));
const ruleKey = rule => [...new Set(Object.keys(rule || {}).map(name => name === "min" || name === "max" ? "rate" : name === "sizeMin" || name === "sizeMax" ? "size" : name))].sort().join(",");
function passesFilters(filters, test) {
  const groups = new Map();
  for (const f of filters) { const key = ruleKey(f.rule); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(f); }
  return [...groups.values()].every(group => group.some(f => test(f.rule || {})));
}
// The names of the sources, learnt from the pages that show them (the library, Sources, a
// grammar point), so filters can name them anywhere.
const SourceNames = {
  all() { const value = Store.get("bees-source-names", {}); return value && typeof value === "object" ? value : {}; },
  learn(pairs) {
    const known = this.all();
    let changed = false;
    for (const [id, label] of pairs) if (id && label && known[id] !== label) { known[id] = label; changed = true; }
    if (changed) Store.set("bees-source-names", known, true);
  },
  label(id) { return this.all()[id] || (Edits.mine()[id] || {}).label || id; },
};
// A grammar point against a saved grammar filter. info: {key, levels, sources, text}.
function grammarRuleMatches(rule, info) {
  const any = (wanted, values) => !wanted || !wanted.length || values.some(value => wanted.includes(value));
  if (!any(rule.levels, info.levels && info.levels.length ? info.levels : [""])) return false;
  if (!any(rule.sources, info.sources || [])) return false;
  if (rule.study && rule.study.length && !rule.study.some(want => matchesStudy(want, info.key))) return false;
  if ((rule.has || []).includes("notes") && !Study.hasNotes(Study.get(info.key), info.key)) return false;
  if ((rule.has || []).includes("questions") && !(Questions.counts().get(info.key) || 0)) return false;
  if (rule.text && !fold(rule.text).split(" ").filter(Boolean).every(word => fold(info.text || "").includes(word))) return false;
  return true;
}

// A bank against a saved bank filter: words in its name or description, colour, how many
// questions it has, what it is made of (kinds of groups, or "items": chosen one by one), changed lately.
function bankRuleMatches(rule, bank) {
  if (!bank) return false;
  if (rule.colors && rule.colors.length && !rule.colors.includes(bank.color)) return false;
  if (rule.kinds && rule.kinds.length && !rule.kinds.some(kind => kind === "items" ? (bank.items || []).length : (bank.include || []).some(ref => ref.kind === kind))) return false;
  if (rule.sizeMin != null || rule.sizeMax != null) {
    const n = Banks.ids(bank).length;
    if ((rule.sizeMin != null && n < rule.sizeMin) || (rule.sizeMax != null && n > rule.sizeMax)) return false;
  }
  if (rule.recent && Date.now() - (bank.updated || bank.created || 0) > rule.recent * 864e5) return false;
  if (rule.text && !fold(rule.text).split(" ").filter(Boolean).every(word => fold(`${bank.name || ""} ${bank.description || ""}`).includes(word))) return false;
  return true;
}

// A bank is yours: a name, a description, a colour, and the questions you put in it, in your
// order. A question can be in several banks, or in none.
const BANKS_KEY = "bees-banks";
const BANK_COLORS = ["#b7791f", "#2f7a48", "#3c6ea6", "#8a4fa3", "#b0402c", "#2b8a8a", "#6b6b6b", "#c2577a"];
// A bank holds questions chosen one by one (items, in your order) and, if you like, whole groups
// that keep up to date by themselves (include): other banks, grammar points, formats, tags and
// levels. What it ends up with is all of that once, less the questions you took out (exclude).
// A bank inside a bank is followed all the way down; a loop stops where it closes. Deleting a
// bank takes it out of the banks that included it, and with it the questions only it brought.
// A "filter" is a search that keeps up to date too: level, tag, type, format, grammar point,
// how you did (never answered, missed last time…), your success rate, or not seen for a while.
// Groups of banks: banks chosen one by one and/or those that pass some bank filters. A bank can
// include a group ("group"), and exams can take from groups.
const BANK_KINDS = ["bank", "group", "grammar", "format", "tag", "level", "material", "filter"];
const Banks = {
  data: {v: 1, banks: {}, groups: {}},
  cache: null,
  busy: new Set(),
  load() {
    const data = Store.get(BANKS_KEY);
    this.data = data && data.banks ? data : {v: 1, banks: {}};
    if (!this.data.groups || typeof this.data.groups !== "object") this.data.groups = {};
    this.cache = null;
  },
  groups() { return Object.values(this.data.groups).sort((a, b) => (a.pos || 0) - (b.pos || 0) || (a.created || 0) - (b.created || 0)); },
  group(id) { return this.data.groups[id] || null; },
  // The banks of a group: those chosen, then those its filters find (several filters: as everywhere).
  groupBanks(group) {
    if (!group) return [];
    const chosen = (group.banks || []).map(id => this.get(id)).filter(Boolean);
    const filters = filterIds(group.filters).map(id => SavedFilters.get(id)).filter(f => f.kind === "banks");
    const found = filters.length ? this.all().filter(bank => !chosen.includes(bank) && passesFilters(filters, rule => bankRuleMatches(rule, bank))) : [];
    return [...chosen, ...found];
  },
  groupIds(group, path = new Set()) {
    const out = new Set();
    for (const bank of this.groupBanks(group)) for (const id of this.walk(bank, path)) out.add(id);
    return [...out];
  },
  putGroup(values) {
    const now = Date.now();
    const old = values.id && this.group(values.id);
    const groups = this.groups();
    const group = {id: values.id || newId(), name: String(values.name || "").trim().slice(0, 80), color: values.color || BANK_COLORS[groups.length % BANK_COLORS.length],
                   banks: [...new Set(values.banks || [])], filters: [...new Set(values.filters || [])], created: old ? old.created : now, updated: now,
                   pos: old ? old.pos : groups.length ? Math.max(...groups.map(g => g.pos || 0)) + 1 : 0};
    this.data.groups[group.id] = group;
    this.save();
    return group;
  },
  removeGroup(id) {
    delete this.data.groups[id];
    for (const bank of this.all()) {
      const before = (bank.include || []).length;
      bank.include = (bank.include || []).filter(r => !(r.kind === "group" && r.id === id));
      if (bank.include.length !== before) this.touch(bank);
    }
    this.save();
  },
  save() { this.cache = null; return Store.set(BANKS_KEY, this.data); },
  all() { return Object.values(this.data.banks).sort((a, b) => (a.pos || 0) - (b.pos || 0) || (a.created || 0) - (b.created || 0)); },
  get(id) { return this.data.banks[id] || null; },
  create(name, description = "", color = "") {
    const banks = this.all();
    const bank = {id: newId(), name: name || "", description, color: color || BANK_COLORS[banks.length % BANK_COLORS.length], items: [], include: [], exclude: [],
                  created: Date.now(), updated: Date.now(), pos: banks.length ? Math.max(...banks.map(b => b.pos || 0)) + 1 : 0};
    this.data.banks[bank.id] = bank;
    this.save();
    return bank;
  },
  touch(bank) { bank.updated = Date.now(); },
  // The question ids a group brings, in order (oldest first).
  refIds(ref, path = new Set()) {
    const all = () => Questions.all().slice().sort((a, b) => (a.created || 0) - (b.created || 0));
    switch (ref.kind) {
      case "bank": return this.walk(this.get(ref.id), path);
      case "group": return this.groupIds(this.group(ref.id), path);
      case "grammar": return all().filter(q => q.grammar === ref.id).map(q => q.id);
      case "format": return all().filter(q => q.format === ref.id).map(q => q.id);
      case "tag": return all().filter(q => (q.tags || []).includes(ref.id)).map(q => q.id);
      case "level": return all().filter(q => (q.levels || []).includes(ref.id)).map(q => q.id);
      case "material": return Materials.questions(ref.id).map(q => q.id);
      case "filter": {
        // Linked to one of "My filters": its conditions as they are now.
        const saved = ref.saved && SavedFilters.get(ref.saved);
        const rule = saved ? saved.rule : ref.rule || {};
        // "In this bank / in no bank" is worked out along the same path, so a bank never loops on itself.
        const sets = new Map();
        const bankSet = id => { if (!sets.has(id)) sets.set(id, new Set(id === "*" ? this.all().flatMap(bank => this.walk(bank, path)) : this.walk(this.get(id), path))); return sets.get(id); };
        return typeof ruleMatches === "function" ? all().filter(q => ruleMatches(q, rule, bankSet)).map(q => q.id) : [];
      }
      default: return [];
    }
  },
  walk(bank, path = new Set()) {
    if (!bank || path.has(bank.id)) return [];
    const inner = new Set(path).add(bank.id);
    const out = new Set((bank.items || []).filter(id => Questions.get(id)));
    for (const ref of bank.include || []) for (const id of this.refIds(ref, inner)) out.add(id);
    for (const id of bank.exclude || []) out.delete(id);
    return [...out];
  },
  // What each bank ends up with, worked out again only when banks or questions change.
  ids(bank) {
    if (!bank) return [];
    // Filters on how you did change with every answer, so answers count too.
    const version = `${Questions.version || 0}:${typeof Answers !== "undefined" ? Answers.version || 0 : 0}:${SavedFilters.version}`;
    if (!this.cache || this.cache.version !== version) this.cache = {version, ids: new Map(), sets: new Map()};
    if (!this.cache.ids.has(bank.id)) {
      // A group's filter that counts this bank's questions, while they are being counted: none yet.
      if (this.busy.has(bank.id)) return [];
      this.busy.add(bank.id);
      try { this.cache.ids.set(bank.id, this.walk(bank)); } finally { this.busy.delete(bank.id); }
    }
    return this.cache.ids.get(bank.id);
  },
  has(bank, questionId) {
    this.ids(bank);
    if (!this.cache.sets.has(bank.id)) this.cache.sets.set(bank.id, new Set(this.ids(bank)));
    return this.cache.sets.get(bank.id).has(questionId);
  },
  questions(bank) { return this.ids(bank).map(id => Questions.get(id)).filter(Boolean); },
  // Every question in some bank.
  banked() {
    this.ids(null);
    const version = `${Questions.version || 0}:${typeof Answers !== "undefined" ? Answers.version || 0 : 0}:${SavedFilters.version}`;
    if (!this.cache || this.cache.version !== version) this.cache = {version, ids: new Map(), sets: new Map()};
    if (!this.cache.banked) this.cache.banked = new Set(this.all().flatMap(bank => this.ids(bank)));
    return this.cache.banked;
  },
  of(questionId) { return this.all().filter(bank => this.has(bank, questionId)); },
  // Why a question is in a bank: chosen by hand ("item") and/or the groups that bring it.
  why(bank, questionId) {
    const reasons = (bank.items || []).includes(questionId) ? [{kind: "item"}] : [];
    for (const ref of bank.include || []) if (this.refIds(ref, new Set([bank.id])).includes(questionId)) reasons.push(ref);
    return reasons;
  },
  // The banks a bank includes, all the way down (itself too).
  closure(ids) {
    const out = new Set();
    const visit = id => { const bank = this.get(id); if (!bank || out.has(id)) return; out.add(id); for (const ref of bank.include || []) if (ref.kind === "bank") visit(ref.id); };
    [].concat(ids).forEach(visit);
    return [...out];
  },
  // Including a bank that already includes this one would only loop: not allowed.
  canInclude(bankId, ref) {
    if (ref.kind === "group") return !this.groupBanks(this.group(ref.id)).some(bank => this.closure(bank.id).includes(bankId));
    if (ref.kind !== "bank") return true;
    return ref.id !== bankId && !this.closure(ref.id).includes(bankId);
  },
  include(bankId, refs) {
    const bank = this.get(bankId);
    if (!bank) return;
    bank.include ||= [];
    for (const ref of [].concat(refs)) {
      if (!BANK_KINDS.includes(ref.kind) || !this.canInclude(bankId, ref)) continue;
      if (ref.kind === "filter") { bank.include.push({kind: "filter", id: ref.id || newId(), name: ref.name || "", rule: ref.rule || {}, ...(ref.saved ? {saved: ref.saved} : {})}); continue; }
      if (!bank.include.some(r => r.kind === ref.kind && r.id === ref.id)) bank.include.push({kind: ref.kind, id: ref.id});
    }
    this.touch(bank);
    this.save();
  },
  // A filter changed: same place in the bank, new conditions.
  setFilter(bankId, id, {name = "", rule = {}}) {
    const bank = this.get(bankId);
    const ref = bank && (bank.include || []).find(r => r.kind === "filter" && r.id === id);
    if (!ref) return;
    Object.assign(ref, {name, rule});
    this.touch(bank);
    this.save();
  },
  uninclude(bankId, ref) {
    const bank = this.get(bankId);
    if (!bank) return;
    bank.include = (bank.include || []).filter(r => !(r.kind === ref.kind && r.id === ref.id));
    this.touch(bank);
    this.save();
  },
  add(bankId, ids) {
    const bank = this.get(bankId);
    if (!bank) return;
    const list = [].concat(ids);
    bank.exclude = (bank.exclude || []).filter(id => !list.includes(id));
    for (const id of list) if (!bank.items.includes(id)) bank.items.push(id);
    this.touch(bank);
    this.save();
  },
  // Out of the bank: dropped if chosen by hand; kept out if a group brings it.
  take(bankId, ids) {
    const bank = this.get(bankId);
    if (!bank) return;
    const out = new Set([].concat(ids));
    bank.items = bank.items.filter(id => !out.has(id));
    this.cache = null;
    bank.exclude ||= [];
    for (const id of out) if (this.walk(bank).includes(id) && !bank.exclude.includes(id)) bank.exclude.push(id);
    this.touch(bank);
    this.save();
  },
  // Back in, a question you had taken out.
  restore(bankId, ids) {
    const bank = this.get(bankId);
    if (!bank) return;
    const back = new Set([].concat(ids));
    bank.exclude = (bank.exclude || []).filter(id => !back.has(id));
    this.touch(bank);
    this.save();
  },
  // Which banks a question is in: exactly `bankIds`.
  set(questionId, bankIds) {
    for (const bank of this.all()) {
      const has = this.has(bank, questionId), want = bankIds.includes(bank.id);
      if (want && !has) this.add(bank.id, questionId);
      if (!want && has) this.take(bank.id, questionId);
    }
  },
  forget(ids) {
    const out = new Set(ids);
    for (const bank of this.all()) {
      if (!bank.items.some(id => out.has(id)) && !(bank.exclude || []).some(id => out.has(id))) continue;
      bank.items = bank.items.filter(id => !out.has(id));
      bank.exclude = (bank.exclude || []).filter(id => !out.has(id));
      this.touch(bank);
    }
    this.save();
  },
  // Deleting a bank also takes it out of the banks that included it.
  remove(ids) {
    const out = new Set([].concat(ids));
    for (const id of out) delete this.data.banks[id];
    for (const group of this.groups()) group.banks = (group.banks || []).filter(id => !out.has(id));
    for (const bank of this.all()) {
      const before = (bank.include || []).length;
      bank.include = (bank.include || []).filter(r => !(r.kind === "bank" && out.has(r.id)));
      if (bank.include.length !== before) this.touch(bank);
    }
    this.save();
  },
  move(bankId, questionId, delta) {
    const bank = this.get(bankId);
    const at = bank.items.indexOf(questionId), to = at + delta;
    if (at < 0 || to < 0 || to >= bank.items.length) return;
    bank.items.splice(to, 0, bank.items.splice(at, 1)[0]);
    this.touch(bank);
    this.save();
  },
  shift(bankId, delta) {
    const list = this.all();
    const at = list.findIndex(b => b.id === bankId), to = at + delta;
    if (at < 0 || to < 0 || to >= list.length) return;
    list.splice(to, 0, list.splice(at, 1)[0]);
    list.forEach((bank, i) => { bank.pos = i; });
    this.save();
  },
};

// Finished exams, as older versions kept them: only read now, to move them elsewhere (retireResults).
const RESULTS_KEY = "bees-results";
const Results = {
  data: {v: 1, sessions: []},
  load() {
    const data = Store.get(RESULTS_KEY);
    this.data = data && Array.isArray(data.sessions) ? data : {v: 1, sessions: []};
  },
  save() { return Store.set(RESULTS_KEY, this.data); },
  add(session) {
    this.data.sessions.unshift(session);
    this.data.sessions = this.data.sessions.slice(0, 300);
    return this.save();
  },
};

// Your own version of the sources, per edition (the texts differ by language): explanations
// rewritten ("rows"), added ("added", whose text is in rows too), removed, reordered, and your
// own sources.
const EDITS_KEY = "bees-edits";
const Edits = {
  data: {v: 2, pages: {}},
  load() {
    const data = Store.get(EDITS_KEY);
    this.data = data && data.pages ? data : {v: 2, pages: {}};
  },
  // A page's parts, and its "head" (your description and "Also found as", if you changed them).
  empty(page) { return !page.head && ["rows", "added", "removed", "order", "sources"].every(part => !Object.keys(page[part] || {}).length); },
  save() {
    for (const [key, page] of Object.entries(this.data.pages)) if (this.empty(page)) delete this.data.pages[key];
    return Store.set(EDITS_KEY, this.data);
  },
  // Your own sources, one list for every grammar point ("mine"): their name and link live here,
  // their explanations on each page. Sources made before the list existed join it.
  mine() {
    const mine = this.data.mine ||= {};
    for (const page of Object.values(this.data.pages)) {
      for (const [name, source] of Object.entries(page.sources || {})) {
        if (!name.startsWith("own-") || source.builtin || mine[name]) continue;
        mine[name] = {label: source.label || name, url: source.url || "", created: source.updated || Date.now(), updated: source.updated || Date.now()};
      }
    }
    return mine;
  },
  ownSource(name) { return (this.mine()[name]) || null; },
  // Where a source of yours has explanations: [{key, expression, edition, ids}] (this edition first).
  uses(name) {
    const here = this.page("").slice(0, -1);
    const list = [];
    for (const [pageKey, page] of Object.entries(this.data.pages)) {
      const ids = Object.entries(page.added || {}).filter(([, item]) => item.source === name).map(([id]) => id);
      if (!ids.length) continue;
      const [edition, key] = [pageKey.slice(0, pageKey.indexOf(":")), pageKey.slice(pageKey.indexOf(":") + 1)];
      list.push({key, expression: page.expression || key, edition, ids, here: edition === here});
    }
    return list.sort((a, b) => (b.here - a.here) || a.expression.localeCompare(b.expression, "ja"));
  },
  page(key) { return `${spanish ? "es" : english ? "en" : "orig"}:${key}`; },
  get(key) { return this.data.pages[this.page(key)] || null; },
  edit(key, expression) {
    const page = this.data.pages[this.page(key)] ||= {expression};
    for (const part of ["rows", "added", "removed", "order", "sources"]) page[part] ||= {};
    if (expression) page.expression = expression;
    return page;
  },
};

for (const store of [Questions, Banks, Results, Edits]) store.load();

// Settings that are yours but not data: the default description of every grammar point, the
// editor's preview… (kept in "bees-prefs" and in a full copy).
const PREFS_KEY = "bees-prefs";
const Prefs = {
  all() { const value = Store.get(PREFS_KEY, {}); return value && typeof value === "object" ? value : {}; },
  get(name, fallback = null) { const value = this.all()[name]; return value === undefined ? fallback : value; },
  set(name, value) {
    const all = this.all();
    if (value === undefined || value === null) delete all[name]; else all[name] = value;
    Store.set(PREFS_KEY, all, true);
  },
};
// Sources you took away: not shown on any grammar point (they can be brought back in "Our sources").
const DROPPED_KEY = "bees-dropped-sources";
const Dropped = {
  all() { const value = Store.get(DROPPED_KEY, []); return new Set(Array.isArray(value) ? value : []); },
  has(name) { return this.all().has(name); },
  set(name, on) { const all = this.all(); if (on) all.add(name); else all.delete(name); Store.set(DROPPED_KEY, [...all], true); },
};
const HIDDEN_KEY = "bees-hidden-sources";
const HiddenSources = {
  all() { const value = Store.get(HIDDEN_KEY, []); return new Set(Array.isArray(value) ? value : []); },
  set(name, on) { const all = this.all(); if (on) all.add(name); else all.delete(name); Store.set(HIDDEN_KEY, [...all], true); },
};
// Which sources a grammar point shows, and in what order. What you set in Sources is the
// default for all of them; a grammar point can have its own (shown or hidden there, its order).
const VIEW_KEY = "bees-entry-view";
const SourceView = {
  data: null,
  load() { const data = Store.get(VIEW_KEY); this.data = data && data.pages && typeof data.pages === "object" ? data : {v: 1, pages: {}}; return this.data; },
  pages() { return (this.data || this.load()).pages; },
  page(key) { return this.pages()[key] || null; },
  // Keeps only what differs from the default; nothing left, nothing kept.
  set(key, page) {
    const pages = this.pages();
    const clean = {hide: [...new Set(page && page.hide || [])], show: [...new Set(page && page.show || [])], order: page && page.order && page.order.length ? page.order : null};
    if (clean.hide.length || clean.show.length || clean.order) pages[key] = {...clean, expression: page.expression || (pages[key] || {}).expression || "", updated: Date.now()};
    else delete pages[key];
    Store.set(VIEW_KEY, this.data, true);
  },
  clear(keys = null) { const pages = this.pages(); for (const key of keys || Object.keys(pages)) delete pages[key]; Store.set(VIEW_KEY, this.data, true); },
  order() { const value = Prefs.get("sourceOrder"); return Array.isArray(value) ? value : []; },
  setOrder(list) { Prefs.set("sourceOrder", list && list.length ? list : null); },
  // Hidden on this grammar point: its own choice first, then the one in Sources.
  hidden(key, name, defaults = HiddenSources.all()) {
    const page = key ? this.page(key) : null;
    if (page && page.show.includes(name)) return false;
    if (page && page.hide.includes(name)) return true;
    return defaults.has(name);
  },
  // An order applied to a list: the names it has first, in its order, then the rest as they were.
  by(names, order) { return [...order.filter(name => names.includes(name)), ...names.filter(name => !order.includes(name))]; },
  sorted(key, names) { const page = key ? this.page(key) : null; return this.by(this.by(names, this.order()), page && page.order || []); },
};
// The list a grammar point was opened from (the library's results, a search, your notes): the
// "next / previous grammar" buttons (and Shift+J / K) follow it. `open` is the grammar point it
// was opened for, so a list left behind is not followed from a grammar reached another way.
const TRAIL_KEY = "bees-trail";
const Trail = {
  set(keys, label, open) { try { sessionStorage.setItem(TRAIL_KEY, JSON.stringify({keys: keys.slice(0, 5000), label: label || "", open})); } catch { /* ignore */ } },
  get() { try { const value = JSON.parse(sessionStorage.getItem(TRAIL_KEY) || "null"); return value && Array.isArray(value.keys) ? value : null; } catch { return null; } },
  // The list, if this grammar point was opened from it: on that visit (and its reloads or a
  // step back), not on a later visit that came another way.
  here(key) {
    if (this.found && this.found.key === key) return this.found.trail;
    const trail = this.get();
    let ok = !!trail && trail.open === key && trail.keys.includes(key);
    if (ok && trail.used) {
      const type = (performance.getEntriesByType("navigation")[0] || {}).type;
      ok = type === "reload" || type === "back_forward";
    }
    if (ok && !trail.used) { trail.used = true; try { sessionStorage.setItem(TRAIL_KEY, JSON.stringify(trail)); } catch { /* ignore */ } }
    this.found = {key, trail: ok ? trail : null};
    return this.found.trail;
  },
  go(trail, key) { this.set(trail.keys, trail.label, key); },
};

// A grammar point's description: the site's (auto), your summary (mine), the first text of one
// source (source) or a text of yours (fixed). Chosen per grammar point, or for all by default.
const Describe = {
  MODES: ["auto", "mine", "source", "fixed"],
  choice(key) {
    const page = key ? Edits.get(key) : null;
    const own = page && page.head && page.head.summary;
    return own ? {...own, scope: "page"} : {...(Prefs.get("summary") || {mode: "auto"}), scope: "default"};
  },
  // Markdown and markup to one plain line.
  plain(text, max = 240) {
    let value = String(text || "").replace(/<rt>.*?<\/rt>|<[^>]+>/gs, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\{([^{}|]+)\|[^{}]+\}/g, "$1").replace(/\+\+([^+]+)\+\+/g, "$1")
      .replace(/[*_`>#]+/g, "").replace(/&nbsp;/g, " ").split(/\n\s*\n/).map(part => part.replace(/\s+/g, " ").trim()).filter(Boolean)[0] || "";
    return value.length > max ? value.slice(0, max - 1).trimEnd() + "…" : value;
  },
  // The text for a choice; "" falls back to the site's. `fromSource` reads a source's first text.
  text(choice, key, fromSource = null) {
    if (choice.mode === "mine") return this.plain((Study.get(key) || {}).summary);
    if (choice.mode === "fixed") return String(choice.text || "").trim();
    if (choice.mode === "source" && fromSource) return this.plain(fromSource(choice.source));
    return "";
  },
};
addEventListener("storage", event => {
  const store = {[QUESTIONS_KEY]: Questions, [BANKS_KEY]: Banks, [RESULTS_KEY]: Results, [EDITS_KEY]: Edits, [MATERIALS_KEY]: Materials, [FILTERS_KEY_SAVED]: SavedFilters}[event.key];
  if (store) { store.load(); document.dispatchEvent(new Event("bees:data-changed")); }
});

// Some forms became spellings of another entry (ながらにして of ながら): one grammar point,
// one set of marks, notes, questions and edits. What was kept under the old entry moves to
// the new one, once per browser, and again after importing an older copy. The same goes for
// explanations: a Yokubi lesson was listed once per headword and is now one explanation.
const MOVED_VERSION = 17;
const MovedKeys = {
  map: null,
  async load() {
    if (!this.map) {
      const response = await fetch(`${root}assets/moved-keys.json?v=${MOVED_VERSION}`);
      if (!response.ok) throw new Error("moved-keys");
      this.map = await response.json();
    }
    return this.map;
  },
  hasData() {
    return Object.keys(Study.data.grammars).length || Object.keys(Questions.data.questions).length ||
      Object.keys(Edits.data.pages).length || Results.data.sessions.length || Object.keys(SavedFilters.data.filters).length;
  },
  // Joins two texts without repeating one that is the same.
  join(a, b) { a = (a || "").trim(); b = (b || "").trim(); return a && b && a !== b ? `${a}\n\n${b}` : a || b; },
  // What you kept under a repeated explanation goes to the one that replaces it. If two of
  // them have different texts of yours on one page, the second stays as an explanation of its own.
  applyRows({rows = {}, lessons = {}}) {
    let moved = 0;
    for (const [pageKey, page] of Object.entries(Edits.data.pages)) {
      const slug = pageKey.slice(pageKey.indexOf(":") + 1);
      const place = id => {
        const source = id.slice(0, id.indexOf(":"));
        ((page.added ||= {})[id]) ||= {source, created: Date.now(), placed: true};
        (page.sources ||= {})[source] ||= {label: lessons[id].label, builtin: true, updated: Date.now()};
      };
      for (const [old, id] of Object.entries(rows)) {
        const row = page.rows && page.rows[old];
        const added = page.added && page.added[old];
        const removed = page.removed && page.removed[old];
        if (!row && !added && !removed) continue;
        moved++;
        if (added) { (page.added[id] ||= added); delete page.added[old]; }
        if (row) {
          delete page.rows[old];
          const mine = page.rows[id];
          if (!mine) page.rows[id] = row;
          else if (mine.html !== row.html) {
            const extra = "u-" + old.replace(":", "-");
            page.rows[extra] = row;
            (page.added ||= {})[extra] = {source: id.slice(0, id.indexOf(":")), created: row.updated || Date.now()};
          }
          if (lessons[id].gone.includes(slug)) place(id);
        }
        if (removed) {
          delete page.removed[old];
          // Hidden here, unless you had also put a repeat of it on this grammar point.
          if (!lessons[id].gone.includes(slug) && !(page.added && page.added[id])) page.removed[id] = removed;
        }
      }
      for (const [name, ids] of Object.entries(page.order || {})) {
        if (ids.some(id => rows[id])) { page.order[name] = [...new Set(ids.map(id => rows[id] || id))]; moved++; }
      }
    }
    for (const [old, note] of Object.entries(Study.data.entries)) {
      const id = rows[old];
      if (!id) continue;
      const into = Study.data.entries[id];
      if (!into) Study.data.entries[id] = Object.assign(note, {title: lessons[id].title[spanish ? 1 : 0]});
      else { into.note = this.join(into.note, note.note); Object.assign(into.places ||= {}, note.places); }
      delete Study.data.entries[old];
      moved++;
    }
    for (const q of Questions.all()) {
      const id = rows[q.entry];
      if (id) { q.entry = id; q.entryLabel = lessons[id].title[spanish ? 1 : 0]; moved++; }
    }
    return moved;
  },
  // A lesson studied everywhere it was listed stays studied where it is listed now, unless that
  // grammar point has another lesson of the source you had not studied.
  applyStudied({lessons = {}}) {
    const done = (slug, source) => !!(((Study.data.grammars[slug] || {}).sources || {})[source] || {}).studied;
    const all = Object.entries(lessons).map(([id, lesson]) => ({...lesson, source: id.slice(0, id.indexOf(":"))}));
    for (const lesson of all) lesson.studied = lesson.was.length > 0 && lesson.was.every(slug => done(slug, lesson.source));
    const before = new Set(all.flatMap(lesson => lesson.was));
    let moved = 0;
    for (const lesson of all.filter(item => item.studied)) {
      for (const [slug, expression] of lesson.now) {
        if (before.has(slug) || done(slug, lesson.source)) continue;
        if (!all.filter(item => item.source === lesson.source && item.now.some(([other]) => other === slug)).every(item => item.studied)) continue;
        Study.source(Study.edit(slug, expression), lesson.source, lesson.label).studied = true;
        moved++;
      }
    }
    return moved;
  },
  // An edition of a book the site no longer shows: its marks, notes and filters pass to the one it shows.
  applySources({sources = {}}) {
    let moved = 0;
    for (const [old, now] of Object.entries(sources)) {
      for (const item of Object.values(Study.data.grammars)) {
        const from = item.sources && item.sources[old];
        if (!from) continue;
        const into = item.sources[now];
        if (!into) { delete from.label; item.sources[now] = from; }
        else { into.studied ||= from.studied; into.note = this.join(into.note, from.note); }
        delete item.sources[old];
        moved++;
      }
      for (const {rule = {}} of Object.values(SavedFilters.data.filters)) {
        for (const part of ["sources", "order"]) {
          if (!Array.isArray(rule[part]) || !rule[part].includes(old)) continue;
          rule[part] = [...new Set(rule[part].map(name => name === old ? now : name))];
          moved++;
        }
      }
    }
    return moved;
  },
  apply(data, first = false) {
    const map = data.keys || {};
    let moved = this.applySources(data);
    for (const [old, to] of Object.entries(map)) {
      const item = Study.data.grammars[old];
      if (item) {
        const into = Study.data.grammars[to.key];
        if (!into) Study.data.grammars[to.key] = Object.assign(item, {expression: to.expression});
        else {
          into.studied ||= item.studied;
          into.later ||= item.later;
          into.summary = this.join(into.summary, item.summary);
          into.sources ||= {};
          for (const [name, source] of Object.entries(item.sources || {})) {
            const mine = into.sources[name];
            if (!mine) { into.sources[name] = source; continue; }
            mine.studied ||= source.studied;
            mine.note = this.join(mine.note, source.note);
          }
          into.updated = Math.max(into.updated || 0, item.updated || 0);
        }
        delete Study.data.grammars[old];
        moved++;
      }
      for (const edition of ["orig", "en", "es"]) {
        const page = Edits.data.pages[`${edition}:${old}`];
        if (!page) continue;
        const into = Edits.data.pages[`${edition}:${to.key}`];
        if (!into) Edits.data.pages[`${edition}:${to.key}`] = Object.assign(page, {expression: to.expression});
        else {
          for (const part of ["rows", "added", "removed", "order", "sources"]) {
            into[part] ||= {};
            for (const [id, value] of Object.entries(page[part] || {})) if (!(id in into[part])) into[part][id] = value;
          }
          if (page.head && !into.head) into.head = page.head;
        }
        delete Edits.data.pages[`${edition}:${old}`];
        moved++;
      }
    }
    for (const {places = {}} of Object.values(Study.data.entries)) {
      for (const old of Object.keys(places)) if (map[old]) { places[map[old].key] = map[old].expression; delete places[old]; moved++; }
    }
    for (const q of Questions.all()) {
      const to = map[q.grammar];
      if (to) { q.grammar = to.key; q.expression = to.expression; moved++; }
    }
    for (const session of Results.data.sessions) {
      for (const item of session.items || []) {
        const to = map[item.grammar];
        if (to) { item.grammar = to.key; item.expression = to.expression; moved++; }
      }
    }
    moved += this.applyRows(data);
    if (first) moved += this.applyStudied(data);
    if (moved) { Study.save(); Questions.save(); Edits.save(); Results.save(); SavedFilters.save(); }
    return moved;
  },
  async run() {
    try { return this.apply(await this.load()); } catch { return 0; }
  },
};
if ((Store.get("bees-keys-moved") || 0) < MOVED_VERSION) {
  if (!MovedKeys.hasData()) Store.set("bees-keys-moved", MOVED_VERSION, true);
  else MovedKeys.load().then(map => {
    const moved = MovedKeys.apply(map, true);
    Store.set("bees-keys-moved", MOVED_VERSION, true);
    if (moved) location.reload();  // the page was drawn with the old entries
  }).catch(() => { /* offline: tried again next time */ });
}

// Notes used to be one per source of a grammar point; now they are one per entry. The ones you
// had pass to the entry they were about: the source's first one on that grammar point. A note
// whose entry is no longer on the site stays where it was, and Notes still shows it.
const EntryNotes = {
  legacy() {
    return Object.entries(Study.data.grammars).flatMap(([slug, item]) => Object.entries(item.sources || {})
      .filter(([, source]) => (source.note || "").trim() && !source.kept).map(([name, source]) => ({slug, item, name, source})));
  },
  // A source's entries, from its page; [] when the site has no such source.
  async rows(name) {
    const response = await fetch(`${root}${spanish ? "es/" : ""}sources/${encodeURIComponent(name)}/`);
    if (response.status === 404) return [];
    if (!response.ok) throw new Error("source");
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    return JSON.parse(doc.querySelector("#source-entries").textContent);
  },
  target(slug, name, rows) {
    const pages = ["orig", "en", "es"].map(e => Edits.data.pages[`${e}:${slug}`]).filter(Boolean);
    const here = rows.filter(row => row.g.some(place => place[1] === slug) || (row.p && row.p[1] === slug));
    const row = here.find(row => !pages.some(page => (page.removed || {})[row.u])) || here[0];
    if (row) return {id: row.u, title: row.h, places: [...row.g, ...(row.p ? [[row.p[2], row.p[1]]] : [])].map(([expression, key]) => [key, expression])};
    for (const page of pages) for (const [id, added] of Object.entries(page.added || {})) {
      if (added.source !== name) continue;
      const known = rows.find(row => row.u === id);
      const text = new DOMParser().parseFromString((page.rows && page.rows[id] || {}).html || "", "text/html");
      return {id, title: known ? known.h : (text.querySelector("h3") || {}).textContent || "", places: []};
    }
    return null;
  },
  async run() {
    const lists = new Map();
    await Promise.all([...new Set(this.legacy().map(old => old.name))].map(async name => {
      try { lists.set(name, /^own-/.test(name) ? [] : await this.rows(name)); } catch { /* offline: tried again next time */ }
    }));
    if (!lists.size) return 0;
    Study.load();  // what changed meanwhile
    let moved = 0;
    for (const {slug, item, name, source} of this.legacy()) {
      if (!lists.has(name)) continue;
      const to = this.target(slug, name, lists.get(name));
      if (!to) { source.kept = true; continue; }
      const entry = Study.data.entries[to.id] ||= {note: "", source: name, label: source.label || name, title: to.title, places: {}, updated: 0};
      if (!entry.note.includes(source.note.trim())) entry.note = MovedKeys.join(entry.note, source.note);
      entry.updated = Math.max(entry.updated || 0, item.updated || 0);
      if (source.locked) entry.locked = true;
      for (const [key, expression] of [[slug, item.expression], ...to.places]) {
        entry.places[key] ||= expression;
        Study.data.grammars[key] ||= {expression, summary: "", studied: false, later: false, sources: {}, updated: entry.updated};
      }
      source.note = "";
      delete source.locked;
      moved++;
    }
    Study.save();
    if (moved) document.dispatchEvent(new Event("bees:data-changed"));
    return moved;
  },
};
addEventListener("load", () => {
  if ((Store.get("bees-keys-moved") || 0) < MOVED_VERSION || !EntryNotes.legacy().length) return;
  EntryNotes.run().then(moved => {
    if (moved) toast("✓ " + (spanish ? "Tus notas ahora son por entrada: cada una pasó a la entrada de su fuente." : "Your notes are now one per entry: each went to its source's entry."),
                     [[spanish ? "Ver mis notas" : "See my notes", () => { location.href = `${root}${edition}notes/`; }]], 9000);
  }).catch(() => { /* tried again next time */ });
});

// Only harmless markup is kept from an edited explanation (or from an imported copy).
const CLEAN_TAGS = new Set(["P", "BR", "DIV", "SPAN", "RUBY", "RT", "RP", "STRONG", "B", "EM", "I", "U", "S", "STRIKE", "DEL", "MARK",
  "SUB", "SUP", "SMALL", "UL", "OL", "LI", "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TD", "TH", "H3", "H4", "H5", "DETAILS",
  "SUMMARY", "FIGURE", "FIGCAPTION", "IMG", "A", "BLOCKQUOTE", "CODE", "PICTURE", "SOURCE"]);
const CLEAN_DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "svg", "MATH", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT"]);
const CLEAN_ATTRIBUTES = {"*": ["class", "lang"], A: ["href"], IMG: ["src", "srcset", "sizes", "alt", "width", "height", "loading", "decoding", "referrerpolicy"],
                          SOURCE: ["srcset", "type", "media", "sizes"], TD: ["colspan", "rowspan"], TH: ["colspan", "rowspan"], DETAILS: ["open"], SPAN: ["data-label"]};
// A link to a grammar page of this site, written for the page you are on (kept text moves
// between pages at different depths, editions and addresses); "" for any other address.
function siteLink(href) {
  let path = String(href || "").trim();
  const home = new URL(root || "./", location.href).href;
  if (path.startsWith(home)) path = path.slice(home.length);
  const match = /^(?:\.{0,2}\/)*(?:(?:es|en)\/)?grammar\/([0-9a-f]{20})\/?(#[^\s"'<>]*)?$/.exec(path);
  return match ? `${root}${edition}grammar/${match[1]}/${match[2] || ""}` : "";
}
function cleanHtml(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const box = doc.body.firstChild;
  const walk = node => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) continue;
      if (child.nodeType !== 1 || CLEAN_DROP.has(child.tagName)) { child.remove(); continue; }
      walk(child);
      if (!CLEAN_TAGS.has(child.tagName)) { child.replaceWith(...child.childNodes); continue; }
      for (const attribute of [...child.attributes]) {
        if (!CLEAN_ATTRIBUTES["*"].includes(attribute.name) && !(CLEAN_ATTRIBUTES[child.tagName] || []).includes(attribute.name)) child.removeAttribute(attribute.name);
      }
      if (child.tagName === "A") {
        const own = siteLink(child.getAttribute("href"));
        if (own) child.setAttribute("href", own);
        else if (!/^https?:\/\//i.test(child.getAttribute("href") || "")) child.removeAttribute("href");
        else { child.setAttribute("rel", "noreferrer"); child.setAttribute("target", "_blank"); }
      }
      for (const name of ["src", "srcset"]) if (/^\s*(javascript|data|vbscript):/i.test(child.getAttribute(name) || "")) child.removeAttribute(name);
    }
  };
  walk(box);
  return box.innerHTML;
}

// Your version of the page is put in place before anything else reads it (the source and level
// filters, study mode and questions mode all see it). The originals are kept for edit mode.
const EditState = {originals: new Map(), order: new Map()};
// Puts cleaned markup in a node; your own pictures ("img:…") are loaded from this browser.
function placeHtml(node, html) {
  const holder = document.createElement("template");
  holder.innerHTML = cleanHtml(html);
  for (const img of holder.content.querySelectorAll('img[src^="img:"]')) { img.dataset.ref = img.getAttribute("src"); img.removeAttribute("src"); }
  node.replaceChildren(holder.content);
  for (const img of node.querySelectorAll("img[data-ref]")) Images.url(img.dataset.ref).then(url => { if (url) img.src = url; }).catch(() => {});
}
const ownSourceLabel = name => name;
(function applyEdits() {
  const entry = document.querySelector(".entry-wrap[data-study-key]");
  const content = entry && entry.querySelector(".entry-content");
  if (!content) return;
  for (const sense of content.querySelectorAll(".sense[data-source-row]")) {
    EditState.originals.set(sense.dataset.sourceRow, {html: sense.innerHTML, level: sense.dataset.level || ""});
  }
  for (const section of content.querySelectorAll(".source-section[data-source]")) {
    EditState.order.set(section.dataset.source, [...section.querySelectorAll(":scope > .sense[data-source-row]")].map(sense => sense.dataset.sourceRow));
  }
  const page = Edits.get(entry.dataset.studyKey);
  if (!page) return;
  const find = id => content.querySelector(`.sense[data-source-row="${CSS.escape(id)}"]`);
  const section = name => content.querySelector(`.source-section[data-source="${CSS.escape(name)}"]`);
  // A source of yours, or one of the site's that you placed an explanation of here.
  const placedFrom = name => Object.values(page.added || {}).some(item => item.source === name);
  for (const [name, source] of Object.entries(page.sources || {})) if (!section(name) && (!source.builtin || placedFrom(name))) addOwnSource(name, Edits.ownSource(name) || source);
  for (const [id, added] of Object.entries(page.added || {})) {
    const home = section(added.source);
    if (!home || find(id)) continue;
    const sense = element("div", "sense user-added");
    sense.dataset.sourceRow = id;
    home.append(sense);
  }
  for (const [id, row] of Object.entries(page.rows || {})) {
    const sense = find(id);
    if (!sense) continue;
    placeHtml(sense, row.html);
    if (row.level) sense.dataset.level = row.level; else delete sense.dataset.level;
    if (EditState.originals.has(id)) sense.classList.add("user-edited");
  }
  for (const [name, ids] of Object.entries(page.order || {})) {
    const home = section(name);
    if (!home) continue;
    for (const id of ids) { const sense = find(id); if (sense && sense.parentElement === home) home.append(sense); }
  }
  for (const id of Object.keys(page.removed || {})) {
    const sense = find(id);
    if (!sense) continue;
    sense.classList.add("user-removed");
    sense.hidden = true;
  }
})();
// Sources you took away leave every grammar point (unless that would leave it empty).
(function dropSources() {
  const content = document.querySelector(".entry-wrap[data-study-key] .entry-content");
  if (!content) return;
  const dropped = Dropped.all();
  const sections = [...content.querySelectorAll(".source-section[data-source]")];
  const gone = sections.filter(section => dropped.has(section.dataset.source));
  if (!gone.length || gone.length === sections.length) return;
  for (const section of gone) {
    section.remove();
    document.querySelector(`.source-picker .source-chip[data-source="${CSS.escape(section.dataset.source)}"]`)?.remove();
  }
  const note = element("p", "dropped-note");
  note.append(spanish ? `${gone.length} fuente${gone.length === 1 ? "" : "s"} quitada${gone.length === 1 ? "" : "s"} por ti no se muestra${gone.length === 1 ? "" : "n"} aquí. `
                      : `${gone.length} source${gone.length === 1 ? "" : "s"} you took away ${gone.length === 1 ? "is" : "are"} not shown here. `);
  const link = element("a", "", spanish ? "Gestionar fuentes" : "Manage sources");
  link.href = `${root}${edition}sources/#mine`;
  note.append(link);
  content.prepend(note);
})();
// Sources in your order: this grammar point's own, or the one in Sources, or the site's. The
// site's order is kept to go back to it.
let siteSourceOrder = null;
function orderSources() {
  const content = document.querySelector(".entry-wrap[data-study-key] .entry-content");
  if (!content) return;
  const key = content.closest(".entry-wrap").dataset.studyKey;
  const sections = [...content.querySelectorAll(":scope > .source-section[data-source]")];
  if (!sections.length) return;
  const names = sections.map(section => section.dataset.source);
  siteSourceOrder = siteSourceOrder ? [...siteSourceOrder.filter(name => names.includes(name)), ...names.filter(name => !siteSourceOrder.includes(name))] : names;
  const wanted = SourceView.sorted(key, siteSourceOrder);
  const marker = document.createComment("sources");
  sections[0].before(marker);
  let at = marker;
  for (const name of wanted) { const section = sections[names.indexOf(name)]; at.after(section); at = section; }
  marker.remove();
  wanted.forEach((name, index) => {
    const number = sections[names.indexOf(name)].querySelector(".source-number");
    if (number) number.textContent = String(index + 1).padStart(2, "0");
  });
  const chips = document.querySelector(".source-picker .picker-chips");
  if (chips) {
    const byName = new Map([...chips.querySelectorAll(":scope > .source-chip[data-source]")].map(chip => [chip.dataset.source, chip]));
    const first = chips.firstElementChild;
    const placed = wanted.map(name => byName.get(name)).filter(Boolean);
    if (first) first.before(...placed); else chips.append(...placed);
  }
}
orderSources();

// Showing or hiding sources and putting them in order (↑ ↓, or dragging). On a grammar point it
// is for that one; in Sources, for all of them. `onSave` gets {order, hidden, moved}.
function sourceSetupDialog({title, intro, items, hidden, siteOrder = null, onSave, extra = []}) {
  const say = (en, es) => (spanish ? es : en);
  let order = items.map(item => item.name);
  const labels = new Map(items.map(item => [item.name, item.label]));
  const off = new Set([...hidden].filter(name => order.includes(name)));
  let moved = false;
  const box = element("div", "ss");
  if (intro) box.append(element("p", "qe-help ss-intro", intro));
  const tools = element("div", "ss-tools");
  const make = (className, text, title, action) => { const node = element("button", className, text); node.type = "button"; if (title) node.title = title; node.addEventListener("click", action); return node; };
  const showAll = make("quiz-secondary", "👁 " + say("Show all", "Mostrar todas"), "", () => { off.clear(); draw(); });
  const reset = make("quiz-secondary", "↺ " + say("The site's order", "Orden del sitio"), say("Back to the order the site gives", "Volver al orden que da el sitio"), () => {
    order = siteOrder ? SourceView.by(order, siteOrder) : order.slice().sort((a, b) => labels.get(a).localeCompare(labels.get(b)));
    moved = "site";
    draw();
  });
  tools.append(showAll, reset);
  // A set of sources from "My filters": which show and in what order (then Save applies it).
  SourceNames.learn(items.map(item => [item.name, item.label]));
  if (typeof savedFilterMenu === "function") {
    const sets = savedFilterMenu("sources", {
      apply: f => { if (!f) return; const rule = f.rule || {}; if (rule.order && rule.order.length) { order = SourceView.by(order, rule.order); moved = true; }
                    if (rule.show && rule.show.length) { off.clear(); for (const name of order) if (!rule.show.includes(name)) off.add(name); } draw(); },
      current: () => ({show: order.filter(name => !off.has(name)), order: [...order]}),
    });
    tools.append(sets);
  }
  const list = element("ol", "ss-list");
  const count = element("p", "qe-help ss-count");
  box.append(tools, list, count);
  const move = (name, to) => {
    const at = order.indexOf(name);
    if (at < 0 || to < 0 || to >= order.length || to === at) return;
    order.splice(to, 0, order.splice(at, 1)[0]);
    moved = true;
  };
  let dragged = null;
  function draw(focus = null) {
    list.replaceChildren();
    order.forEach((name, index) => {
      const row = element("li", "ss-row" + (off.has(name) ? " is-off" : ""));
      row.draggable = true;
      row.dataset.name = name;
      const grip = element("span", "ss-grip", "⋮⋮");
      grip.setAttribute("aria-hidden", "true");
      const check = element("label", "ss-check");
      const input = element("input");
      input.type = "checkbox";
      input.checked = !off.has(name);
      input.addEventListener("change", () => { input.checked ? off.delete(name) : off.add(name); row.classList.toggle("is-off", !input.checked); counted(); });
      check.append(input, element("span", "ss-name", labels.get(name)));
      const up = make("q-tool ss-up", "↑", say("Move up", "Subir"), () => { move(name, index - 1); draw([name, "up"]); });
      const down = make("q-tool ss-down", "↓", say("Move down", "Bajar"), () => { move(name, index + 1); draw([name, "down"]); });
      up.disabled = index === 0;
      down.disabled = index === order.length - 1;
      row.append(grip, element("span", "ss-number", String(index + 1).padStart(2, "0")), check, up, down);
      row.addEventListener("dragstart", event => { dragged = name; row.classList.add("is-dragged"); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", name); });
      row.addEventListener("dragend", () => { dragged = null; draw(); });
      row.addEventListener("dragover", event => {
        if (!dragged || dragged === name) return;
        event.preventDefault();
        move(dragged, order.indexOf(name));
        draw();
        list.querySelector(`[data-name="${CSS.escape(dragged)}"]`)?.classList.add("is-dragged");
      });
      list.append(row);
    });
    if (focus) {
      const node = list.querySelector(`[data-name="${CSS.escape(focus[0])}"] .ss-${focus[1]}`);
      (node && !node.disabled ? node : list.querySelector(`[data-name="${CSS.escape(focus[0])}"] input`))?.focus();
    }
    counted();
  }
  function counted() {
    const shown = order.filter(name => !off.has(name)).length;
    count.textContent = say(`${shown} of ${order.length} shown`, `${shown} de ${order.length} visibles`) + (shown ? "" : " · " + say("with none, all of them are shown", "si no queda ninguna, se muestran todas"));
  }
  draw();
  const foot = element("div", "qe-foot ss-foot");
  const state = () => ({order: [...order], hidden: new Set(off), moved});
  for (const [label, action, help] of extra) foot.append(make("quiz-secondary", label, help || "", () => { action(state()); close(); }));
  const cancel = make("qe-secondary", say("Cancel", "Cancelar"), "", () => close());
  const save = make("qe-primary", say("Save", "Guardar"), "", () => { onSave(state()); close(); });
  foot.append(element("span", "qe-spacer"), cancel, save);
  box.append(foot);
  const close = modal(title, box, {wide: true});
  setTimeout(() => save.focus(), 0);
}

// Your description and "Also found as", where you changed them (edit mode, ✎ on the heading).
const HeadState = {meaning: null, variants: null};
function applyHead() {
  const entry = document.querySelector(".entry-wrap[data-study-key]");
  if (!entry) return;
  const key = entry.dataset.studyKey;
  const meaning = entry.querySelector(".entry-meaning");
  const variants = entry.querySelector("p.variants");
  if (HeadState.meaning === null) {
    HeadState.meaning = meaning ? meaning.textContent : "";
    HeadState.variants = variants ? variants.querySelector("span").textContent : "";
  }
  const page = Edits.get(key);
  const head = page && page.head || {};
  if (meaning) {
    const choice = Describe.choice(key);
    const text = Describe.text(choice, key, name => {
      const section = entry.querySelector(`.source-section[data-source="${CSS.escape(name)}"]`);
      const first = section && [...section.querySelectorAll(":scope > .sense:not(.user-removed) .definition-field .source-prose, :scope > .sense:not(.user-removed) .definition-field")]
        .find(node => node.textContent.trim());
      return first ? first.innerHTML : "";
    });
    meaning.textContent = text || HeadState.meaning;
    meaning.classList.toggle("user-meaning", !!text);
    meaning.title = text ? ({mine: spanish ? "Tu resumen" : "Your summary", fixed: spanish ? "Tu descripción" : "Your description",
                             source: (spanish ? "Primera explicación de: " : "First explanation of: ") + (entry.querySelector(`.source-section[data-source="${CSS.escape(choice.source)}"] h2`)?.textContent || choice.source)}[choice.mode] || "") : "";
  }
  if (typeof head.variants === "string") {
    const list = head.variants.split(/[,、，\n]/).map(form => form.trim()).filter(Boolean);
    let node = entry.querySelector("p.variants");
    if (!node && list.length) {
      node = element("p", "variants", (spanish ? "También aparece como" : "Also found as") + " ");
      const span = element("span");
      span.lang = "ja";
      node.append(span);
      entry.querySelector(".entry-meta")?.after(node);
    }
    if (node) { node.hidden = !list.length; node.querySelector("span").textContent = list.join(", "); node.classList.add("user-variants"); }
  } else if (variants) {
    variants.hidden = !HeadState.variants;
    variants.querySelector("span").textContent = HeadState.variants;
    variants.classList.remove("user-variants");
  }
}
applyHead();
document.addEventListener("bees:data-changed", applyHead);
// A source of your own: a section like the others and its chip in the source picker.
function addOwnSource(name, source) {
  const content = document.querySelector(".entry-content");
  const number = content.querySelectorAll(".source-section").length + 1;
  const section = element("section", "source-section user-source");
  section.id = "source-" + name;
  section.dataset.source = name;
  const heading = element("div", "source-heading");
  const left = element("div");
  left.append(element("span", "source-number", String(number).padStart(2, "0")), element("h2", "", source.label || name));
  heading.append(left);
  if (/^https?:\/\//i.test(source.url || "")) {
    const link = element("a", "upstream-link", spanish ? "Visitar la fuente ↗" : "Visit source ↗");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    heading.append(link);
  }
  section.append(heading);
  content.append(section);
  const chips = document.querySelector(".picker-chips");
  if (chips) {
    const chip = element("span", "source-chip");
    chip.dataset.source = name;
    chip.dataset.lang = spanish ? "es" : "en";
    const toggle = element("button", "chip-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-pressed", "true");
    toggle.title = spanish ? "Mostrar u ocultar esta fuente (doble clic: solo esta)" : "Show or hide this source (double-click: only this one)";
    const check = element("span", "chip-check");
    check.setAttribute("aria-hidden", "true");
    toggle.append(check, document.createTextNode(source.label || name));
    chip.append(toggle);
    chips.append(chip);
  }
  return section;
}

function saveFile(name, type, text) {
  const link = element("a");
  link.href = URL.createObjectURL(new Blob([text], {type}));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
const today = () => new Date().toISOString().slice(0, 10);

// A full copy: notes and marks, questions and banks, how you answered them, exams, formats, edits and pictures.
// The notes stay at the top level ("grammars"), as in the first notes exports.
const Backup = {
  async collect() {
    const images = {};
    for (const id of Images.used()) {
      try { const data = await Images.dataUrl("img:" + id); if (data) images[id] = data; } catch { /* ignore */ }
    }
    return {app: "shiori", v: 3, exported: new Date().toISOString(), grammars: Study.data.grammars, entryNotes: Study.data.entries,
            questions: Questions.data.questions, materials: Materials.data.materials, filters: SavedFilters.data.filters, hiddenFilters: SavedFilters.data.hidden, banks: Banks.data.banks, bankGroups: Banks.data.groups, results: [],
            edits: Edits.data.pages, mine: Edits.mine(), exams: (Store.get("bees-exams") || {exams: {}}).exams,
            settings: {prefs: Prefs.all(), hiddenSources: [...HiddenSources.all()], droppedSources: [...Dropped.all()], entryView: SourceView.pages()},
            formats: (Store.get("bees-formats") || {formats: {}}).formats, hiddenFormats: (Store.get("bees-formats") || {}).hidden || [],
            answers: (Store.get("bees-answers") || {q: {}}).q, images};
  },
  async download() {
    saveFile(`shiori-${today()}.json`, "application/json", JSON.stringify(await this.collect(), null, 1));
    Store.set("bees-last-backup", String(Date.now()), true);
    toast("✓ " + t("Copy saved"), [], 2500);
  },
  // Adds what is new and keeps, of anything in both, the version changed last.
  async restore(data) {
    if (!data || typeof data !== "object" || (typeof data.grammars !== "object" && typeof data.questions !== "object")) throw new Error("format");
    const counts = {grammars: [0, 0], questions: [0, 0], banks: [0, 0], results: 0, edits: 0, images: 0, formats: 0};
    for (const [id, url] of Object.entries(data.images || {})) {
      if (/^[\w-]+$/.test(id) && /^data:(image|audio|video)\//.test(String(url))) {
        try { await Images.fromDataUrl(id, url); counts.images++; } catch { /* ignore */ }
      }
    }
    const merge = (mine, theirs, stamp) => {
      const result = [0, 0];
      for (const [id, item] of Object.entries(theirs || {})) {
        if (!item || typeof item !== "object") continue;
        if (!mine[id]) { mine[id] = item; result[0]++; } else if (stamp(item) > stamp(mine[id])) { mine[id] = item; result[1]++; }
      }
      return result;
    };
    counts.grammars = merge(Study.data.grammars, data.grammars, i => i.updated || 0);
    const notes = Object.fromEntries(Object.entries(data.entryNotes && typeof data.entryNotes === "object" ? data.entryNotes : {}).filter(([, e]) => e && typeof e.note === "string" && e.places && typeof e.places === "object"));
    counts.notes = merge(Study.data.entries, notes, e => e.updated || 0);
    counts.questions = merge(Questions.data.questions, data.questions, q => q.updated || 0);
    counts.materials = merge(Materials.data.materials, data.materials && typeof data.materials === "object" ? data.materials : {}, m => m.updated || 0);
    Materials.save();
    // A ready-made filter sent as it is (never changed) is already here: it is not a change.
    const incoming = Object.fromEntries(Object.entries(data.filters && typeof data.filters === "object" ? data.filters : {}).filter(([id, f]) => !(SavedFilters.isBase(id) && f && !f.updated)));
    counts.filters = merge(SavedFilters.data.filters, incoming, f => f.updated || 0);
    for (const id of Array.isArray(data.hiddenFilters) ? data.hiddenFilters : []) if (typeof id === "string" && !SavedFilters.data.hidden.includes(id)) SavedFilters.data.hidden.push(id);
    SavedFilters.save();
    counts.banks = merge(Banks.data.banks, data.banks, b => b.updated || 0);
    merge(Banks.data.groups, data.bankGroups && typeof data.bankGroups === "object" ? data.bankGroups : {}, g => g.updated || 0);
    const known = new Set(Results.data.sessions.map(s => s.id));
    for (const session of Array.isArray(data.results) ? data.results : []) {
      if (session && session.id && session.kind === "exam" && !known.has(session.id)) { Results.data.sessions.push(session); counts.results++; }
    }
    Results.data.sessions.sort((a, b) => (b.finished || 0) - (a.finished || 0));
    for (const [key, page] of Object.entries(data.edits || {})) {
      if (!page || typeof page !== "object") continue;
      const mine = Edits.data.pages[key] ||= {expression: page.expression};
      for (const part of ["rows", "added", "removed", "order", "sources"]) mine[part] ||= {};
      const [added, updated] = merge(mine.rows, page.rows, row => row.updated || 0);
      counts.edits += added + updated;
      for (const part of ["added", "removed", "order", "sources"]) for (const [id, value] of Object.entries(page[part] || {})) if (!(id in mine[part])) mine[part][id] = value;
      if (page.head && typeof page.head === "object" && (!mine.head || (page.head.updated || 0) > (mine.head.updated || 0))) { mine.head = page.head; counts.edits++; }
    }
    if (data.mine && typeof data.mine === "object") {
      const list = Edits.mine();
      for (const [name, source] of Object.entries(data.mine)) {
        if (!/^own-[\w-]+$/.test(name) || !source || typeof source !== "object") continue;
        if (!list[name] || (source.updated || 0) > (list[name].updated || 0)) list[name] = {label: String(source.label || name).slice(0, 80), url: /^https?:\/\//i.test(source.url || "") ? source.url : "", created: source.created || Date.now(), updated: source.updated || Date.now()};
      }
    }
    const settings = data.settings && typeof data.settings === "object" ? data.settings : null;
    if (settings) {
      if (settings.prefs && typeof settings.prefs === "object") for (const [name, value] of Object.entries(settings.prefs)) if (Prefs.get(name) === null) Prefs.set(name, value);
      for (const name of Array.isArray(settings.hiddenSources) ? settings.hiddenSources : []) if (typeof name === "string") HiddenSources.set(name, true);
      for (const name of Array.isArray(settings.droppedSources) ? settings.droppedSources : []) if (typeof name === "string") Dropped.set(name, true);
      // A grammar point's own sources setup: the most recent one wins.
      if (settings.entryView && typeof settings.entryView === "object") {
        const pages = SourceView.pages();
        for (const [key, page] of Object.entries(settings.entryView)) {
          if (!page || typeof page !== "object" || (pages[key] && (pages[key].updated || 0) >= (page.updated || 0))) continue;
          pages[key] = {hide: Array.isArray(page.hide) ? page.hide.filter(n => typeof n === "string") : [], show: Array.isArray(page.show) ? page.show.filter(n => typeof n === "string") : [],
                        order: Array.isArray(page.order) ? page.order.filter(n => typeof n === "string") : null, expression: String(page.expression || ""), updated: page.updated || Date.now()};
        }
        Store.set(VIEW_KEY, SourceView.data, true);
      }
    }
    if (data.exams && typeof data.exams === "object") {
      const exams = Store.get("bees-exams") || {v: 1, exams: {}};
      for (const [id, exam] of Object.entries(data.exams)) if (exam && !exams.exams[id]) exams.exams[id] = exam;
      Store.set("bees-exams", exams);
    }
    // Formats (yours, and your changes to the ready-made ones) before the questions that use them
    // are checked; and what you answered, keeping the most recent of each question.
    if (typeof Formats !== "undefined") {
      for (const [id, format] of Object.entries(data.formats && typeof data.formats === "object" ? data.formats : {})) {
        if (!format || typeof format !== "object" || !format.type || !format.name) continue;
        const mine = Formats.data.formats[id];
        if (!mine || (format.updated || 0) > (mine.updated || 0)) { Formats.data.formats[id] = {...format, id}; counts.formats++; }
      }
      for (const id of Array.isArray(data.hiddenFormats) ? data.hiddenFormats : []) if (typeof id === "string" && !Formats.data.hidden.includes(id)) Formats.data.hidden.push(id);
      Formats.save();
    }
    if (typeof Answers !== "undefined" && data.answers && typeof data.answers === "object") {
      for (const [id, a] of Object.entries(data.answers)) if (a && typeof a === "object" && (!Answers.data.q[id] || (a.last || 0) > (Answers.data.q[id].last || 0))) Answers.data.q[id] = a;
      Answers.save();
    }
    Study.save(); Questions.save(); Banks.save(); Results.save(); Edits.save();
    if (typeof Formats !== "undefined") Formats.migrate();
    // An old copy's exam results become each question's record and each template's last score.
    if (typeof retireResults !== "undefined") { Exams.load(); counts.results = retireResults(); }  // with the templates just imported
    await MovedKeys.run();
    await EntryNotes.run().catch(() => 0);  // a copy from when notes were one per source
    return counts;
  },
};

// A reminder to export a copy, at most once a week, when the data changed since the last copy
// and that copy (or the first data) is more than two weeks old.
setTimeout(() => {
  const changed = Store.get("bees-changed", 0), since = Store.get("bees-data-since", 0);
  const last = Store.get("bees-last-backup", 0), nagged = Store.get("bees-backup-nag", 0);
  const hasData = Object.keys(Study.data.grammars).length || Questions.all().length;
  if (!hasData || !changed || changed <= last || Date.now() - (last || since) < 14 * DAY || Date.now() - nagged < 7 * DAY) return;
  if (document.querySelector(".runner")) return;
  Store.set("bees-backup-nag", String(Date.now()), true);
  toast(t(last ? "Your notes, questions and edits live only in this browser. It has been a while since your last copy."
               : "You have never exported a copy of your notes, questions and edits; they live only in this browser."),
        [[t("Export a copy"), () => Backup.download(), "toast-button primary-action"], [t("Later"), null]], 0);
}, 4000);
// Once there is data, ask the browser to keep it (Chrome and Edge decide without asking you).
setTimeout(() => {
  if (Object.keys(Study.data.grammars).length || Questions.all().length || Object.keys(Edits.data.pages).length) Persist.persist().catch(() => {});
}, 5000);
// Unused pictures are cleared once a day, when the page is idle.
setTimeout(() => { if ("indexedDB" in window) Images.cleanup().catch(() => {}); }, 6000);

// Pitch accent (Tokyo): {はし:2} is the word in kana and its accent number (0 heiban, 1 atamadaka,
// n the mora after which the pitch falls). Small kana join the mora before; っ, ー and ん count.
// Drawn as a line over the high morae and under the low ones, with a tick where it falls, and a
// small mark for the particle after the word (high only in heiban).
const PITCH = /\{([\u3041-\u30ff]+):(\d{1,2})\}/g;
const morae = kana => (kana.match(/.[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮヵヶ]*/gu) || []);
function pitchNode(kana, n) {
  const list = morae(kana);
  n = Number(n);
  if (!list.length || n > list.length) return null;
  const high = i => n === 1 ? i === 0 : i > 0 && (n === 0 || i < n);
  const box = element("span", "pitch");
  box.lang = "ja";
  const label = `${kana} [${n}]`;
  box.title = label;
  box.setAttribute("aria-label", label);
  list.forEach((mora, i) => {
    const node = element("span", "pm " + (high(i) ? "h" : "l"), mora);
    if (high(i) && i > 0 && !high(i - 1)) node.classList.add("up");
    if (high(i) && (i === list.length - 1 ? n !== 0 : !high(i + 1))) node.classList.add("down");
    node.setAttribute("aria-hidden", "true");
    box.append(node);
  });
  const particle = element("span", "pm pp " + (n === 0 ? "h" : "l"), "▸");
  particle.setAttribute("aria-hidden", "true");
  box.append(particle);
  return box;
}

// A note shown as Markdown: paragraphs, # headings, - and 1. lists, > quotes, **bold**,
// *italic*, `code`, {漢字|かんじ} furigana, {はし:2} pitch accent, [links](https://…) and
// ![pictures](img:…|https://…). Text is escaped
// first; only web and stored-picture addresses become links or images.
function renderMarkdown(text) {
  const box = element("div", "note-rendered");
  const esc = value => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const inline = value => esc(value)
    .replace(/!\[([^\]]*)\]\((img:[\w-]+|https?:\/\/[^)\s]+)\)/g, '<img data-ref="$2" alt="$1">')
    .replace(PITCH, (all, kana, n) => { const node = pitchNode(kana, n); return node ? node.outerHTML : all; })
    .replace(/\{([^{}|]+)\|([^{}]+)\}/g, "<ruby>$1<rp>(</rp><rt>$2</rt><rp>)</rp></ruby>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\+\+([^+]+)\+\+/g, "<u>$1</u>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  const html = [];
  let paragraph = [], list = null, quote = [];
  const flush = () => {
    if (paragraph.length) html.push(`<p>${paragraph.map(inline).join("<br>")}</p>`);
    if (list) html.push(`<${list.tag}>${list.items.map(item => `<li>${inline(item)}</li>`).join("")}</${list.tag}>`);
    if (quote.length) html.push(`<blockquote>${quote.map(inline).join("<br>")}</blockquote>`);
    paragraph = []; list = null; quote = [];
  };
  for (const line of String(text || "").split(/\r?\n/)) {
    let m;
    if (!line.trim()) { flush(); continue; }
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { flush(); const h = Math.min(6, m[1].length + 3); html.push(`<h${h}>${inline(m[2])}</h${h}>`); continue; }
    if ((m = line.match(/^\s*>\s?(.*)$/))) { if (paragraph.length || list) flush(); quote.push(m[1]); continue; }
    if ((m = line.match(/^\s*([-*]|\d+[.)])\s+(.*)$/))) {
      const tag = /\d/.test(m[1]) ? "ol" : "ul";
      if (paragraph.length || quote.length || (list && list.tag !== tag)) flush();
      if (!list) list = {tag, items: []};
      list.items.push(m[2]);
      continue;
    }
    if (list || quote.length) flush();
    paragraph.push(line);
  }
  flush();
  box.innerHTML = html.join("");
  // Pictures, sound and video: `box.media` resolves to the audio and video players once shown.
  const players = [];
  for (const img of box.querySelectorAll("img[data-ref]")) {
    img.loading = "lazy";
    players.push(Images.media(img.getAttribute("data-ref")).then(({src, kind}) => {
      if (!src) { img.replaceWith(element("span", "note-image-missing", t("Image not found"))); return null; }
      if (kind === "image") { img.src = src; return null; }
      const node = mediaPlayer(kind, src, img.alt);
      img.replaceWith(node);
      return kind === "youtube" ? null : node;
    }).catch(() => null));
    img.addEventListener("click", () => Images.show(img.src, img.alt));
  }
  box.media = Promise.all(players).then(list => list.filter(Boolean));
  return box;
}
function mediaPlayer(kind, src, label) {
  if (kind === "youtube") {
    const frame = element("iframe", "md-youtube");
    frame.src = src;
    frame.title = label || "YouTube";
    frame.loading = "lazy";
    frame.allow = "encrypted-media; picture-in-picture; fullscreen";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    const wrap = element("span", "md-youtube-wrap");
    wrap.append(frame);
    return wrap;
  }
  const node = element(kind, "md-" + kind);
  node.controls = true;
  // A linked file is only fetched when played: a bank full of links does not download them
  // all at once (servers such as Wikimedia refuse many requests in a row).
  const remote = /^https?:/i.test(src);
  node.preload = remote ? "none" : "metadata";
  node.src = src;
  if (kind === "video") node.playsInline = true;
  if (label) node.setAttribute("aria-label", label);
  if (!remote) return node;
  node.addEventListener("error", () => {
    if (node.nextSibling && node.nextSibling.classList && node.nextSibling.classList.contains("md-failed")) return;
    const note = element("span", "md-failed", (spanish ? "No se pudo cargar. " : "Could not load it. "));
    const link = element("a", "", spanish ? "Abrir el archivo ↗" : "Open the file ↗");
    link.href = src;
    link.target = "_blank";
    link.rel = "noopener";
    note.append(link);
    node.after(note);
  });
  return node;
}

function slugOf(path) { return String(path).split("/").filter(Boolean).pop(); }

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function fold(text) {
  return String(text).normalize("NFKC").toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, char => String.fromCharCode(char.charCodeAt(0) - 0x60))
    .replace(/[〜~]/g, "").replace(/\s+/g, " ").trim();
}

// The library's study filter: pending, in progress, studied, review later.
function matchesStudy(want, key) {
  if (!want) return true;
  const item = Study.get(key);
  if (want === "pending") return !(item && item.studied);
  if (want === "progress") return Study.inProgress(item, key);
  return !!(item && item[want]);
}

function grammarCard(record) {
  const card = element("a", "grammar-card");
  card.href = root + record.path;
  const top = element("div", "card-top");
  for (const level of record.levels) top.append(element("span", "level " + level.toLowerCase(), level));
  const arrow = element("span", "card-arrow", "↗");
  arrow.setAttribute("aria-hidden", "true");
  top.append(arrow);
  const title = element("h3", "", record.title || record.expression);
  title.lang = record.title ? "es" : "ja";
  const reading = element("p", "card-reading", record.reading);
  reading.lang = "ja";
  card.append(top, title, reading);
  const others = (record.forms || []).slice(1);
  if (others.length) {
    const forms = element("p", "card-forms", t("Also "));
    const list = element("span", "", others.join(" · "));
    list.lang = "ja";
    forms.append(list);
    card.append(forms);
  }
  const footer = element("div", "card-footer");
  const count = record.sources.length;
  footer.append(element("span", "", `${count} ${t(count === 1 ? "source" : "sources")}`));
  footer.append(element("span", "", t("Read explanations →")));
  card.append(element("p", "card-meaning", Describe.text(Describe.choice(slugOf(record.path)), slugOf(record.path)) || record.summary), footer);
  studyMarks(card, record.path);
  quickMarks(card, record);
  return card;
}
// Two quick marks on a library card (shown on hover or focus): studied, review later.
function quickMarks(card, record) {
  const key = slugOf(record.path);
  const box = element("span", "card-quick");
  const make = (field, icon, label) => {
    const node = element("button", "card-quick-button", icon);
    node.type = "button";
    node.title = label;
    node.setAttribute("aria-label", `${label}: ${record.expression}`);
    node.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      const item = Study.edit(key, record.expression);
      item[field] = !item[field];
      if (field === "studied" && item.studied) item.studiedAt = Date.now();
      Study.save();
      card.querySelector(".card-study")?.remove();
      studyMarks(card, record.path);
      sync();
    });
    return node;
  };
  const studied = make("studied", "✓", t("Studied"));
  const later = make("later", "🔖", t("Review later"));
  const sync = () => {
    const item = Study.get(key) || {};
    studied.setAttribute("aria-pressed", String(!!item.studied));
    later.setAttribute("aria-pressed", String(!!item.later));
  };
  sync();
  box.append(studied, later);
  card.querySelector(".card-top").append(box);
}

// Best match first: a form or reading equal to the query, then one starting with it,
// then one containing it, then entries found only through their meaning.
// Ties keep the library order (most sources first), because the sort is stable.
function rank(record, query) {
  let best = 3;
  for (const form of record.folded) {
    if (form === query) return 0;
    if (form.startsWith(query)) best = Math.min(best, 1);
    else if (form.includes(query)) best = Math.min(best, 2);
  }
  return best;
}

if (search) {
  const form = search.closest("form");
  const source = document.querySelector("#source-filter");
  const buttons = [...document.querySelectorAll("[data-level]")];
  const grid = document.querySelector("#grammar-results");
  const count = document.querySelector("#result-count");
  const more = document.querySelector("#load-more");
  const empty = document.querySelector("#search-empty");
  const error = document.querySelector("#search-error");
  // Level, source and study filters are remembered: a library address without its own
  // filters opens with the last ones.
  const FILTERS_KEY = "bees-library-filters";
  let params = new URLSearchParams(location.search);
  if (!["level", "source", "study", "sort", "f"].some(name => params.has(name))) {
    try {
      const saved = new URLSearchParams(localStorage.getItem(FILTERS_KEY) || "");
      for (const [name, value] of saved) params.set(name, value);
    } catch { /* ignore */ }
  }
  let level = params.get("level") || "";
  let records = null;
  // One of "My filters" (grammar points), on top of the others: ?f=<id>.
  let savedIds = filterIds(params.get("f"));
  SourceNames.learn([...source.options].filter(option => option.value).map(option => [option.value, option.textContent.trim()]));
  // Your study: a filter next to the source filter, and your progress by JLPT level.
  const studyFilter = element("select");
  studyFilter.id = "study-filter";
  for (const [value, label] of [["", "All entries"], ["pending", "Not studied"], ["progress", "In progress"], ["studied", "Studied"],
                                ["later", "Review later"]]) {
    const option = element("option", "", value === "studied" && spanish ? "Estudiadas" : t(label));
    option.value = value;
    studyFilter.append(option);
  }
  const studyLabel = element("label", "source-filter study-filter", t("Study") + " ");
  studyLabel.append(studyFilter);
  // Level, source and study are no longer controls of their own: "My filters" does that.
  // Order: the library's (most sources first), your most recent activity, or alphabetical.
  const sortSelect = element("select");
  sortSelect.id = "sort-filter";
  for (const [value, label] of [["", "Default"], ["recent", "Recent activity"], ["alpha", "Alphabetical"]]) {
    const option = element("option", "", t(label));
    option.value = value;
    sortSelect.append(option);
  }
  if ([...sortSelect.options].some(option => option.value === params.get("sort"))) sortSelect.value = params.get("sort");
  const sortLabel = element("label", "source-filter study-filter", t("Order") + " ");
  sortLabel.append(sortSelect);
  source.closest("label").after(sortLabel);
  let savedMenu = null;
  document.addEventListener("DOMContentLoaded", () => {
    savedMenu = savedFilterMenu("grammars", {
      active: () => savedIds,
      apply: list => { savedIds = list.map(f => f.id); render(); },
      current: () => ({levels: level ? [level] : [], sources: source.value ? [source.value] : [], study: studyFilter.value ? [studyFilter.value] : [], text: search.value.trim()}),
    });
    savedMenu.classList.add("library-saved");
    sortLabel.after(savedMenu);
  });
  const progress = element("p", "study-progress");
  progress.hidden = true;
  count.closest(".results-heading").before(progress);
  const studyMatch = record => matchesStudy(studyFilter.value, slugOf(record.path));
  function renderProgress() {
    const studiedKeys = new Set(Object.entries(Study.data.grammars).filter(([, i]) => i.studied).map(([key]) => key));
    if (!records || !studiedKeys.size) { progress.hidden = true; return; }
    const parts = ["N5", "N4", "N3", "N2", "N1"].map(lv => {
      const all = records.filter(r => r.levels.includes(lv));
      const done = all.filter(r => studiedKeys.has(slugOf(r.path))).length;
      return all.length ? `${lv} ${done}/${all.length}` : "";
    }).filter(Boolean);
    const total = records.filter(r => studiedKeys.has(slugOf(r.path))).length;
    progress.textContent = `${t("Your progress")}: ${parts.join(" · ")} · ${t("Total")} ${total}/${records.length} ${t("studied")}`;
    progress.hidden = false;
  }
  let shown = 36;
  let matches = [];
  // Opening a card: "next grammar" on its page follows these results, in this order.
  let trailLabel = "";
  grid.addEventListener("click", event => {
    const card = event.target.closest("a.grammar-card");
    if (card) Trail.set(matches.map(record => slugOf(record.path)), trailLabel, slugOf(card.getAttribute("href")));
  });
  grid.addEventListener("auxclick", event => {
    const card = event.target.closest("a.grammar-card");
    if (card) Trail.set(matches.map(record => slugOf(record.path)), trailLabel, slugOf(card.getAttribute("href")));
  });
  search.value = params.get("q") || "";
  if (!buttons.some(button => button.dataset.level === level)) level = "";

  function render(reset = true) {
    if (!records) return;
    if (reset) shown = 36;
    const words = fold(search.value).split(" ").filter(Boolean);
    savedIds = filterIds(savedIds);
    const saved = savedIds.map(id => SavedFilters.get(id));
    matches = records.filter(record => (!level || record.levels.includes(level)) &&
      (!source.value || record.sources.includes(source.value)) && studyMatch(record) &&
      words.every(word => record.search.includes(word)) &&
      (!saved.length || passesFilters(saved, rule => grammarRuleMatches(rule, {key: slugOf(record.path), levels: record.levels, sources: record.sources, text: record.search}))));
    if (savedMenu) savedMenu.refresh();
    renderProgress();
    if (words.length && !sortSelect.value) {
      const query = fold(search.value);
      const ranks = new Map(matches.map(record => [record, rank(record, query)]));
      matches.sort((a, b) => ranks.get(a) - ranks.get(b));
    }
    if (sortSelect.value === "recent") {
      const when = record => { const item = Study.get(slugOf(record.path)); return item ? item.updated || 0 : 0; };
      matches.sort((a, b) => when(b) - when(a));
    } else if (sortSelect.value === "alpha") {
      const collator = new Intl.Collator("ja");
      matches.sort((a, b) => collator.compare(a.expression, b.expression));
    }
    const fragment = document.createDocumentFragment();
    for (const record of matches.slice(0, shown)) fragment.append(grammarCard(record));
    grid.replaceChildren(fragment);
    trailLabel = search.value.trim() ? (spanish ? `Búsqueda «${search.value.trim()}»` : `Search “${search.value.trim()}”`)
      : saved.length ? (spanish ? `Filtro «${saved.map(f => f.name).join(" + ")}»` : `Filter “${saved.map(f => f.name).join(" + ")}”`)
      : level || source.value || studyFilter.value ? (spanish ? "La biblioteca, filtrada" : "The library, filtered") : (spanish ? "La biblioteca" : "The library");
    count.textContent = `${matches.length.toLocaleString()} ${t(matches.length === 1 ? "grammar entry" : "grammar entries")}`;
    empty.hidden = matches.length > 0;
    more.hidden = shown >= matches.length;
    for (const button of buttons) {
      const active = button.dataset.level === level;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    const query = new URLSearchParams();
    if (search.value) query.set("q", search.value);
    if (level) query.set("level", level);
    if (source.value) query.set("source", source.value);
    if (studyFilter.value) query.set("study", studyFilter.value);
    if (sortSelect.value) query.set("sort", sortSelect.value);
    if (savedIds.length) query.set("f", savedIds.join(","));
    const kept = new URLSearchParams([...query].filter(([name]) => name !== "q"));
    try { localStorage.setItem(FILTERS_KEY, kept.toString()); } catch { /* ignore */ }
    history.replaceState(null, "", location.pathname + (query.size ? "?" + query : "") + location.hash);
  }

  async function load() {
    error.hidden = true;
    try {
      const response = await fetch(root + edition + "search.json");
      if (!response.ok) throw new Error("Search is unavailable");
      records = await response.json();
      for (const record of records) {
        record.search = fold(record.terms + " " + record.summary);
        const readings = record.reading ? record.reading.split(" · ") : [];
        record.folded = [...(record.forms || [record.expression]), ...readings].map(fold);
      }
      render();
    } catch {
      error.hidden = false;
    }
  }

  form.addEventListener("submit", event => { event.preventDefault(); render(); });
  search.addEventListener("input", () => render());
  source.addEventListener("change", () => render());
  studyFilter.addEventListener("change", () => render());
  sortSelect.addEventListener("change", () => render());
  document.addEventListener("bees:data-changed", () => render(false));
  addEventListener("storage", event => { if (event.key === STUDY_KEY) { Study.load(); render(false); } });
  for (const button of buttons) button.addEventListener("click", () => { level = button.dataset.level; render(); });
  more.addEventListener("click", () => { shown += 36; render(false); });
  document.querySelector("#clear-filters").addEventListener("click", () => {
    search.value = ""; source.value = ""; studyFilter.value = ""; sortSelect.value = ""; level = ""; render(); search.focus();
  });
  document.querySelector("#retry-search").addEventListener("click", load);
  document.addEventListener("keydown", event => {
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName) &&
        !document.activeElement.isContentEditable) { event.preventDefault(); search.focus(); }
    // J / K: the next or previous card (Enter opens it).
    if (["j", "k"].includes(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey && !typing()) {
      const cards = [...grid.children];
      if (!cards.length) return;
      event.preventDefault();
      const at = cards.indexOf(document.activeElement);
      const next = cards[at < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, at + (event.key === "j" ? 1 : -1)))];
      next.focus();
      next.scrollIntoView({block: "nearest", behavior: "smooth"});
    }
  });
  load();
}

// Furigana on or off, remembered on every page (the entry toolbar and the notes panel).
const furigana = document.querySelector("#furigana-toggle");
const furiganaButtons = new Set();
function setFurigana(hidden) {
  document.body.classList.toggle("hide-furigana", hidden);
  try { hidden ? localStorage.setItem("bees-hide-furigana", "1") : localStorage.removeItem("bees-hide-furigana"); } catch { /* ignore */ }
  for (const node of furiganaButtons) {
    node.setAttribute("aria-pressed", String(hidden));
    const label = t(hidden ? "Show furigana" : "Hide furigana");
    if (node.dataset.icon) { node.title = label; node.setAttribute("aria-label", label); } else node.textContent = label;
  }
}
const toggleFurigana = () => setFurigana(!document.body.classList.contains("hide-furigana"));
if (furigana) { furiganaButtons.add(furigana); furigana.addEventListener("click", toggleFurigana); }
try { if (localStorage.getItem("bees-hide-furigana")) setFurigana(true); } catch { /* ignore */ }

// Source picker: choose which sources an entry shows. One click toggles a source, its ◎ button
// (or a double click) shows only that one, and the group buttons show all, only the Japanese
// sources or only the English/translated ones. Hidden sources are remembered on every entry.
const picker = document.querySelector(".source-picker");
if (picker) {
  const KEY = HIDDEN_KEY;
  const chips = [...picker.querySelectorAll(".source-chip")];
  const onPage = chips.map(chip => chip.dataset.source);
  const sections = new Map([...document.querySelectorAll(".source-section[data-source]")]
    .map(section => [section.dataset.source, section]));
  const status = picker.querySelector(".picker-status");
  const count = picker.querySelector(".picker-count");
  // What you show or hide here is for this grammar point only; Sources keeps the default.
  const entryWrap = document.querySelector(".entry-wrap[data-study-key]");
  const entryKey = entryWrap ? entryWrap.dataset.studyKey : "";
  const entryName = entryWrap ? entryWrap.dataset.studyExpression || "" : "";
  const say = (en, es) => (spanish ? es : en);
  let hidden = new Set(onPage.filter(name => entryKey ? SourceView.hidden(entryKey, name) : HiddenSources.all().has(name)));
  const save = () => {
    if (!entryKey) { Store.set(KEY, [...hidden], true); return; }
    const base = HiddenSources.all();
    const page = SourceView.page(entryKey) || {};
    SourceView.set(entryKey, {...page, expression: entryName, hide: onPage.filter(name => hidden.has(name) && !base.has(name)),
                              show: onPage.filter(name => !hidden.has(name) && base.has(name))});
    drawOwn();
  };
  const label = picker.querySelector(".picker-label");
  if (label) label.title = say("By default, what you set in Sources; what you change here is for this grammar point only",
                               "Por defecto, lo que fijaste en Fuentes; lo que cambies aquí vale solo para esta gramática");
  const bar = picker.querySelector(".picker-bar") || picker;
  const own = element("span", "picker-own");
  const setup = element("button", "picker-setup", "⇅ " + say("Order and visibility", "Orden y visibilidad"));
  setup.type = "button";
  setup.title = say("Show, hide and order the sources of this grammar point", "Mostrar, ocultar y ordenar las fuentes de esta gramática");
  bar.append(setup, own);
  function drawOwn() {
    const page = entryKey ? SourceView.page(entryKey) : null;
    own.replaceChildren();
    own.hidden = !page;
    if (!page) return;
    own.append(element("span", "picker-own-text", say("Own setup for this grammar point", "Ajuste propio de esta gramática")));
    const back = element("button", "picker-own-reset", "↺ " + say("Use the one in Sources", "Usar el de Fuentes"));
    back.type = "button";
    back.title = say("Forget this grammar point's own choice: it shows and orders its sources as set in Sources", "Olvidar el ajuste de esta gramática: mostrará y ordenará sus fuentes como en Fuentes");
    back.addEventListener("click", () => {
      const before = SourceView.page(entryKey);
      SourceView.set(entryKey, null);
      refreshView();
      toast(say("This grammar point follows Sources again.", "Esta gramática vuelve a seguir lo de Fuentes."),
            [[say("Undo", "Deshacer"), () => { SourceView.set(entryKey, before); refreshView(); }]], 6000);
    });
    own.append(back);
  }
  function refreshView() {
    hidden = new Set(onPage.filter(name => SourceView.hidden(entryKey, name)));
    orderSources();
    drawOwn();
    apply();
  }
  setup.addEventListener("click", () => {
    const current = [...document.querySelectorAll(".entry-content > .source-section[data-source]")].map(section => section.dataset.source).filter(name => onPage.includes(name));
    const labelOf = name => { const chip = chips[onPage.indexOf(name)]; return (chip && chip.textContent.trim()) || name; };
    const defaultOrder = () => SourceView.by(siteSourceOrder || current, SourceView.order());
    sourceSetupDialog({
      title: say(`Sources of ${entryName}`, `Fuentes de ${entryName}`),
      intro: say("What you change here is for this grammar point only; the others follow what you set in Sources.",
                 "Lo que cambies aquí vale solo para esta gramática; las demás siguen lo que fijaste en Fuentes."),
      items: current.map(name => ({name, label: labelOf(name)})), hidden, siteOrder: siteSourceOrder,
      onSave: ({order, hidden: off, moved}) => {
        hidden = off;
        save();
        if (moved) {
          const page = SourceView.page(entryKey) || {hide: [], show: []};
          const same = moved === "site" ? false : order.join("\n") === defaultOrder().filter(name => order.includes(name)).join("\n");
          SourceView.set(entryKey, {...page, expression: entryName, order: same ? null : order});
        }
        refreshView();
      },
      extra: [["✓ " + say("Use it on every grammar point", "Usarlo en todas las gramáticas"), ({order, hidden: off}) => {
        for (const name of onPage) HiddenSources.set(name, off.has(name));
        SourceView.setOrder([...order, ...SourceView.order().filter(name => !order.includes(name))]);
        SourceView.set(entryKey, null);
        refreshView();
        toast("✓ " + say("Saved as the default, in Sources. Grammar points with their own setup keep it.", "Guardado como ajuste por defecto, en Fuentes. Las gramáticas con ajuste propio lo conservan."), [], 5000);
      }, say("Make this the default for every grammar point (in Sources)", "Convertirlo en el ajuste por defecto de todas las gramáticas (en Fuentes)")]],
    });
  });
  drawOwn();
  let note = "";
  let unfolded = false;
  const foldButton = element("button", "chip-fold");
  foldButton.type = "button";
  foldButton.title = spanish ? "Las fuentes ocultas en esta gramática: despliégalas para volver a mostrar alguna"
                       : "The sources hidden on this grammar point: unfold them to show one again";
  foldButton.addEventListener("click", () => { unfolded = !unfolded; apply(); });
  (picker.querySelector(".picker-chips") || picker).append(foldButton);
  function apply() {
    const visible = onPage.filter(source => !hidden.has(source));
    const fallback = visible.length === 0;
    for (const chip of chips) {
      const on = fallback || !hidden.has(chip.dataset.source);
      const section = sections.get(chip.dataset.source);
      if (section) section.hidden = !on;
      chip.classList.toggle("off", !on);
      chip.querySelector(".chip-toggle").setAttribute("aria-pressed", String(on));
    }
    for (const button of picker.querySelectorAll("[data-pick]")) {
      const group = button.dataset.pick;
      const wanted = onPage.filter(source => group === "all" || chips[onPage.indexOf(source)].dataset.lang === group);
      const active = !fallback && onPage.every(source => wanted.includes(source) !== hidden.has(source));
      button.setAttribute("aria-pressed", String(active));
    }
    const shown = fallback ? onPage.length : visible.length;
    count.textContent = shown === onPage.length ? String(onPage.length) : shown + "/" + onPage.length;
    picker.classList.toggle("filtered", shown < onPage.length);
    status.textContent = note || (fallback ? picker.dataset.fallback : count.textContent);
    if (note || fallback) {
      picker.dataset.note = note || picker.dataset.fallback;
      clearTimeout(apply.timer);
      apply.timer = setTimeout(() => delete picker.dataset.note, 3500);
    }
    note = "";
    // The sources you hid are folded away behind one button (they stay hidden on every page).
    const folded = fallback ? 0 : chips.filter(chip => hidden.has(chip.dataset.source)).length;
    for (const chip of chips) chip.hidden = !unfolded && !fallback && hidden.has(chip.dataset.source);
    foldButton.hidden = !folded;
    foldButton.textContent = unfolded ? (spanish ? "Plegar las ocultas" : "Fold the hidden ones")
                                : (spanish ? `＋ ${folded} oculta${folded === 1 ? "" : "s"}` : `＋ ${folded} hidden`);
    foldButton.setAttribute("aria-expanded", String(unfolded));
    document.dispatchEvent(new Event("bees:sources-changed"));
  }
  function only(sources) {
    for (const source of onPage) sources.includes(source) ? hidden.delete(source) : hidden.add(source);
    save(); apply();
  }
  // "Show all" in the level row shows every source again too.
  document.addEventListener("bees:show-all", () => only(onPage));
  document.addEventListener("bees:only-source", event => only([event.detail]));
  for (const chip of chips) {
    const source = chip.dataset.source;
    chip.querySelector(".chip-toggle").addEventListener("click", () => {
      const visible = onPage.filter(s => !hidden.has(s));
      if (!hidden.has(source) && visible.length === 1 && visible[0] === source) note = picker.dataset.last;
      else if (visible.length === 0) only([source]);  // after the fallback, a click starts from this one
      else hidden.has(source) ? hidden.delete(source) : hidden.add(source);
      save(); apply();
    });
    chip.querySelector(".chip-toggle").addEventListener("dblclick", () => only([source]));
  }
  for (const button of picker.querySelectorAll("[data-pick]")) {
    button.addEventListener("click", () => {
      const group = button.dataset.pick;
      only(onPage.filter(source => group === "all" || chips[onPage.indexOf(source)].dataset.lang === group));
    });
  }
  apply();
}

// Level filter inside an entry: "All", or one or several JLPT levels. Explanations of other
// levels (and those with no level) are hidden, and so is a source left with nothing to show.
// It is not remembered: every entry starts with all its explanations.
const levelPicker = document.querySelector(".level-picker");
if (levelPicker) {
  const buttons = [...levelPicker.querySelectorAll("[data-entry-level]")];
  const sectionsWithSenses = [...document.querySelectorAll(".source-section")]
    .map(section => [section, [...section.querySelectorAll(":scope > .sense:not(.user-removed)")]]);
  const total = sectionsWithSenses.reduce((sum, [, senses]) => sum + senses.length, 0);
  const levelNote = levelPicker.querySelector(".level-note");
  // The chosen levels are remembered on every entry; levels an entry lacks are left out there.
  const LEVELS_KEY = "bees-entry-levels";
  const offered = buttons.map(button => button.dataset.entryLevel).filter(Boolean);
  const chosen = new Set();
  try { for (const level of JSON.parse(localStorage.getItem(LEVELS_KEY) || "[]")) if (offered.includes(level)) chosen.add(level); } catch { /* ignore */ }
  const saveLevels = () => { try { localStorage.setItem(LEVELS_KEY, JSON.stringify([...chosen])); } catch { /* ignore */ } };
  function applyLevels() {
    let shown = 0;
    for (const [section, senses] of sectionsWithSenses) {
      let any = false;
      for (const sense of senses) {
        const on = !chosen.size || chosen.has(sense.dataset.level);
        sense.classList.toggle("level-off", !on);
        if (on) { any = true; shown++; }
      }
      section.classList.toggle("level-off", !any);
      const chip = document.querySelector(`.source-chip[data-source="${CSS.escape(section.dataset.source || "")}"]`);
      if (chip) {
        chip.classList.toggle("level-empty", !any);
        chip.title = any ? "" : t("This source has no explanation at the chosen level");
      }
    }
    for (const button of buttons) {
      const level = button.dataset.entryLevel;
      // "Show all" is on only when nothing is filtered: no level chosen and no source hidden.
      button.setAttribute("aria-pressed", String(level ? chosen.has(level) : chosen.size === 0 && !document.querySelector(".source-section[hidden]")));
    }
    levelNote.hidden = chosen.size === 0;
    levelNote.textContent = `${shown}/${total} ${t("explanations")}`;
  }
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const level = button.dataset.entryLevel;
      if (!level) { chosen.clear(); document.dispatchEvent(new Event("bees:show-all")); }
      else chosen.has(level) ? chosen.delete(level) : chosen.add(level);
      saveLevels(); applyLevels();
    });
    // Double-click a level: only that one.
    button.addEventListener("dblclick", () => {
      const level = button.dataset.entryLevel;
      if (!level) return;
      chosen.clear(); chosen.add(level);
      saveLevels(); applyLevels();
    });
  }
  document.addEventListener("bees:sources-changed", applyLevels);
  document.addEventListener("bees:clear-levels", () => { chosen.clear(); saveLevels(); applyLevels(); });
  applyLevels();
}

// "L" switches between the Spanish and original editions of the same page. When the site
// offers the English edition (ENGLISH_LISTED in website.py) it switches between Spanish and
// English instead; the sources page lives at the original edition's address in English.
const englishListed = document.body.dataset.englishListed === "true";
function otherEdition() {
  const root = new URL(document.body.dataset.root || "./", location.href);
  if (!location.href.startsWith(root.href)) return null;
  const rest = location.pathname.slice(root.pathname.length);
  let target;
  if (rest.startsWith("es/")) target = (englishListed ? "en/" : "") + rest.slice(3);
  else if (rest.startsWith("en/")) target = "es/" + rest.slice(3);
  else target = "es/" + rest;
  if (target === "en/sources/") target = "sources/";
  return new URL(target + location.search + location.hash, root).href;
}
// Switching editions keeps the reader's place. Translations differ in length, so
// the place is the explanation at the top of the screen (same data-source-row in
// every edition) and how far into it the reader is; pages without explanations
// keep the same proportion of the page.
const PLACE_KEY = "edition-place";
// A grammar point with an entry of its own has two views, one at a time: that entry and its sources.
const EntryView = {
  page: document.querySelector(".entry-wrap[data-view]"),
  show(view, {keep = false} = {}) {
    if (!this.page || this.page.dataset.view === view) return;
    this.page.dataset.view = view;
    for (const button of this.page.querySelectorAll(".entry-tabs button")) button.setAttribute("aria-pressed", String(button.dataset.view === view));
    if (!keep) history.replaceState(history.state, "", location.pathname + location.search + (view === "sources" ? "#fuentes" : ""));
    dispatchEvent(new Event("resize"));   // the study panel measures the explanations again
  },
  fromAddress() {
    if (/^#(fuentes$|row=|source-)/.test(location.hash)) {
      this.show("sources", {keep: true});
      if (location.hash.startsWith("#source-")) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({block: "start"});
    }
  },
};
if (EntryView.page) {
  const tabs = EntryView.page.querySelector(".entry-tabs");
  tabs.addEventListener("click", event => {
    const button = event.target.closest("button[data-view]");
    if (!button) return;
    EntryView.show(button.dataset.view);
    if (tabs.getBoundingClientRect().top < 0) tabs.scrollIntoView({block: "start", behavior: "instant"});
  });
  EntryView.fromAddress();
  addEventListener("hashchange", () => EntryView.fromAddress());
  document.addEventListener("bees:show-sources", () => EntryView.show("sources"));
}
function rememberPlace(target) {
  const place = {path: new URL(target, location.href).pathname, ratio: scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)};
  for (const sense of document.querySelectorAll(".sense[data-source-row]")) {
    const box = sense.getBoundingClientRect();
    if (box.bottom <= 0 || !box.height) continue;
    place.row = sense.dataset.sourceRow;
    place.into = Math.max(0, -box.top) / box.height;  // how far the screen top is into it
    place.gap = Math.max(0, box.top);                  // or how far below the screen top it starts
    break;
  }
  try { sessionStorage.setItem(PLACE_KEY, JSON.stringify(place)); } catch (error) { /* private mode */ }
}
function restorePlace() {
  let place;
  try { place = JSON.parse(sessionStorage.getItem(PLACE_KEY) || "null"); sessionStorage.removeItem(PLACE_KEY); } catch (error) { return; }
  if (!place || place.path !== location.pathname || (location.hash && location.hash !== "#fuentes")) return;
  if (place.row) EntryView.show("sources");
  // Once the page (images, fonts) is laid out, and again on the next frame in case it moved.
  const go = () => { scrollToPlace(place); requestAnimationFrame(() => scrollToPlace(place)); };
  if (document.readyState === "complete") go(); else addEventListener("load", go, {once: true});
}
function scrollToPlace(place) {
  const sense = place.row && [...document.querySelectorAll(".sense[data-source-row]")].find(s => s.dataset.sourceRow === place.row);
  if (sense) {
    const box = sense.getBoundingClientRect();
    scrollTo({top: scrollY + box.top + place.into * box.height - place.gap, behavior: "instant"});
  } else {
    scrollTo({top: place.ratio * (document.documentElement.scrollHeight - innerHeight), behavior: "instant"});
  }
}
restorePlace();

// The header marks the section you are in (a grammar point belongs to the library).
(function currentSection() {
  const here = location.pathname;
  for (const link of document.querySelectorAll(".site-header nav>a:not(.download-nav)")) {
    const url = new URL(link.href, location.href);
    const hit = url.hash === "#library" ? here === url.pathname || /\/grammar\//.test(here) : here.startsWith(url.pathname);
    if (hit) link.setAttribute("aria-current", "page");
  }
})();

// "Our sources": what you did with each source (studied on how many grammar points, questions).
(function sourcesProgress() {
  const items = document.querySelectorAll(".sources-list li[data-source]");
  if (!items.length) return;
  const grammars = Object.values(Study.data.grammars);
  const questions = Questions.all();
  for (const item of items) {
    const name = item.dataset.source;
    const studied = grammars.filter(g => g.sources && g.sources[name] && g.sources[name].studied).length;
    const asked = questions.filter(q => q.source === name).length;
    const parts = [];
    if (studied) parts.push(spanish ? `✓ estudiada en ${studied} gramática${studied === 1 ? "" : "s"}` : `✓ studied on ${studied} grammar point${studied === 1 ? "" : "s"}`);
    if (asked) parts.push(spanish ? `${asked} pregunta${asked === 1 ? "" : "s"}` : `${asked} question${asked === 1 ? "" : "s"}`);
    if (!parts.length) continue;
    (item.querySelector("a") || item).append(element("p", "sources-mine", parts.join(" · ")));
  }
})();

// "Our sources": show, hide or take away each source, and your own sources (create, rename,
// see where you used them, add an explanation to a grammar point, delete them everywhere).
(function sourcesManage() {
  const list = document.querySelector(".sources-page .sources-list");
  if (!list) return;
  const say = (en, es) => (spanish ? es : en);
  const make = (className, text, title, action) => {
    const node = element("button", className, text);
    node.type = "button";
    if (title) node.title = title;
    node.addEventListener("click", action);
    return node;
  };
  const intro = element("p", "sources-manage-help", say(
    "⊘ Hide folds a source away on every grammar point (it can still be opened there); ✕ Take away removes it from all of them until you bring it back here.",
    "⊘ Ocultar pliega una fuente en todas las gramáticas (allí se puede abrir igual); ✕ Quitar la saca de todas hasta que la recuperes aquí."));
  list.before(intro);
  // The default for every grammar point: which sources show and in what order. A grammar point
  // can have its own ("Order and visibility" there); those are listed here, to undo them.
  const defaults = element("div", "sources-defaults");
  intro.after(defaults);
  const builtinNames = () => [...list.querySelectorAll("li[data-source]")].map(item => item.dataset.source);
  const labelOf = name => {
    const item = list.querySelector(`li[data-source="${CSS.escape(name)}"]`);
    return item ? (item.querySelector("h2") || item).textContent.trim() : (Edits.mine()[name] || {}).label || name;
  };
  SourceNames.learn(builtinNames().map(name => [name, labelOf(name)]));
  function drawDefaults() {
    defaults.replaceChildren();
    const order = SourceView.order();
    const setup = make("quiz-secondary", "⇅ " + say("Order and visibility", "Orden y visibilidad"),
                       say("Which sources every grammar point shows, and in what order", "Qué fuentes muestra cada gramática y en qué orden"), () => {
      const dropped = Dropped.all();
      const names = [...builtinNames(), ...Object.keys(Edits.mine())].filter(name => !dropped.has(name));
      const shown = order.length ? SourceView.by(names, order) : names;
      sourceSetupDialog({
        title: say("Sources on every grammar point", "Fuentes en todas las gramáticas"),
        intro: say("The default for every grammar point. Each grammar point shows the sources it has, in this order; one with its own setup keeps it. Untouched, the order is the site's (the most complete sources first, depending on the grammar point).",
                   "El ajuste por defecto de todas las gramáticas. Cada gramática muestra las fuentes que tiene, en este orden; una con ajuste propio lo conserva. Si no lo cambias, el orden es el del sitio (que depende de cada gramática)."),
        items: shown.map(name => ({name, label: labelOf(name)})), hidden: HiddenSources.all(),
        onSave: ({order: next, hidden: off, moved}) => {
          for (const name of names) HiddenSources.set(name, off.has(name));
          if (moved === "site") SourceView.setOrder(null); else if (moved) SourceView.setOrder(next);
          drawBuiltin(); drawMine(); drawDefaults();
          toast("✓ " + say("Saved for every grammar point.", "Guardado para todas las gramáticas."), [], 3500);
        },
      });
    });
    defaults.append(setup);
    defaults.append(element("span", "sources-defaults-text", order.length ? say("Your order", "Tu orden") + ": " + order.filter(name => builtinNames().includes(name) || Edits.mine()[name]).slice(0, 4).map(labelOf).join(" · ") + (order.length > 4 ? " …" : "")
                                                                         : say("Order: the site's", "Orden: el del sitio")));
    // The cards in your order too.
    if (order.length) for (const name of SourceView.by(builtinNames(), order)) { const item = list.querySelector(`li[data-source="${CSS.escape(name)}"]`); if (item) list.append(item); }
  }
  function drawBuiltin() {
    const hidden = HiddenSources.all(), dropped = Dropped.all();
    for (const item of list.querySelectorAll("li[data-source]")) {
      const name = item.dataset.source;
      item.querySelector(".source-manage")?.remove();
      const box = element("div", "source-manage");
      const isDropped = dropped.has(name), isHidden = hidden.has(name);
      item.classList.toggle("is-hidden", isHidden && !isDropped);
      item.classList.toggle("is-dropped", isDropped);
      if (isDropped) {
        box.append(element("span", "source-state", say("Taken away", "Quitada")),
                   make("source-manage-button", "↺ " + say("Bring back", "Recuperar"), say("Show it on every grammar point again", "Volver a mostrarla en todas las gramáticas"), () => { Dropped.set(name, false); drawBuiltin(); }));
      } else {
        box.append(element("span", "source-state", isHidden ? say("Hidden", "Oculta") : ""),
                   make("source-manage-button", isHidden ? "👁 " + say("Show", "Mostrar") : "⊘ " + say("Hide", "Ocultar"),
                        isHidden ? say("Show it on every grammar point", "Mostrarla en todas las gramáticas") : say("Fold it away on every grammar point", "Plegarla en todas las gramáticas"),
                        () => { HiddenSources.set(name, !isHidden); drawBuiltin(); }),
                   make("source-manage-button danger", "✕ " + say("Take away", "Quitar"), say("Do not show it on any grammar point (it can be brought back here)", "No mostrarla en ninguna gramática (se puede recuperar aquí)"), () => {
                     Dropped.set(name, true);
                     drawBuiltin();
                     toast(say("Source taken away.", "Fuente quitada."), [[say("Undo", "Deshacer"), () => { Dropped.set(name, false); drawBuiltin(); }]], 6000);
                   }));
      }
      item.append(box);
    }
  }
  drawBuiltin();

  // Your sources
  const mineBox = element("section", "sources-yours");
  mineBox.id = "mine";
  list.after(mineBox);
  const grammarHref = key => `${root}${edition}grammar/${key}/`;
  function sourceForm(source, onSave) {
    const form = element("form", "bank-form");
    form.noValidate = true;
    const name = element("input", "qe-input");
    name.value = source ? source.label : "";
    name.placeholder = say("e.g. My textbook, Class notes, Teacher", "p. ej. Mi libro, Apuntes de clase, Profesora");
    const url = element("input", "qe-input");
    url.value = source ? source.url || "" : "";
    url.placeholder = "https://… " + say("(optional)", "(opcional)");
    const error = element("p", "qe-errors");
    const foot = element("div", "qe-foot");
    const ok = element("button", "qe-primary", source ? say("Save", "Guardar") : say("Create source", "Crear fuente"));
    ok.type = "submit";
    foot.append(element("span", "qe-spacer"), ok);
    const row = (text, control) => { const label = element("label", "qe-field"); label.append(element("span", "qe-label", text), control); return label; };
    form.append(row(say("Name", "Nombre"), name), row(say("Link", "Enlace"), url), error, foot);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (!name.value.trim()) { error.textContent = say("Give the source a name.", "Ponle un nombre a la fuente."); return name.focus(); }
      if (url.value.trim() && !/^https?:\/\/\S+$/i.test(url.value.trim())) { error.textContent = say("The link must be a web address (https://…).", "El enlace debe ser una dirección web (https://…)."); return url.focus(); }
      onSave({label: name.value.trim().slice(0, 80), url: url.value.trim()});
    });
    setTimeout(() => name.focus(), 0);
    return form;
  }
  // Choose a grammar point, then its page opens in edit mode with a new explanation in this source.
  async function addTo(name) {
    const box = element("div", "sb-picker");
    const input = element("input", "qe-input");
    input.type = "search";
    input.placeholder = say("Search the library: e.g. ながら", "Buscar en la biblioteca: p. ej. ながら");
    const results = element("div", "sb-results");
    box.append(element("p", "", say(`Which grammar point gets an explanation of “${Edits.ownSource(name).label}”?`, `¿Qué gramática recibe una explicación de «${Edits.ownSource(name).label}»?`)), input, results);
    modal(say("Add an explanation", "Añadir una explicación"), box, {wide: true});
    setTimeout(() => input.focus(), 0);
    let records = [];
    try { records = (await loadRecords()).list; } catch { results.append(element("p", "qe-errors", say("Could not load the library.", "No se pudo cargar la biblioteca."))); return; }
    const draw = () => {
      const needle = fold(input.value.trim());
      results.replaceChildren();
      if (!needle) { results.append(element("p", "qe-help", say("Type a form to find the grammar point.", "Escribe una forma para encontrar la gramática."))); return; }
      const score = r => { const forms = [r.expression, ...(r.forms || [])].map(fold); return forms[0] === needle ? 0 : forms.includes(needle) ? 1 : forms.some(f => f.startsWith(needle)) ? 2 : 3; };
      const found = records.filter(r => fold([r.expression, ...(r.forms || []), r.title || ""].join(" ")).includes(needle)).sort((a, b) => score(a) - score(b)).slice(0, 30);
      if (!found.length) results.append(element("p", "qe-help", say("Nothing found.", "No se encontró nada.")));
      for (const record of found) {
        const go = make("sb-result", "", "", () => {
          try { sessionStorage.setItem("bees-edit-resume", JSON.stringify({key: record.key, addTo: name})); } catch { /* ignore */ }
          location.href = grammarHref(record.key);
        });
        const form = element("strong", "", record.expression);
        form.lang = "ja";
        go.append(form, element("span", "", " " + (record.title || record.summary || "").slice(0, 80)));
        results.append(go);
      }
    };
    input.addEventListener("input", draw);
    draw();
  }
  // Your sources' explanations only, on every page (what "Export" takes and "Delete" removes).
  function ownEdits(names) {
    const edits = {};
    for (const [key, page] of Object.entries(Edits.data.pages)) {
      const ids = Object.entries(page.added || {}).filter(([, item]) => names.includes(item.source)).map(([id]) => id);
      const sources = Object.fromEntries(Object.entries(page.sources || {}).filter(([name]) => names.includes(name)));
      if (!ids.length && !Object.keys(sources).length) continue;
      edits[key] = {expression: page.expression, rows: Object.fromEntries(ids.filter(id => page.rows && page.rows[id]).map(id => [id, page.rows[id]])),
                    added: Object.fromEntries(ids.map(id => [id, page.added[id]])), removed: {},
                    order: Object.fromEntries(Object.entries(page.order || {}).filter(([name]) => names.includes(name))), sources};
    }
    return edits;
  }
  function dropOwn(name) {
    for (const page of Object.values(Edits.data.pages)) {
      for (const [id, item] of Object.entries(page.added || {})) if (item.source === name) { delete page.added[id]; delete (page.rows || {})[id]; }
      delete (page.sources || {})[name];
      delete (page.order || {})[name];
    }
    delete Edits.mine()[name];
  }
  function removeEverywhere(name) {
    const snapshot = JSON.stringify(Edits.data);
    const label = Edits.ownSource(name).label;
    for (const page of Object.values(Edits.data.pages)) {
      for (const [id, item] of Object.entries(page.added || {})) if (item.source === name) { delete page.added[id]; delete (page.rows || {})[id]; }
      delete (page.sources || {})[name];
      delete (page.order || {})[name];
    }
    delete Edits.mine()[name];
    Edits.save();
    drawMine();
    toast(say(`“${label}” deleted.`, `«${label}» eliminada.`), [[say("Undo", "Deshacer"), () => { Edits.data = JSON.parse(snapshot); Edits.save(); drawMine(); }]], 8000);
  }
  function drawMine() {
    const mine = Object.entries(Edits.mine()).sort((a, b) => a[1].label.localeCompare(b[1].label));
    const hidden = HiddenSources.all();
    mineBox.replaceChildren();
    const top = element("div", "sources-yours-head");
    const actions = element("div", "sources-yours-actions");
    if (typeof Transfer !== "undefined") actions.append(Transfer.bar({
      exports: () => [[say("Your sources, with their explanations", "Tus fuentes, con sus explicaciones") + ` (${Object.keys(Edits.mine()).length})`,
                       () => ({mine: true, edits: ownEdits(Object.keys(Edits.mine()))}), say("my-sources", "mis-fuentes")],
                      [say("Which sources you hid or took away", "Qué fuentes ocultaste o quitaste"), () => ({settings: true}), say("settings", "ajustes")]],
      deletes: () => [[say("All your sources and their explanations", "Todas tus fuentes y sus explicaciones"), Object.keys(Edits.mine()).length,
                       () => { for (const name of Object.keys(Edits.mine())) dropOwn(name); Edits.save(); }, say("Your sources were deleted.", "Tus fuentes se eliminaron.")],
                      [say("Hidden and taken away (show them all again)", "Ocultas y quitadas (volver a mostrarlas todas)"), HiddenSources.all().size + Dropped.all().size,
                       () => { Store.set(HIDDEN_KEY, [], true); Store.set(DROPPED_KEY, [], true); }, say("Every source is shown again.", "Todas las fuentes vuelven a mostrarse.")]],
      done: () => { drawBuiltin(); drawMine(); },
    }));
    top.append(element("h2", "", say("Your sources", "Tus fuentes")), actions);
    actions.append(
               make("quiz-primary", "＋ " + say("New source", "Nueva fuente"), say("A textbook, your class notes, a teacher…", "Un libro, tus apuntes de clase, una profesora…"), () => {
                 let close = null;
                 close = modal(say("A source of your own", "Una fuente propia"), sourceForm(null, values => {
                   close();
                   const name = "own-" + newId();
                   Edits.mine()[name] = {...values, created: Date.now(), updated: Date.now()};
                   Edits.save();
                   drawMine();
                   toast("✓ " + say("Source created. Add its first explanation to a grammar point.", "Fuente creada. Añade su primera explicación a una gramática."),
                         [[say("Add now", "Añadir ahora"), () => addTo(name), "toast-button primary-action"]], 8000);
                 }));
               }));
    mineBox.append(top, element("p", "sources-manage-help", say(
      "Your own sources work like the site's: their explanations appear on the grammar points where you add them, with their own chip in the source picker. Everything stays in this browser (and in your full copy).",
      "Tus fuentes funcionan como las del sitio: sus explicaciones aparecen en las gramáticas donde las añadas, con su propio botón en el selector de fuentes. Todo se queda en este navegador (y en tu copia completa).")));
    if (!mine.length) { mineBox.append(element("p", "qe-help", say("You have none yet.", "Aún no tienes ninguna."))); return; }
    const grid = element("ul", "sources-list sources-own");
    for (const [name, source] of mine) {
      const uses = Edits.uses(name);
      const here = uses.filter(use => use.here);
      const item = element("li", "own-source" + (hidden.has(name) ? " is-hidden" : ""));
      item.dataset.source = name;
      const title = element("h2", "", source.label);
      item.append(title);
      if (/^https?:\/\//i.test(source.url || "")) {
        const link = element("a", "own-source-link", source.url.replace(/^https?:\/\//, "").slice(0, 60) + " ↗");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noreferrer";
        item.append(link);
      }
      const count = here.reduce((sum, use) => sum + use.ids.length, 0);
      item.append(element("p", "", here.length ? say(`${count} explanation${count === 1 ? "" : "s"} on ${here.length} grammar point${here.length === 1 ? "" : "s"}`, `${count} explicaci${count === 1 ? "ón" : "ones"} en ${here.length} gramática${here.length === 1 ? "" : "s"}`)
                                                 : say("No explanations in this edition yet.", "Aún sin explicaciones en esta edición.")));
      if (here.length) {
        const where = element("div", "own-source-uses");
        here.forEach((use, n) => {
          const link = element("a", "own-use", `${use.expression}${use.ids.length > 1 ? ` (${use.ids.length})` : ""}`);
          link.lang = "ja";
          link.href = `${grammarHref(use.key)}#source-${name}`;
          link.hidden = n >= 12;
          where.append(link);
        });
        if (here.length > 12) {
          const all = make("own-use own-use-more", say(`All ${here.length} ▾`, `Ver las ${here.length} ▾`), "", () => {
            for (const link of where.querySelectorAll("a[hidden]")) link.hidden = false;
            all.remove();
          });
          where.append(all);
        }
        item.append(where);
      }
      const tools = element("div", "source-manage");
      tools.append(make("source-manage-button", "＋ " + say("Explanation", "Explicación"), say("Add an explanation of this source to a grammar point", "Añadir una explicación de esta fuente a una gramática"), () => addTo(name)),
        make("source-manage-button", "✎ " + say("Rename", "Renombrar"), say("Its name and link, on every grammar point", "Su nombre y enlace, en todas las gramáticas"), () => {
          let close = null;
          close = modal(say("Your source", "Tu fuente"), sourceForm(source, values => {
            close();
            Object.assign(Edits.mine()[name], values, {updated: Date.now()});
            for (const page of Object.values(Edits.data.pages)) if ((page.sources || {})[name]) Object.assign(page.sources[name], values, {updated: Date.now()});
            Edits.save();
            drawMine();
          }));
        }),
        make("source-manage-button", hidden.has(name) ? "👁 " + say("Show", "Mostrar") : "⊘ " + say("Hide", "Ocultar"), say("Fold it away on every grammar point, or show it again", "Plegarla en todas las gramáticas, o volver a mostrarla"), () => { HiddenSources.set(name, !hidden.has(name)); drawMine(); }),
        make("source-manage-button danger", "🗑 " + say("Delete", "Eliminar"), say("Delete this source and all its explanations, on every grammar point", "Eliminar esta fuente y todas sus explicaciones, en todas las gramáticas"), () => removeEverywhere(name)));
      item.append(tools);
      grid.append(item);
    }
    mineBox.append(grid);
  }
  document.addEventListener("DOMContentLoaded", () => { drawMine(); drawDefaults(); });
  document.addEventListener("bees:data-changed", () => { drawBuiltin(); drawMine(); drawDefaults(); });
  if (location.hash === "#mine") setTimeout(() => mineBox.scrollIntoView({block: "start"}), 50);
})();

// "#row=<id>" (from a source's list) opens a page at one explanation and marks it for a moment.
(function jumpToRow() {
  const match = location.hash.match(/^#row=(.+)$/);
  if (!match) return;
  let id = decodeURIComponent(match[1]);
  // A link kept from when a lesson had several rows.
  if (/^yokubi:\d+$/.test(id)) MovedKeys.load().then(({rows = {}}) => { if (rows[id]) { id = rows[id]; go(); } }).catch(() => {});
  const go = () => {
    const sense = document.querySelector(`.sense[data-source-row="${CSS.escape(id)}"]`);
    if (!sense) return;
    const section = sense.closest(".source-section");
    if (section && section.hidden) section.hidden = false;
    sense.scrollIntoView({block: "start"});
    sense.classList.add("row-flash");
    setTimeout(() => sense.classList.remove("row-flash"), 2600);
  };
  if (document.readyState === "complete") setTimeout(go, 50); else addEventListener("load", () => setTimeout(go, 50), {once: true});
})();

// Dark mode: the header button or D; remembered (a script in <head> applies it before paint).
// With no choice of yours, the site follows the system's light or dark setting.
const themeButton = document.querySelector(".theme-toggle");
const systemDark = matchMedia("(prefers-color-scheme: dark)");
function setDark(on, remember = true) {
  document.documentElement.classList.toggle("dark", on);
  if (remember) Store.set("bees-dark", on ? "1" : "0", true);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = on ? "#17181a" : "#faf8f3";
  if (themeButton) {
    themeButton.setAttribute("aria-pressed", String(on));
    themeButton.textContent = on ? "☀" : "☾";
    themeButton.title = `${t(on ? "Light mode" : "Dark mode")} — ${t("Shortcut: D")}`;
    themeButton.setAttribute("aria-label", t(on ? "Light mode" : "Dark mode"));
  }
}
setDark(document.documentElement.classList.contains("dark"), false);
systemDark.addEventListener("change", event => { if (Store.get("bees-dark") === null) setDark(event.matches, false); });
if (themeButton) themeButton.addEventListener("click", () => setDark(!document.documentElement.classList.contains("dark")));
document.addEventListener("keydown", event => {
  if (event.key.toLowerCase() !== "d" || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  const active = document.activeElement;
  if (active && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable)) return;
  setDark(!document.documentElement.classList.contains("dark"));
});

// Help · Personalisation: the default description of every grammar point, the editor's preview,
// and the sources you hid or took away.
(function personalSettings() {
  const box = document.querySelector(".help-personal");
  if (!box) return;
  const say = (en, es) => (spanish ? es : en);
  const row = (label, control, help = "") => {
    const node = element("div", "help-setting");
    const name = element("label", "help-setting-name", label);
    node.append(name, control);
    if (help) node.append(element("p", "help-setting-help", help));
    return node;
  };
  // Default description
  const choice = {mode: "auto", ...(Prefs.get("summary") || {})};
  const mode = element("select", "qe-input");
  for (const [value, label] of [["auto", say("The site's", "La del sitio")], ["mine", say("My summary, when I have one", "Mi resumen, cuando lo tenga")],
                                ["source", say("The first explanation of a source", "La primera explicación de una fuente")], ["fixed", say("The same text of mine", "Un mismo texto mío")]]) mode.append(Object.assign(element("option", "", label), {value}));
  mode.value = choice.mode;
  const source = element("select", "qe-input");
  source.hidden = mode.value !== "source";
  const fixed = element("input", "qe-input");
  fixed.value = choice.text || "";
  fixed.placeholder = say("Your description", "Tu descripción");
  fixed.hidden = mode.value !== "fixed";
  fixed.addEventListener("change", () => store());
  const store = () => {
    source.hidden = mode.value !== "source";
    fixed.hidden = mode.value !== "fixed";
    const value = mode.value === "auto" ? null : mode.value === "source" ? {mode: "source", source: source.value}
                : mode.value === "fixed" ? {mode: "fixed", text: fixed.value.trim().slice(0, 400)} : {mode: mode.value};
    if ((mode.value === "source" && !source.value) || (mode.value === "fixed" && !fixed.value.trim())) return;
    Prefs.set("summary", value);
    status.textContent = "✓ " + say("Saved", "Guardado");
  };
  mode.addEventListener("change", () => { store(); if (mode.value === "fixed") fixed.focus(); });
  source.addEventListener("change", store);
  fetch(`${root}${edition}sources/`).then(response => response.text()).then(html => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    for (const item of doc.querySelectorAll(".sources-list li[data-source]")) source.append(Object.assign(element("option", "", item.querySelector("h2")?.textContent || item.dataset.source), {value: item.dataset.source}));
    for (const [name, own] of Object.entries(Edits.mine())) source.append(Object.assign(element("option", "", own.label + " · " + say("yours", "tuya")), {value: name}));
    if (choice.source) source.value = choice.source;
  }).catch(() => {});
  const describeBox = element("div", "help-setting-controls");
  describeBox.append(mode, source, fixed);
  // Editor preview
  const preview = element("input");
  preview.type = "checkbox";
  preview.checked = Prefs.get("editorPreview", true) !== false;
  preview.addEventListener("change", () => { Prefs.set("editorPreview", preview.checked); status.textContent = "✓ " + say("Saved", "Guardado"); });
  const previewBox = element("label", "help-check");
  previewBox.append(preview, document.createTextNode(" " + say("Show the preview while editing an explanation", "Mostrar la vista previa al editar una explicación")));
  // Sources
  const hidden = HiddenSources.all().size, dropped = Dropped.all().size, mine = Object.keys(Edits.mine()).length;
  const sources = element("p", "help-setting-controls");
  sources.append(say(`${hidden} hidden · ${dropped} taken away · ${mine} of your own · `, `${hidden} oculta${hidden === 1 ? "" : "s"} · ${dropped} quitada${dropped === 1 ? "" : "s"} · ${mine} propia${mine === 1 ? "" : "s"} · `));
  const manage = element("a", "", say("Manage sources →", "Gestionar fuentes →"));
  manage.href = `${root}${edition}sources/#mine`;
  sources.append(manage);
  const status = element("p", "help-status");
  status.setAttribute("aria-live", "polite");
  box.append(
    row(say("Description under each title", "Descripción bajo cada título"), describeBox,
        say("For every grammar point without its own (edit mode → ✎ Heading sets one per grammar point; there you can also write a fixed text). When there is nothing to show, the site's is used.",
            "Para todas las gramáticas sin una propia (modo edición → ✎ Encabezado la cambia en una gramática; allí también puedes escribir un texto fijo). Si no hay nada que mostrar, se usa la del sitio.")),
    row(say("Editor", "Editor"), previewBox),
    row(say("Sources", "Fuentes"), sources, say("Hide or take away the site's sources, and create your own.", "Oculta o quita las fuentes del sitio, y crea las tuyas.")),
    status);
  // Everything at once: the full copy, or only these settings.
  document.addEventListener("DOMContentLoaded", () => box.insertBefore(row(say("Your data", "Tus datos"), Transfer.bar({
    exports: () => [[say("Full copy: everything of yours", "Copia completa: todo lo tuyo"), () => Backup.download(), "", {run: true}],
                    [say("Only these settings", "Solo estos ajustes"), () => ({settings: true}), say("settings", "ajustes")]],
    deletes: () => [[say("These settings (back to the defaults)", "Estos ajustes (volver a los de siempre)"), Object.keys(Prefs.all()).length,
                     () => Store.set(PREFS_KEY, {}, true), say("Settings reset.", "Ajustes restablecidos.")]],
    done: () => location.reload(),
  }), say("Every page has its own ⇅ Data menu (import, export, delete) for what it shows. Any exported file can be imported on any page. To delete everything, see the end of this page.",
          "Cada página tiene su menú ⇅ Datos (importar, exportar, eliminar) para lo que muestra. Cualquier archivo exportado se puede importar en cualquier página. Para borrarlo todo, ve al final de esta página.")), status));
})();

// "?" opens the shortcuts and settings page of this edition.
document.addEventListener("keydown", event => {
  if (event.key !== "?" || event.ctrlKey || event.metaKey || event.altKey) return;
  const active = document.activeElement;
  if (active && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable)) return;
  const prefix = document.body.dataset.edition === "es" ? "es/" : document.body.dataset.english === "true" ? "en/" : "";
  location.href = new URL(prefix + "help/", new URL(document.body.dataset.root || "./", location.href)).href;
});

// The help page resets what the site remembers (never the notes).
const helpPage = document.querySelector("#help");
if (helpPage) {
  const groups = {
    library: ["bees-library-filters", "bees-notes-view"],
    entry: ["bees-hidden-sources", "bees-dropped-sources", "bees-entry-levels", "bees-entry-view"],
    study: ["bees-notes-filter", "bees-notes-jump", "bees-notes-full", "bees-notes-open"],
    view: ["bees-hide-furigana", "bees-dark", "bees-prefs"],
    practice: ["bees-practice-prefs", "bees-quiz-open", "bees-quiz-filter", "bees-exam-draft"],
  };
  groups.all = Object.values(groups).flat();
  const status = helpPage.querySelector(".help-status");
  for (const node of helpPage.querySelectorAll("[data-reset]")) {
    node.addEventListener("click", () => {
      const ask = spanish ? `¿Restablecer «${node.textContent}»?` : `Reset “${node.textContent}”?`;
      if (!confirm(`${ask}\n${t("This cannot be undone.")}`)) return;
      for (const name of groups[node.dataset.reset] || []) { try { localStorage.removeItem(name); } catch { /* ignore */ } }
      if (["view", "all"].includes(node.dataset.reset)) { setFurigana(false); setDark(systemDark.matches, false); }
      if (["study", "all"].includes(node.dataset.reset)) { try { sessionStorage.removeItem("bees-notes-tab"); } catch { /* ignore */ } }
      if (node.dataset.reset === "entry") { SourceView.data = null; Prefs.set("sourceOrder", null); }
      // The filters of each source's list (kept for this tab).
      if (["library", "all"].includes(node.dataset.reset)) {
        try { for (const name of Object.keys(sessionStorage)) if (name.startsWith("bees-source-filter:")) sessionStorage.removeItem(name); } catch { /* ignore */ }
      }
      status.textContent = `✓ ${t("Done")}: ${node.textContent}`;
    });
  }
  // Deleting your own data, by kind or all of it; each asks first and offers a copy before.
  const wipeStatus = helpPage.querySelector(".help-wipe-status");
  const stored = key => Store.get(key) || {};
  const say = (en, es) => (spanish ? es : en);
  const fileIds = async () => { try { return await Images.keys(); } catch { return []; } };
  const clearFiles = async () => {
    try {
      const db = await Images.open();
      await new Promise(resolve => { const tx = db.transaction("images", "readwrite"); tx.objectStore("images").clear(); tx.oncomplete = resolve; tx.onerror = resolve; });
    } catch { /* ignore */ }
  };
  const remove = keys => { for (const key of keys) Store.remove(key); };
  const WIPES = {
    notes: {keys: ["bees-study"], count: async () => new Set([...Object.keys(stored("bees-study").grammars || {}), ...Object.values(stored("bees-study").entries || {}).flatMap(e => Object.keys(e.places || {}))]).size, unit: say("grammar points", "gramáticas")},
    questions: {keys: ["bees-questions", "bees-banks", "bees-quiz-filter", "bees-answers", "bees-practice-setup", "bees-materials"], count: async () => Object.keys(stored("bees-questions").questions || {}).length, unit: say("questions", "preguntas")},
    exams: {keys: ["bees-exams", "bees-results", "bees-exam-progress", "bees-exam-draft"],
            count: async () => Object.keys(stored("bees-exams").exams || {}).length, unit: say("exams", "exámenes")},
    edits: {keys: ["bees-edits", "bees-edit-resume"], count: async () => Object.keys(stored("bees-edits").pages || {}).length, unit: say("pages", "páginas")},
    files: {keys: ["bees-image-orphans", "bees-image-sweep"], count: async () => (await fileIds()).length, unit: say("files", "archivos"), files: true},
    all: {keys: null, files: true},
  };
  async function showCounts() {
    for (const [name, wipe] of Object.entries(WIPES)) {
      const slot = helpPage.querySelector(`[data-count="${name}"]`);
      if (!slot || !wipe.count) continue;
      const n = await wipe.count();
      slot.textContent = `(${n} ${wipe.unit})`;
      helpPage.querySelector(`[data-wipe="${name}"]`).disabled = !n;
    }
  }
  showCounts();
  try {
    const flash = sessionStorage.getItem("bees-help-flash");
    if (flash) { wipeStatus.textContent = flash; sessionStorage.removeItem("bees-help-flash"); }
  } catch { /* ignore */ }
  async function wipe(name, label) {
    const plan = WIPES[name];
    if (plan.keys) remove(plan.keys);
    else {
      for (const key of Object.keys(localStorage)) if (key.startsWith("bees-") || key === "edition-place") Store.remove(key);
      try { for (const key of Object.keys(sessionStorage)) if (key.startsWith("bees-")) sessionStorage.removeItem(key); } catch { /* ignore */ }
    }
    if (plan.files) await clearFiles();
    try { sessionStorage.setItem("bees-help-flash", `✓ ${say("Deleted", "Borrado")}: ${label}`); } catch { /* ignore */ }
    // Reloaded, so nothing still open on this page writes the old data back.
    location.reload();
  }
  for (const node of helpPage.querySelectorAll("[data-wipe]")) {
    node.addEventListener("click", async () => {
      for (const old of helpPage.querySelectorAll(".help-wipe-confirm")) old.remove();
      const name = node.dataset.wipe, label = node.textContent;
      const plan = WIPES[name];
      const n = plan.count ? await plan.count() : null;
      const box = element("li", "help-wipe-confirm");
      box.setAttribute("role", "alertdialog");
      box.append(element("p", "", say(`Delete “${label}”${n !== null ? ` (${n} ${plan.unit})` : ""} from this browser? This cannot be undone.`,
                                       `¿Borrar «${label}»${n !== null ? ` (${n} ${plan.unit})` : ""} de este navegador? No se puede deshacer.`)));
      const row = element("div", "help-wipe-actions");
      const copy = element("button", "help-reset", "↓ " + say("Export a full copy first", "Exportar antes una copia completa"));
      copy.type = "button";
      copy.addEventListener("click", async () => { await Backup.download(); copy.textContent = "✓ " + say("Copy exported", "Copia exportada"); });
      const yes = element("button", "help-reset help-wipe-yes", say("Delete for good", "Borrar definitivamente"));
      yes.type = "button";
      yes.addEventListener("click", () => { yes.disabled = true; wipe(name, label); });
      const no = element("button", "help-reset", say("Cancel", "Cancelar"));
      no.type = "button";
      no.addEventListener("click", () => { box.remove(); node.focus(); });
      row.append(copy, yes, no);
      box.append(row);
      node.closest("li").after(box);
      no.focus();
    });
  }
}

const editionKeyHint = englishListed ? (spanish ? "Atajo: tecla L (español ⇄ inglés)" : "Shortcut: L (English ⇄ Spanish)")
  : spanish ? "Atajo: tecla L (español ⇄ original)" : "Shortcut: L (original ⇄ Spanish)";
for (const link of document.querySelectorAll(".edition-link")) {
  link.title = editionKeyHint;
  link.addEventListener("click", () => rememberPlace(link.href));
}
document.addEventListener("keydown", event => {
  if (event.key.toLowerCase() !== "l" || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  const active = document.activeElement;
  if (active && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable)) return;
  const target = otherEdition();
  if (target) { event.preventDefault(); rememberPlace(target); location.href = target; }
});

// --- Moving around a grammar page: J / K go to the next or previous source, Shift+J / Shift+K
// (or the buttons at the end) to the next or previous grammar in the library, in its order
// and with the filters it remembers.
const entryPage = document.querySelector(".entry-wrap[data-study-key]");
let libraryRecords = null;
async function libraryOrder() {
  if (!libraryRecords) {
    const response = await fetch(root + edition + "search.json");
    if (!response.ok) throw new Error("search");
    libraryRecords = await response.json();
  }
  let saved;
  try { saved = new URLSearchParams(localStorage.getItem("bees-library-filters") || ""); } catch { saved = new URLSearchParams(); }
  const level = saved.get("level"), source = saved.get("source"), study = saved.get("study"), sort = saved.get("sort");
  const list = libraryRecords.filter(r => (!level || r.levels.includes(level)) && (!source || r.sources.includes(source)) &&
                                          matchesStudy(study, slugOf(r.path)));
  if (sort === "recent") {
    const stamp = r => (Study.get(slugOf(r.path)) || {}).updated || 0;
    list.sort((a, b) => stamp(b) - stamp(a));
  } else if (sort === "alpha") {
    const collator = new Intl.Collator("ja");
    list.sort((a, b) => collator.compare(a.expression, b.expression));
  }
  return list;
}
// The list you came from (a search, the library as filtered, your notes) if there is one;
// otherwise the library in its order and with the filters it remembers.
async function goToGrammar(delta) {
  const key = entryPage.dataset.studyKey;
  const trail = Trail.here(key);
  if (trail) {
    const target = trail.keys[trail.keys.indexOf(key) + delta];
    if (!target) {
      toast(spanish ? (delta > 0 ? "Es la última de la lista de la que vienes." : "Es la primera de la lista de la que vienes.")
                    : (delta > 0 ? "This is the last one of the list you came from." : "This is the first one of the list you came from."), [], 3500);
      return;
    }
    Trail.go(trail, target);
    location.href = `${root}${edition}grammar/${target}/`;
    return;
  }
  let list;
  try { list = await libraryOrder(); } catch { return; }
  let at = list.findIndex(r => slugOf(r.path) === key);
  if (at < 0) { list = libraryRecords; at = list.findIndex(r => slugOf(r.path) === key); }
  const target = at < 0 ? null : list[at + delta];
  if (!target) { toast(t(delta > 0 ? "This is the last grammar of the library with its filters." : "This is the first grammar of the library with its filters."), [], 3500); return; }
  location.href = root + target.path;
}
function goToSource(delta) {
  EntryView.show("sources");
  const visible = [...document.querySelectorAll(".source-section")].filter(s => !s.hidden && !s.classList.contains("level-off"));
  const tops = visible.map(s => s.getBoundingClientRect().top);
  const target = delta > 0 ? visible.find((s, i) => tops[i] > 40) : visible.filter((s, i) => tops[i] < -10).pop();
  if (target) target.scrollIntoView({behavior: "smooth", block: "start"});
}
if (entryPage) {
  const pager = element("nav", "entry-pager");
  pager.setAttribute("aria-label", t("In the library's order, with its saved filters"));
  const previous = element("button", "pager-button", "← " + t("Previous grammar"));
  const next = element("button", "pager-button", t("Next grammar") + " →");
  previous.type = next.type = "button";
  previous.title = `${t("In the library's order, with its saved filters")} — Shift+K`;
  next.title = `${t("In the library's order, with its saved filters")} — Shift+J`;
  previous.addEventListener("click", () => goToGrammar(-1));
  next.addEventListener("click", () => goToGrammar(1));
  // Where "next" goes: the list you came from, and where you are in it.
  const trail = Trail.here(entryPage.dataset.studyKey);
  const where = element("span", "pager-where");
  if (trail) {
    const at = trail.keys.indexOf(entryPage.dataset.studyKey);
    where.textContent = `${trail.label || (spanish ? "Tu lista" : "Your list")} · ${at + 1} ${spanish ? "de" : "of"} ${trail.keys.length}`;
    const title = spanish ? `Siguiente y anterior según ${trail.label || "la lista de la que vienes"}` : `Next and previous follow ${trail.label || "the list you came from"}`;
    previous.title = `${title} — Shift+K`;
    next.title = `${title} — Shift+J`;
    previous.disabled = at === 0;
    next.disabled = at === trail.keys.length - 1;
  } else where.textContent = spanish ? "La biblioteca, con sus filtros" : "The library, with its filters";
  pager.append(previous, where, next);
  entryPage.append(pager);
  document.addEventListener("keydown", event => {
    if (!["j", "k", "J", "K"].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey || typing()) return;
    if (document.querySelector(".notes-panel.full:not([hidden])")) return;
    event.preventDefault();
    const delta = event.key.toLowerCase() === "j" ? 1 : -1;
    if (event.shiftKey) goToGrammar(delta); else goToSource(delta);
  });
}

// ---------------------------------------------------------------------------------------
// Study notes and marks, kept in this browser (localStorage) and shared by every edition:
// a grammar is keyed by its library entry's slug, a source by its name. Per grammar: a
// summary note, "studied", "review later"; per source: a note and "studied".
// ---------------------------------------------------------------------------------------


// --- a grammar page ------------------------------------------------------------------
const studyPage = document.querySelector(".entry-wrap[data-study-key]");
// A small script in <head> hides a grammar page while full-screen notes reopen, so the page
// does not flash first; any other page shows at once.
if (!studyPage) document.documentElement.classList.remove("notes-boot");
if (studyPage) {
  const key = studyPage.dataset.studyKey;
  const expression = studyPage.dataset.studyExpression;
  const sections = [...document.querySelectorAll(".source-section[data-source]")].map(section => ({
    section, name: section.dataset.source,
    label: (section.querySelector(".source-heading h2") || {}).textContent || section.dataset.source,
    number: (section.querySelector(".source-number") || {}).textContent || "",
  }));
  // Each entry of a source (one explanation) has its own note, the same wherever the entry appears.
  let entries = [];
  function collect() {
    entries = [];
    for (const s of sections) {
      const senses = [...s.section.querySelectorAll(":scope > .sense[data-source-row]")].filter(sense => !sense.classList.contains("user-removed"));
      s.entries = senses.map((sense, i) => {
        const title = (sense.dataset.heading || (sense.querySelector(":scope > h3.sense-heading") || {}).textContent || "").trim();
        return {id: sense.dataset.sourceRow, sense, s, title: title || s.label + (senses.length > 1 ? ` · ${i + 1}` : ""), info: {source: s.name, label: s.label, title: title || expression, places: [{slug: key, expression}]}};
      });
      s.entries.forEach((e, i) => { if (s.entries.some(x => x !== e && x.title === e.title)) e.name = `${e.title} · ${i + 1}`; else e.name = e.title; });
      entries.push(...s.entries);
    }
  }
  collect();
  const entryOf = id => entries.find(e => e.id === id);
  const item = () => Study.get(key);
  const button = (className, label, title) => {
    const node = element("button", className, label);
    node.type = "button";
    if (title) { node.title = title; node.setAttribute("aria-label", title); }
    return node;
  };

  // The bar under the title: Studied · Review later · Notes.
  const bar = element("div", "study-bar");
  const studied = button("study-toggle", "✓ " + t("Studied"), t("Mark this grammar as studied"));
  const later = button("study-toggle later", "🔖 " + t("Review later"), t("Keep this grammar to review later"));
  const notesButton = button("study-toggle notes", "✎ " + t("Study mode"), t("Open study mode: notes by entry and progress by source"));
  // The page shows only "Study mode"; the grammar's own marks sit in its Summary tab.
  bar.append(notesButton);
  (document.querySelector(".entry-meta") || studyPage.querySelector("h1")).after(bar);

  // Two quiet icons in every source heading: studied, note.
  for (const s of sections) {
    const tools = element("div", "study-tools");
    s.check = button("study-icon check", "✓", t("Mark this source as studied"));
    s.pen = button("study-icon pen", "✎", t("Write a note on this entry"));
    tools.append(s.check, s.pen);
    const heading = s.section.querySelector(".source-heading");
    heading.append(tools);
    s.check.addEventListener("click", () => toggleSource(s));
    s.pen.addEventListener("click", () => { if (s.entries[0]) openPanel(s.entries[0].id); });
  }
  // A source with several entries has a pen on each one instead of the one in its heading.
  function pens() {
    for (const s of sections) {
      s.pen.hidden = s.entries.length !== 1;
      for (const e of s.entries) {
        if (s.entries.length === 1) { e.pen = s.pen; continue; }
        e.pen = [...e.sense.children].find(node => node.classList.contains("sense-pen"));
        if (e.pen) continue;
        e.pen = button("study-icon pen sense-pen", "✎", t("Write a note on this entry"));
        e.pen.addEventListener("click", () => openPanel(e.id));
        e.sense.append(e.pen);
      }
    }
  }
  // Per-source marks live in study mode only (the icons show while it is open).
  function toggleSource(s) {
    const c = Study.edit(key, expression);
    const source = Study.source(c, s.name, s.label);
    source.studied = !source.studied;
    // Every source studied: the grammar is too (it can still be unmarked by hand).
    if (source.studied && sections.every(x => (c.sources[x.name] || {}).studied) && !c.studied) { c.studied = true; c.studiedAt = Date.now(); }
    Study.save(); refresh();
  }
  studied.addEventListener("click", () => {
    const c = Study.edit(key, expression);
    c.studied = !c.studied;
    if (c.studied) c.studiedAt = Date.now();
    Study.save(); refresh();
  });
  later.addEventListener("click", () => { const c = Study.edit(key, expression); c.later = !c.later; Study.save(); refresh(); });
  // Opened from My notes ("Open →"): closing study mode takes you back there.
  let returnTo = null;
  try {
    const back = JSON.parse(sessionStorage.getItem("bees-study-return") || "null");
    sessionStorage.removeItem("bees-study-return");
    if (back && back.key === key && Date.now() - (back.at || 0) < 6 * 3600 * 1000 && /^https?:/.test(back.url || "")) returnTo = back;
  } catch { /* ignore */ }
  const closeByHand = () => {
    closePanel();
    if (!returnTo) return false;
    const back = returnTo;
    returnTo = null;
    if (document.referrer === back.url && history.length > 1) history.back(); else location.href = back.url;
    return true;
  };
  notesButton.addEventListener("click", () => panel.hidden ? openPanel(current || "") : closeByHand());
  // Shortcut: E opens or closes study mode (not while typing).
  notesButton.title += " — " + t("Shortcut: E");
  document.addEventListener("keydown", event => {
    if (event.key.toLowerCase() !== "e" || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const active = document.activeElement;
    if (active && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable)) return;
    event.preventDefault();
    if (panel.hidden) openPanel(current || "");
    else if (!closeByHand()) notesButton.focus();
  });

  // The notes panel: beside the page on a wide screen, under it on a narrow one, so the
  // source stays readable while writing. Tabs: the summary, then every source.
  const panel = element("aside", "notes-panel");
  panel.hidden = true;
  panel.setAttribute("aria-label", t("Study mode"));
  const head = element("div", "notes-head");
  const title = element("div", "notes-title");
  const titleWord = element("span", "", expression);
  titleWord.lang = "ja";
  title.append(element("span", "notes-kicker", t("Study mode")), titleWord);
  const close = button("notes-close", "×", t("Close study mode"));
  const furiganaIcon = button("notes-icon notes-furigana", "ふりがな");
  furiganaIcon.dataset.icon = "1";
  furiganaButtons.add(furiganaIcon);
  furiganaIcon.addEventListener("click", toggleFurigana);
  setFurigana(document.body.classList.contains("hide-furigana"));
  const expand = button("notes-icon notes-expand", "⤢", t("Full screen"));
  const headTools = element("div", "notes-head-tools");
  headTools.append(furiganaIcon, expand, close);
  head.append(title, headTools);
  const tabs = element("div", "notes-tabs");
  tabs.setAttribute("role", "tablist");
  const body = element("div", "notes-body");
  const context = element("div", "notes-context");
  const area = element("textarea", "notes-area");
  area.spellcheck = true;
  const others = element("div", "notes-others");
  const state = element("div", "notes-state");
  state.setAttribute("aria-live", "polite");
  // Full screen: the source (or, for the summary, your source notes) on the left, the note on the right.
  const ref = element("div", "notes-ref");
  ref.hidden = true;
  const editor = element("div", "notes-editor");
  // A locked note is shown rendered (Markdown, pictures in place); unlocked, it is edited as text.
  const view = element("div", "notes-view");
  view.hidden = true;
  editor.append(context, area, view, others, state);
  // Pictures go in by link only (![](https://…)); files are not kept any more.
  body.append(ref, editor);
  // Which sources the tabs list: those on screen (default), all, pending, studied, with notes.
  const filterRow = element("div", "notes-filter");
  filterRow.append(element("span", "", t("Show")));
  const filter = element("select", "");
  filter.setAttribute("aria-label", t("Show"));
  const all = element("option", "", t("All"));
  all.value = "all";
  filter.append(all);
  for (const [group, options] of [["From the page", [["screen", "On screen"], ["filtered", "Filtered"]]],
                                  ["From your study", [["pending", "Not studied"], ["studied", "Studied (sources)"], ["notes", "With notes"]]]]) {
    const node = element("optgroup", "");
    node.label = t(group);
    for (const [value, text] of options) {
      const option = element("option", "", t(text));
      option.value = value;
      node.append(option);
    }
    filter.append(node);
  }
  try { filter.value = localStorage.getItem("bees-notes-filter") || "screen"; } catch { /* ignore */ }
  if (!filter.value) filter.value = "screen";
  filterRow.append(filter);
  // Opening a source's note scrolls the page to it, unless this is switched off.
  const jumpRow = element("label", "notes-jump");
  const jump = element("input", "");
  jump.type = "checkbox";
  try { jump.checked = localStorage.getItem("bees-notes-jump") !== "0"; } catch { jump.checked = true; }
  jumpRow.title = t("Scroll the page to a source when you open its note");
  jumpRow.append(jump, element("span", "", t("Go to the source")));
  jump.addEventListener("change", () => { try { localStorage.setItem("bees-notes-jump", jump.checked ? "1" : "0"); } catch { /* ignore */ } });
  filterRow.append(jumpRow);
  const tabsEmpty = element("span", "notes-tabs-empty");
  panel.append(head, filterRow, tabs, body);
  document.body.append(panel);
  let current = "";  // "" is the summary, otherwise an entry's id

  function tab(name, text) {
    const node = button("notes-tab", text);
    node.setAttribute("role", "tab");
    node.dataset.name = name;
    node.addEventListener("click", () => { saveNow(); jumpedAt = Date.now(); select(name, jump.checked); });
    return node;
  }
  // A source with one entry is named by the source; one with several, by each entry.
  function drawTabs() {
    tabs.replaceChildren(tab("", t("Summary")), ...entries.map(e => {
      const node = tab(e.id, `${e.s.number} ${e.s.entries.length === 1 ? e.s.label : e.name}`.trim());
      node.title = `${e.s.label} · ${e.name}`;
      e.tab = node;
      return node;
    }), tabsEmpty);
  }
  drawTabs();

  // An entry is "on screen" when part of it shows above the panel (the panel covers the
  // bottom of a narrow screen).
  let onScreen = new Set();
  let reading = "";       // the entry across the reading line
  let followed = "";      // the reading entry the note last followed (or was chosen at)
  let typedAt = 0;        // last keystroke in the note
  let jumpedAt = 0;       // last tab click (its smooth scroll must not switch the note)
  // "On screen": the open source note follows the source being read, unless you are typing.
  function follow() {
    // Only when the source being read changes: a note you just chose stays open.
    if (filter.value !== "screen" || panel.hidden || isFull() || current === "" || !reading || reading === followed) return;
    if (Date.now() - typedAt < 2500 || Date.now() - jumpedAt < 1200) return;
    followed = reading;
    if (reading === current) return;
    saveNow();
    select(reading, false);
  }
  function measure() {
    const bottom = !panel.hidden && innerWidth < 1100 && !isFull() ? panel.getBoundingClientRect().top : innerHeight;
    const seen = new Set();
    const line = bottom / 3;
    reading = "";
    for (const e of entries) {
      const rect = e.sense.getBoundingClientRect();
      if (rect.height && rect.bottom > 60 && rect.top < bottom - 40) seen.add(e.id);
      if (rect.height && rect.top <= line && rect.bottom > line) reading = e.id;
    }
    const changed = seen.size !== onScreen.size || [...seen].some(name => !onScreen.has(name));
    onScreen = seen;
    return changed;
  }
  function shown(e) {
    const source = (item() || {sources: {}}).sources[e.s.name] || {};
    switch (filter.value) {
      case "screen": return isFull() || onScreen.has(e.id);  // full screen hides the page: list all
      case "filtered": return !e.s.section.hidden && !e.s.section.classList.contains("level-off") && !e.sense.classList.contains("level-off");
      case "pending": return !source.studied;
      case "studied": return !!source.studied;
      case "notes": return !!noteOf(e.id).trim();
      default: return true;
    }
  }
  function applyFilter() {
    let count = 0;
    for (const e of entries) {
      const visible = shown(e) || (e.id === current && !panel.hidden);
      e.tab.hidden = !visible;
      if (visible) count++;
    }
    tabsEmpty.textContent = count ? "" : t(filter.value === "screen" ? "No entry on screen right now." : "No entry matches this filter.");
    if (!panel.hidden && current === "") renderOthers();
  }
  let pending = false;
  addEventListener("scroll", () => {
    if (panel.hidden || pending || filter.value !== "screen") return;
    pending = true;
    requestAnimationFrame(() => { pending = false; if (measure()) applyFilter(); follow(); });
  }, {passive: true});
  addEventListener("resize", () => { if (!panel.hidden && measure()) applyFilter(); });
  filter.addEventListener("change", () => {
    try { localStorage.setItem("bees-notes-filter", filter.value); } catch { /* ignore */ }
    measure(); applyFilter(); follow();
  });
  // The page's own filters (sources, JLPT level) change what "Filtered" lists.
  new MutationObserver(records => {
    if (panel.hidden || records.every(r => !r.target.classList || !r.target.classList.contains("source-section"))) return;
    measure(); applyFilter();
  })
    .observe(document.querySelector("main") || document.body, {subtree: true, attributes: true, attributeFilter: ["hidden", "class"]});

  const noteOf = id => (id ? Study.entryNote(id) : (item() || {}).summary || "");
  // A locked note cannot be edited until it is unlocked.
  const isLocked = id => (id ? !!(Study.entry(id) || {}).locked : !!(item() || {}).summaryLocked);
  function lockButton(id) {
    const node = button("notes-lock", "");
    node.addEventListener("click", () => {
      saveNow();
      if (id) { const entry = Study.entry(id); if (entry) entry.locked = !entry.locked; }
      else { const c = Study.edit(key, expression); c.summaryLocked = !c.summaryLocked; }
      Study.save(); refresh();
    });
    return node;
  }
  function showLock() {
    const locked = isLocked(current);
    area.readOnly = locked;
    area.hidden = locked;
    view.hidden = !locked;
    if (locked) {
      const text = noteOf(current);
      view.replaceChildren(text.trim() ? renderMarkdown(text) : element("p", "notes-none", t("This note is empty.")));
    }
    const node = context.querySelector(".notes-lock");
    if (!node) return;
    node.textContent = locked ? "🔒" : "🔓";
    node.title = t(locked ? "Unlock this note" : "Lock this note");
    node.setAttribute("aria-label", node.title);
    node.setAttribute("aria-pressed", String(locked));
  }
  function select(name, scroll) {
    current = name;
    measure();
    followed = scroll ? name : reading;
    area.value = noteOf(name);
    const e = entryOf(name);
    area.placeholder = t(name ? "Your note on this entry… (a picture by link: ![](https://…))" : "Your summary of this grammar, in your own words… (a picture by link: ![](https://…))");
    context.replaceChildren();
    if (e) {
      const link = button("notes-link", "↥ " + t("Show in the page"));
      link.addEventListener("click", () => goTo(e));
      const done = button("notes-done", "✓ " + t("Source studied"), t("Mark this source as studied"));
      done.addEventListener("click", () => toggleSource(e.s));
      const label = element("span", "notes-ctx-source", `${t("Entry")}: ${e.name}`);
      if (e.name !== e.s.label) label.append(element("small", "", e.s.label));
      context.append(label, done, lockButton(name), link);
      if (scroll && !isFull()) goTo(e);  // a source the filters hide is shown first
    } else {
      const marks = element("div", "notes-marks");
      marks.append(studied, later, lockButton(""));
      context.append(marks);
    }
    showLock();
    layout();
    renderOthers();
    for (const node of tabs.children) if (node.dataset.name !== undefined) node.setAttribute("aria-selected", String(node.dataset.name === name));
    applyFilter();
    state.textContent = "";
    try { sessionStorage.setItem("bees-notes-tab", JSON.stringify({key, name})); } catch { /* ignore */ }
  }
  // With the summary open, your notes on the entries are listed below it, to write from them.
  function renderOthers() {
    others.replaceChildren();
    others.hidden = current !== "";
    if (current !== "") return;
    others.append(element("h4", "", t("Your notes by entry")));
    const all = entries.filter(e => noteOf(e.id).trim());
    const written = all.filter(shown);
    // Notes from when they were one per source, whose entry is no longer here.
    const old = Object.entries((item() || {}).sources || {}).filter(([, source]) => (source.note || "").trim());
    if (!written.length && !old.length) {
      others.append(element("p", "notes-none", t(all.length ? "No notes on the entries shown." : "No notes on the entries yet. Open an entry from the tabs to write one.")));
      return;
    }
    for (const e of written) {
      const card = element("div", "notes-other");
      const top = element("div", "notes-other-top");
      const name = element("strong", "", e.name === e.s.label ? e.name : `${e.name} · ${e.s.label}`);
      name.title = name.textContent;
      top.append(name);
      const go = button("notes-link", "↥", t("Show in the page"));
      go.addEventListener("click", () => goTo(e));
      const edit = button("notes-link", t("Edit"));
      edit.addEventListener("click", () => { saveNow(); jumpedAt = Date.now(); select(e.id, jump.checked); });
      const copy = button("notes-link", "⧉", t("Copy this note"));
      copy.addEventListener("click", () => copyText(noteOf(e.id).trim(), copy, "⧉"));
      top.append(go, copy, edit);
      card.append(top, renderMarkdown(noteOf(e.id)));
      others.append(card);
    }
    for (const [name, source] of old) {
      const card = element("div", "notes-other");
      const top = element("div", "notes-other-top");
      top.append(element("strong", "", source.label || name));
      card.append(top, renderMarkdown(source.note));
      others.append(card);
    }
  }
  let timer = 0;
  function saveNow() {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    const e = entryOf(current);
    if (e) Study.setNote(e.id, area.value, e.info);
    else { Study.edit(key, expression).summary = area.value; Study.save(); }
    refresh(false);
    state.textContent = t("Saved");
  }
  area.addEventListener("input", () => {
    state.textContent = t("Saving…");
    typedAt = Date.now();
    clearTimeout(timer);
    timer = setTimeout(saveNow, 400);
  });
  function openPanel(name) {
    document.dispatchEvent(new CustomEvent("bees:panel", {detail: "notes"}));
    saveNow();
    collect(); drawTabs(); pens();  // edit mode may have changed the entries
    if (name && !entryOf(name)) name = "";
    panel.hidden = false;
    document.body.classList.add("notes-open");
    document.body.classList.toggle("notes-full", isFull());
    measure();
    select(name, false);
    try { localStorage.setItem("bees-notes-open", "1"); } catch { /* ignore */ }
    refresh(false);
  }
  function closePanel() {
    saveNow();
    panel.hidden = true;
    document.body.classList.remove("notes-open", "notes-full");
    try { localStorage.removeItem("bees-notes-open"); sessionStorage.removeItem("bees-notes-full-once"); } catch { /* ignore */ }
    refresh(false);
  }
  close.addEventListener("click", () => closeByHand());
  // Only one side panel at a time: opening the questions closes the notes.
  document.addEventListener("bees:panel", event => { if (event.detail !== "notes" && !panel.hidden) closePanel(); });
  // Escape: out of full screen first, then closes (wherever the focus is).
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || panel.hidden) return;
    // Opened full screen from Notes: Esc goes straight back there.
    if (isFull() && !(returnTo && fullOnce())) setFull(false);
    else if (!closeByHand()) notesButton.focus();
  });

  function isFull() { return panel.classList.contains("full"); }
  function fullOnce() { try { return !!sessionStorage.getItem("bees-notes-full-once"); } catch { return false; } }
  // "On screen" means nothing when the panel covers the page: full screen offers the other
  // filters and shows all sources; back at the side, the saved choice returns.
  function screenMode() {
    const option = filter.querySelector('option[value="screen"]');
    option.hidden = option.disabled = isFull();
    let saved = "screen";
    try { saved = localStorage.getItem("bees-notes-filter") || "screen"; } catch { /* ignore */ }
    if (isFull() && filter.value === "screen") filter.value = "all";
    else if (!isFull() && saved === "screen") filter.value = "screen";
  }
  function setFull(on) {
    panel.classList.toggle("full", on);
    screenMode();
    document.body.classList.toggle("notes-full", on && !panel.hidden);
    expand.textContent = on ? "⤡" : "⤢";
    expand.title = t(on ? "Back to the side" : "Full screen");
    expand.setAttribute("aria-label", expand.title);
    try { on ? localStorage.setItem("bees-notes-full", "1") : (localStorage.removeItem("bees-notes-full"), sessionStorage.removeItem("bees-notes-full-once")); } catch { /* ignore */ }
    layout();
    measure(); applyFilter();
  }
  expand.addEventListener("click", () => setFull(!isFull()));
  // "Show in the page" from full screen goes back to the side first.
  // "Show in the page": a source the filters hide is shown alone (and every level), then
  // the page goes to it; a visible one is simply scrolled to.
  function goTo({s, sense}) {
    const scroll = () => (s.entries.length === 1 ? s.section : sense).scrollIntoView({behavior: "smooth", block: "start"});
    let moved = false;
    if (EntryView.page && EntryView.page.dataset.view !== "sources") { EntryView.show("sources"); moved = true; }
    if (s.section.hidden) { document.dispatchEvent(new CustomEvent("bees:only-source", {detail: s.name})); moved = true; }
    if (s.section.classList.contains("level-off") || sense.classList.contains("level-off")) { document.dispatchEvent(new Event("bees:clear-levels")); moved = true; }
    if (isFull()) { setFull(false); moved = true; }
    if (!moved) return scroll();
    requestAnimationFrame(() => requestAnimationFrame(scroll));  // once the page has its new layout
  }
  // Copy one note, to paste it anywhere.
  async function copyText(text, node, label) {
    saveNow();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const scratch = element("textarea");
      scratch.value = text;
      document.body.append(scratch);
      scratch.select();
      try { ok = document.execCommand("copy"); } catch { /* ignore */ }
      scratch.remove();
    }
    node.textContent = ok ? "✓ " + t("Copied") : t("Could not copy");
    setTimeout(() => { node.textContent = label; }, 1500);
  }
  function layout() {
    const full = isFull();
    ref.replaceChildren();
    ref.hidden = !full;
    if (!full || current !== "") editor.insertBefore(others, state);
    if (!full) return;
    if (current === "") { ref.append(others); return; }
    const e = entryOf(current);
    if (!e) return;
    const copy = e.s.section.cloneNode(true);
    for (const sense of copy.querySelectorAll(":scope > .sense[data-source-row]")) if (sense.dataset.sourceRow !== e.id) sense.remove();
    copy.hidden = false;
    copy.classList.remove("source-section", "level-off", "studied");
    copy.classList.add("notes-ref-section");
    for (const node of copy.querySelectorAll(".study-tools, .sense-pen")) node.remove();
    for (const node of [copy, ...copy.querySelectorAll("[id]")]) node.removeAttribute("id");
    ref.append(copy);
    ref.scrollTop = 0;
  }

  function refresh(reloadArea = true) {
    if (!panel.hidden) pens();
    const c = item() || {sources: {}};
    studied.setAttribute("aria-pressed", String(!!c.studied));
    later.setAttribute("aria-pressed", String(!!c.later));
    notesButton.setAttribute("aria-pressed", String(!panel.hidden));
    notesButton.classList.toggle("has-notes", Study.hasNotes(item(), key));
    for (const s of sections) {
      const source = c.sources[s.name] || {};
      s.check.setAttribute("aria-pressed", String(!!source.studied));
      s.section.classList.toggle("studied", !!source.studied);
    }
    for (const e of entries) {
      if (!e.pen) continue;
      e.pen.classList.toggle("has-note", !!noteOf(e.id).trim());
      e.pen.setAttribute("aria-pressed", String(!panel.hidden && current === e.id));
    }
    const sourceOf = id => c.sources[(entryOf(id) || {s: {}}).s.name] || {};
    showLock();
    const done = context.querySelector(".notes-done");
    if (done) done.setAttribute("aria-pressed", String(!!sourceOf(current).studied));
    for (const node of tabs.children) {
      const name = node.dataset.name;
      if (name === undefined) continue;
      node.classList.toggle("has-note", !!noteOf(name).trim());
      node.classList.toggle("studied", !!name && !!sourceOf(name).studied);
    }
    if (!panel.hidden) applyFilter();
    if (reloadArea && !panel.hidden && document.activeElement !== area) area.value = noteOf(current);
  }
  // Another tab of this site changed the notes.
  addEventListener("storage", event => { if (event.key === STUDY_KEY) { Study.load(); refresh(); } });
  document.addEventListener("bees:data-changed", () => refresh());
  try { if (localStorage.getItem("bees-notes-full") || fullOnce()) { panel.classList.add("full"); expand.textContent = "⤡"; expand.title = t("Back to the side"); screenMode(); } } catch { /* ignore */ }
  refresh();
  // The panel stays open from one grammar to the next.
  if (localStorage.getItem("bees-notes-open")) {
    let tabName = "";
    try { const last = JSON.parse(sessionStorage.getItem("bees-notes-tab") || "null"); if (last && last.key === key) tabName = last.name; } catch { /* ignore */ }
    openPanel(entryOf(tabName) ? tabName : "");
    area.blur();
  }
  document.documentElement.classList.remove("notes-boot");
}

// --- the library: marks on the cards, a study filter and progress by level -------------
function when(time) {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / DAY);
  if (days <= 0) return t("today");
  if (days === 1) return t("yesterday");
  if (days < 30) return spanish ? `hace ${days} días` : `${days} days ago`;
  return new Date(time).toLocaleDateString(spanish ? "es" : "en", {day: "numeric", month: "short", year: days > 300 ? "numeric" : undefined});
}
function studyMarks(card, path) {
  const key = slugOf(path);
  const item = Study.get(key);
  const asked = Questions.counts().get(key) || 0;
  if (!item && !asked) return;
  const marks = element("span", "card-study");
  card.classList.toggle("is-studied", !!(item && item.studied));
  card.classList.toggle("is-later", !!(item && item.later));
  if (item && item.studied) marks.append(element("span", "mark-studied", "✓ " + t("Studied")));
  if (item && item.later) marks.append(element("span", "mark-later", "🔖 " + t("Review later")));
  if (Study.hasNotes(item, key)) marks.append(Object.assign(element("span", "mark-notes", "✎"), {title: t("With notes")}));
  if (asked) marks.append(Object.assign(element("span", "mark-questions", `? ${asked}`), {title: `${asked} ${t(asked === 1 ? "question" : "questions")}`}));
  if (item && item.updated) marks.append(Object.assign(element("span", "mark-date", when(item.updated)), {title: t("Last activity")}));
  // In the footer, so the level badges at the top stay put.
  const footer = card.querySelector(".card-footer");
  if (marks.children.length && footer) footer.before(marks);
}

// --- "My notes" ----------------------------------------------------------------------
const notesPage = document.querySelector("#my-notes");
if (notesPage) {
  const toolbar = element("div", "notes-toolbar");
  const filterBox = element("div", "notes-filters");
  filterBox.setAttribute("role", "group");
  const query = element("input", "notes-search");
  query.type = "search";
  query.placeholder = t("Search your notes…");
  const exportMd = element("button", "notes-action", t("Export as Markdown"));
  toolbar.append(query);
  const summaryLine = element("p", "notes-summary");
  const list = element("div", "notes-list");
  // Import · Export ▾ · Delete ▾ (quiz.js, which runs after this file, makes the bar).
  let lastShown = [], entriesShown = [];
  document.addEventListener("DOMContentLoaded", () => toolbar.append(Transfer.bar({
    exports: () => [
      [spanish ? "Copia completa: todo lo tuyo" : "Full copy: everything of yours", () => Backup.download(), "", {run: true, title: t("Everything: notes, questions, banks, exams, edits and pictures")}],
      byEntry() ? [(spanish ? "Las notas que se ven" : "The notes shown") + ` (${entriesShown.length})`, () => ({entryNotes: entriesShown}), spanish ? "notas" : "notes"]
                : [(spanish ? "Las gramáticas que se ven, con sus notas" : "The grammar points shown, with their notes") + ` (${lastShown.length})`, () => ({grammars: lastShown}), spanish ? "notas" : "notes"],
      [spanish ? "Markdown, para leer o imprimir" : "Markdown, to read or print", () => exportMd.click(), "", {run: true}],
    ],
    deletes: () => {
      const all = Object.keys(Study.data.grammars);
      const list = [];
      if (byEntry()) {
        const notes = Object.keys(Study.data.entries);
        if (entriesShown.length < notes.length) list.push([spanish ? "Las notas que se ven" : "The notes shown", entriesShown.length,
          () => { for (const id of entriesShown) delete Study.data.entries[id]; Study.save(); }, spanish ? "Notas borradas." : "Notes deleted."]);
        list.push([spanish ? "Todas las notas de entradas" : "All the notes on entries", notes.length,
          () => { Study.data.entries = {}; Study.save(); }, spanish ? "Notas borradas." : "Notes deleted."]);
      } else if (lastShown.length < all.length) list.push([spanish ? "Los resúmenes y marcas que se ven" : "The summaries and marks shown", lastShown.length,
        () => { for (const key of lastShown) delete Study.data.grammars[key]; Study.save(); }, spanish ? "Resúmenes y marcas borrados." : "Summaries and marks deleted."]);
      list.push([spanish ? "Todas tus notas y marcas" : "All your notes and marks", all.length,
        () => { Study.data.grammars = {}; Study.data.entries = {}; Study.save(); }, spanish ? "Todas las notas y marcas borradas." : "All notes and marks deleted."]);
      return list;
    },
    done: () => render(),
  })));
  // The questions of the grammar points shown (with the filters you chose), in one practice.
  const practiseShown = element("button", "quiz-secondary notes-practise");
  practiseShown.type = "button";
  const summaryRow = element("div", "notes-summary-row");
  summaryRow.append(summaryLine, practiseShown);
  // Two lists: your notes, one per entry of a source, and the grammar points with your summary and marks.
  const kinds = element("div", "notes-kinds");
  kinds.setAttribute("role", "group");
  for (const value of ["entries", "grammars"]) {
    const node = element("button", "notes-kind");
    node.type = "button";
    node.dataset.kind = value;
    node.addEventListener("click", () => { kind = value; remember(); render(); });
    kinds.append(node);
  }
  notesPage.append(kinds, toolbar, filterBox, summaryRow, list);
  // Filters: your study mark, a JLPT level, and the order.
  const saved = Store.get("bees-notes-view") || {};
  // The study mark and the level are no longer buttons of their own: "My filters" does that.
  const filter = "";
  const level = "";
  let savedIds = filterIds(saved.saved);
  let kind = saved.kind || (Object.keys(Study.data.entries).length || !Object.keys(Study.data.grammars).length ? "entries" : "grammars");
  function byEntry() { return kind === "entries"; }
  const remember = () => Store.set("bees-notes-view", {kind, entrySource: sourcePick.value, filter, level, sort: sortSelect.value, saved: savedIds}, true);
  const sortSelect = element("select");
  for (const [value, label] of [["", "Recent activity"], ["alpha", "Alphabetical"], ["level", "By level"], ["source", "By source"]]) {
    const option = element("option", "", t(label));
    option.value = value;
    sortSelect.append(option);
  }
  // The notes of one source only.
  const sourcePick = element("select", "bank-select notes-source-pick");
  sourcePick.setAttribute("aria-label", t("Source"));
  sourcePick.append(Object.assign(element("option", "", saved.entrySource || ""), {value: saved.entrySource || ""}));
  sourcePick.addEventListener("change", () => { remember(); render(); });
  if ([...sortSelect.options].some(option => option.value === saved.sort)) sortSelect.value = saved.sort;
  sortSelect.addEventListener("change", () => { remember(); render(); });
  const sortLabel = element("label", "notes-sort", t("Order") + " ");
  sortLabel.append(sortSelect);
  filterBox.append(sourcePick, sortLabel);
  // One of "My filters" (grammar points), on top of the marks and the level.
  let savedMenu = null;
  document.addEventListener("DOMContentLoaded", () => {
    savedMenu = savedFilterMenu("grammars", {
      active: () => savedIds,
      apply: list => { savedIds = list.map(f => f.id); remember(); render(); },
      current: () => ({levels: level ? [level] : [], study: filter ? [filter] : [], text: query.value.trim()}),
    });
    filterBox.append(savedMenu);
  });
  // The levels and sources of each grammar point come from the search index.
  let levelOf = null, sourcesOf = new Map();
  fetch(root + edition + "search.json").then(response => response.ok ? response.json() : [])
    .then(records => { levelOf = new Map(records.map(record => [slugOf(record.path), record.levels || []])); sourcesOf = new Map(records.map(record => [slugOf(record.path), record.sources || []])); render(); })
    .catch(() => { levelOf = new Map(); });
  const levelsOf = key => (levelOf && levelOf.get(key)) || [];
  const easiest = key => Math.max(-1, ...levelsOf(key).map(l => Number(l.slice(1))));
  const pathOf = key => root + edition + "grammar/" + key + "/";

  // Long lists come in pages of 40; long notes are folded to a few lines (▾ shows all).
  const PAGE = 40;
  let notesShown = PAGE;
  function render(keep = false) {
    if (keep !== true) notesShown = PAGE;
    const total = {entries: Object.keys(Study.data.entries).length, grammars: Object.keys(Study.data.grammars).length};
    for (const node of kinds.children) {
      const mine = node.dataset.kind;
      node.textContent = (mine === "entries" ? (spanish ? "Notas por entrada" : "Notes by entry") : (spanish ? "Resúmenes y marcas por gramática" : "Summaries and marks by grammar point")) + ` (${total[mine]})`;
      node.setAttribute("aria-pressed", String(mine === kind));
    }
    sourcePick.hidden = !byEntry();
    if (savedMenu) savedMenu.hidden = byEntry();
    for (const option of sortSelect.options) option.hidden = option.disabled = option.value === (byEntry() ? "level" : "source");
    if (sortSelect.selectedOptions[0].disabled) sortSelect.value = "";
    if (byEntry()) renderEntries(); else renderGrammars();
  }
  // Your notes, each with its entry, its source and the grammar points where it appears.
  function renderEntries() {
    practiseShown.hidden = true;
    const all = Object.entries(Study.data.entries);
    const sources = new Map();
    for (const [, e] of all) sources.set(e.source, {label: e.label || e.source, n: (sources.get(e.source)?.n || 0) + 1});
    const wanted = sources.has(sourcePick.value) ? sourcePick.value : "";
    sourcePick.replaceChildren(Object.assign(element("option", "", spanish ? "Todas las fuentes" : "All sources"), {value: ""}),
      ...[...sources].sort((a, b) => a[1].label.localeCompare(b[1].label)).map(([name, {label, n}]) => Object.assign(element("option", "", `${label} (${n})`), {value: name})));
    sourcePick.value = wanted;
    const recent = (a, b) => (b[1].updated || 0) - (a[1].updated || 0);
    const order = {alpha: (a, b) => (a[1].title || "").localeCompare(b[1].title || "", "ja"),
                   source: (a, b) => (a[1].label || "").localeCompare(b[1].label || "") || a[0].localeCompare(b[0], "en", {numeric: true})}[sortSelect.value] || recent;
    const words = fold(query.value).split(" ").filter(Boolean);
    const shown = all.filter(([, e]) => (!wanted || e.source === wanted) &&
      words.every(word => fold([e.title, e.label, e.note, ...Object.values(e.places || {})].join(" ")).includes(word))).sort(order);
    entriesShown = shown.map(([id]) => id);
    summaryLine.textContent = shown.length === all.length ? "" : (spanish ? `${shown.length} de ${all.length} notas` : `${shown.length} of ${all.length} notes`);
    list.replaceChildren();
    if (!all.length) { list.append(element("p", "notes-none", spanish ? "Aún no tienes notas. Abre una entrada de una fuente, o una gramática en el modo estudio (E), y escribe tu nota debajo del texto."
                                                                    : "You have no notes yet. Open an entry of a source, or a grammar point in study mode (E), and write your note.")); return; }
    if (!shown.length) { list.append(element("p", "notes-none", t("Nothing matches."))); return; }
    for (const [id, e] of shown.slice(0, notesShown)) {
      const card = element("article", "notes-card");
      const top = element("div", "notes-card-top");
      const name = element("a", "notes-card-title", e.title || e.label);
      name.href = Study.entryHref(id, e);
      if (!/[a-z]{3}/i.test(e.title || "a")) name.lang = "ja";
      name.title = spanish ? "Abrir la entrada, con tu nota debajo" : "Open the entry, with your note below it";
      top.append(name, element("span", "notes-card-source", e.label || e.source));
      if (e.locked) top.append(element("span", "notes-badge", "🔒"));
      const edit = element("a", "notes-card-open", "✎ " + t("Edit"));
      edit.href = Study.entryHref(id, e, true);
      const drop = element("button", "notes-card-delete", "🗑");
      drop.type = "button";
      drop.title = spanish ? "Borrar esta nota" : "Delete this note";
      drop.setAttribute("aria-label", drop.title);
      drop.addEventListener("click", () => {
        delete Study.data.entries[id];
        Study.save();
        render(true);
        toast(spanish ? "Nota borrada." : "Note deleted.", [[spanish ? "Deshacer" : "Undo", () => { Study.data.entries[id] = e; Study.save(); render(true); }]], 9000);
      });
      const actions = element("span", "notes-card-actions");
      actions.append(edit, drop);
      top.append(actions);
      card.append(top);
      const where = element("p", "notes-card-places", spanish ? "En: " : "On: ");
      // An entry that explains no grammar point has a page of its own, with its own name.
      const places = Object.entries(e.places || {}).filter(([, expression]) => expression !== e.title || /[\u3040-\u9fff]/.test(expression));
      places.forEach(([slug, expression], i) => {
        const link = element("a", "", expression);
        link.lang = "ja";
        link.href = pathOf(slug) + "#row=" + encodeURIComponent(id);
        where.append(i ? " · " : "", link);
      });
      if (places.length) card.append(where);
      foldable(card, e.note);
      list.append(card);
    }
    showMore(shown.length);
  }
  function renderGrammars() {
    const recent = (a, b) => (b[1].updated || 0) - (a[1].updated || 0);
    const name = ([key, i]) => i.expression || key;
    const order = {
      "": recent,
      alpha: (a, b) => name(a).localeCompare(name(b), "ja"),
      level: (a, b) => easiest(b[0]) - easiest(a[0]) || recent(a, b),
    }[sortSelect.value] || recent;
    const entries = Object.entries(Study.data.grammars).sort(order);
    const all = entries.map(([, i]) => i);
    const progress = entries.filter(([key, i]) => Study.inProgress(i, key)).length;
    summaryLine.textContent = `${all.filter(i => i.studied).length} ${t("studied")} · ` +
      `${progress} ${t("in progress")} · ${all.filter(i => i.later).length} ${t("to review")}`;
    const words = fold(query.value).split(" ").filter(Boolean);
    savedIds = filterIds(savedIds);
    const savedList = savedIds.map(id => SavedFilters.get(id));
    if (savedMenu) savedMenu.refresh();
    const shown = entries.filter(([key, i]) => (!filter || (filter === "progress" ? Study.inProgress(i, key) : i[filter])) &&
      (!level || levelsOf(key).includes(level)) &&
      words.every(word => fold([i.expression, i.summary].join(" ")).includes(word)) &&
      (!savedList.length || passesFilters(savedList, rule => grammarRuleMatches(rule, {key, levels: levelsOf(key), sources: sourcesOf.get(key) || [], text: [i.expression, i.summary].join(" ")}))));
    const keys = new Set(shown.map(([key]) => key));
    lastShown = [...keys];
    const asked = Questions.all().filter(q => keys.has(q.grammar));
    practiseShown.hidden = !asked.length;
    practiseShown.textContent = (spanish ? "▶ Practicar sus preguntas…" : "▶ Practise their questions…") + ` (${asked.length})`;
    practiseShown.title = spanish ? "Elige cuántas y cuáles de las preguntas de las gramáticas que se ven ahora" : "Choose how many and which questions of the grammar points shown now";
    practiseShown.onclick = () => practiseDialog(asked, {title: spanish ? "Práctica · Notas" : "Practice · Notes"});
    list.replaceChildren();
    if (!entries.length) { list.append(element("p", "notes-none", t("You have no notes or study marks yet. Open a grammar point and use Study mode (E) to write notes and mark it as studied or to review later."))); return; }
    if (!shown.length) { list.append(element("p", "notes-none", t("Nothing matches."))); return; }
    for (const [key, i] of shown.slice(0, notesShown)) {
      const card = element("article", "notes-card");
      const top = element("div", "notes-card-top");
      const name = element("a", "notes-card-title", i.expression || key);
      name.href = pathOf(key);
      name.lang = "ja";
      // From Notes everything opens in study mode, full screen (a new tab: the page as it is).
      name.addEventListener("click", event => { if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) studyHere(key); else notesTrail(key); });
      top.append(name);
      for (const value of levelsOf(key)) top.append(element("span", "level " + value.toLowerCase(), value));
      if (i.studied) top.append(element("span", "notes-badge studied", "✓ " + t("Studied")));
      else if (Study.inProgress(i, key)) top.append(element("span", "notes-badge progress", "◐ " + t("In progress")));
      if (i.later) top.append(element("span", "notes-badge", "🔖 " + t("Review later")));
      const open = element("a", "notes-card-open", t("Open →"));
      open.href = pathOf(key);
      open.title = spanish ? "Abrir en el modo estudio; al cerrarlo vuelves aquí" : "Open in study mode; closing it brings you back here";
      open.addEventListener("click", event => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        studyHere(key);
      });
      const drop = element("button", "notes-card-delete", "🗑");
      drop.type = "button";
      drop.title = spanish ? "Borrar el resumen y las marcas de esta gramática (las notas de sus entradas se quedan)" : "Delete the summary and marks of this grammar point (the notes on its entries stay)";
      drop.setAttribute("aria-label", drop.title);
      drop.addEventListener("click", () => {
        const kept = Study.data.grammars[key];
        delete Study.data.grammars[key];
        Study.save();
        render();
        toast((spanish ? "Resumen y marcas borrados: " : "Summary and marks deleted: ") + (i.expression || key),
              [[spanish ? "Deshacer" : "Undo", () => { Study.data.grammars[key] = kept; Study.save(); render(); }]], 9000);
      });
      const actions = element("span", "notes-card-actions");
      actions.append(open, drop);
      top.append(actions);
      card.append(top);
      if ((i.summary || "").trim()) foldable(card, i.summary);
      else card.append(element("p", "notes-card-empty", spanish ? "Sin resumen todavía: ábrela y escríbelo en el modo estudio (E)."
                                                                 : "No summary yet: open it and write one in study mode (E)."));
      // The notes on its entries, each a link to where it is.
      const noted = Study.notesOn(key);
      if (noted.length) {
        const row = element("p", "notes-card-places", spanish ? "Notas en: " : "Notes on: ");
        noted.forEach(([id, e], i) => { const link = element("a", "", `${e.title || e.label} (${e.label})`); link.href = Study.entryHref(id, e, true); row.append(i ? " · " : "", link); });
        card.append(row);
      }
      // Notes from when they were one per source, whose entry is no longer on the site.
      for (const [name, source] of Object.entries(i.sources || {})) if ((source.note || "").trim()) {
        const box = element("section", "notes-source");
        box.append(element("strong", "", source.label || name), renderMarkdown(source.note));
        card.append(box);
      }
      list.append(card);
    }
    showMore(shown.length);
  }
  function showMore(total) {
    if (total <= notesShown) return;
    const left = total - notesShown;
    const more = element("button", "quiz-secondary notes-more", spanish ? `Mostrar ${Math.min(PAGE, left)} más (quedan ${left} de ${total})`
                                                                       : `Show ${Math.min(PAGE, left)} more (${left} of ${total} left)`);
    more.type = "button";
    more.addEventListener("click", () => { notesShown += PAGE; const y = scrollY; render(true); scrollTo(0, y); });
    list.append(more);
  }
  // A note in its card: a long one is folded to a few lines.
  function foldable(card, text) {
    const body = element("div", "notes-card-body");
    const rendered = renderMarkdown(text);
    body.append(rendered);
    card.append(body);
    const unfold = element("button", "notes-card-more", spanish ? "Ver todo ▾" : "Show all ▾");
    unfold.type = "button";
    unfold.hidden = true;
    unfold.addEventListener("click", () => {
      const open = body.classList.toggle("open");
      unfold.textContent = open ? (spanish ? "Plegar ▴" : "Fold ▴") : (spanish ? "Ver todo ▾" : "Show all ▾");
      if (open) body.style.maxHeight = ""; else measure();
    });
    card.append(unfold);
    // Folded, the card still shows its first video, audio or YouTube player whole.
    const measure = () => {
      if (body.classList.contains("open")) return;
      body.style.maxHeight = "";
      body.style.removeProperty("--fold-solid");
      const player = body.querySelector("video, audio, .md-youtube-wrap");
      if (player) {
        const bottom = player.getBoundingClientRect().bottom - body.getBoundingClientRect().top + 30;
        if (bottom > body.clientHeight) body.style.maxHeight = Math.min(bottom, 640) + "px";
        body.style.setProperty("--fold-solid", Math.min(bottom - 26, 614) + "px");
      }
      const long = body.scrollHeight > body.clientHeight + 4;
      unfold.hidden = !long;
      body.classList.toggle("folded", long);
    };
    requestAnimationFrame(measure);
    Promise.resolve(rendered.media).then(() => requestAnimationFrame(measure)).catch(() => {});
    body.addEventListener("loadedmetadata", measure, true);
    for (const img of body.querySelectorAll("img")) img.addEventListener("load", measure, {once: true});
  }
  // Opening a grammar point in study mode, full screen; closing it brings you back here, and
  // "next grammar" goes through the notes of this list.
  function studyHere(key) {
    try {
      localStorage.setItem("bees-notes-open", "1");
      sessionStorage.setItem("bees-study-return", JSON.stringify({key, url: location.href, at: Date.now()}));
      sessionStorage.setItem("bees-notes-full-once", "1");
    } catch { /* ignore */ }
    notesTrail(key);
  }
  const notesTrail = key => Trail.set(lastShown.includes(key) ? lastShown : [key], spanish ? "Tus notas" : "Your notes", key);
  // The JSON export is the full copy (notes, questions, banks, exams, edits, pictures).
  exportMd.addEventListener("click", async () => {
    const images = {};
    // Only the pictures the notes use go into the Markdown file.
    for (const {ref} of Images.refs(JSON.stringify(Study.data).replace(/\\"/g, '"'))) {
      const id = ref.startsWith("img:") ? ref.slice(4) : "";
      if (!id || images[id]) continue;
      try { const data = await Images.dataUrl(ref); if (data) images[id] = data; } catch { /* ignore */ }
    }
    const inline = text => String(text).replace(/\(img:([\w-]+)\)/g, (all, id) => images[id] ? `(${images[id]})` : all);
    const parts = [`# ${t("Notes")}\n`];
    for (const [key, i] of Object.entries(Study.data.grammars)) {
      const marks = [i.studied ? "✓ " + t("Studied") : "", i.later ? "🔖 " + t("Review later") : ""].filter(Boolean).join(" · ");
      parts.push(`## ${i.expression || key}\n${marks ? `_${marks}_\n` : ""}`);
      if ((i.summary || "").trim()) parts.push(inline(i.summary.trim()) + "\n");
      for (const s of Object.values(i.sources || {})) if ((s.note || "").trim()) parts.push(`### ${s.label || ""}\n${inline(s.note.trim())}\n`);
    }
    const noted = Object.values(Study.data.entries).sort((a, b) => (a.label || "").localeCompare(b.label || ""));
    if (noted.length) parts.push(`# ${spanish ? "Notas por entrada" : "Notes by entry"}\n`);
    for (const e of noted) parts.push(`## ${e.title || ""} (${e.label || ""})\n_${Object.values(e.places || {}).join(" · ")}_\n\n${inline(e.note.trim())}\n`);
    saveFile(`shiori-notes-${today()}.md`, "text/markdown", parts.join("\n"));
  });
  query.addEventListener("input", () => render());
  addEventListener("storage", event => { if (event.key === STUDY_KEY) { Study.load(); render(); } });
  document.addEventListener("bees:data-changed", () => render());
  render();
}
