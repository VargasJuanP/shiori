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
  "Done": "Listo", "Open study mode: notes and progress by source": "Abrir el modo estudio: notas y progreso por fuente",
  "Source studied": "Fuente estudiada", "Close study mode": "Cerrar el modo estudio",
  "Mark this source as studied": "Marcar esta fuente como estudiada",
  "Write a note on this source": "Escribir una nota sobre esta fuente",
  "Summary": "Resumen", "Close notes": "Cerrar notas", "Saved": "Guardado", "Saving…": "Guardando…",
  "Your summary of this grammar, in your own words… (a picture by link: ![](https://…))": "Tu resumen de esta gramática, con tus palabras… (una imagen por enlace: ![](https://…))",
  "Your note on this source… (a picture by link: ![](https://…))": "Tu nota sobre esta fuente… (una imagen por enlace: ![](https://…))",
  "image": "imagen", "Image not found": "Imagen no encontrada", "This note is empty.": "Esta nota está vacía.",
  "Your notes by source": "Tus notas por fuente", "Show in the page": "Ver en la página", "Edit": "Editar",
  "No notes on the sources yet. Open a source from the tabs to write one.":
    "Aún no tienes notas por fuente. Elige una fuente en las pestañas para escribir una.",
  "Study": "Estudio", "All entries": "Todas", "Not studied": "Pendientes", "With notes": "Con notas",
  "Your progress": "Tu progreso", "studied": "estudiadas", "Total": "Total",
  "Search your notes…": "Buscar en tus notas…", "Export (JSON)": "Exportar (JSON)", "Import": "Importar",
  "Export as Markdown": "Exportar como Markdown",
  "You have no notes or study marks yet. Open a grammar point and use Notes, Studied or Review later.":
    "Todavía no tienes notas ni marcas. Abre un punto gramatical y usa Notas, Estudiada o Repasar luego.",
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
  "Source": "Fuente", "My notes": "Mis notas",
  "Sources": "Fuentes", "On screen": "En pantalla", "Filtered": "Filtradas", "Show": "Mostrar", "From the page": "Según la página", "From your study": "Según tu estudio",
  "Full screen": "Pantalla completa", "Back to the side": "Volver al lateral", "Go to the source": "Ir a la fuente",
  "Scroll the page to a source when you open its note": "Desplazar la página hasta la fuente al abrir su nota", "All": "Todas", "Studied (sources)": "Estudiadas",
  "No source on screen right now.": "Ninguna fuente en pantalla ahora.",
  "No source matches this filter.": "Ninguna fuente coincide con este filtro.",
  "No notes on the sources shown.": "No hay notas en las fuentes mostradas.",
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
  "In progress": "En progreso", "in progress": "en progreso", "By level": "Por nivel",
  "Only this level (click again for all)": "Solo este nivel (otro clic: todos)",
  "Last full copy": "Última copia completa", "You have not exported a full copy yet": "Aún no has exportado ninguna copia completa",
  "Protected: the browser will not clear your data on its own": "Protegidos: el navegador no borrará tus datos por su cuenta",
  "Protect my data": "Proteger mis datos",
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
  data: {v: 1, grammars: {}},
  load() {
    const data = Store.get(STUDY_KEY);
    this.data = data && data.grammars ? data : {v: 1, grammars: {}};
  },
  save() {
    for (const [key, item] of Object.entries(this.data.grammars)) if (this.empty(item)) delete this.data.grammars[key];
    return Store.set(STUDY_KEY, this.data);
  },
  empty(item) {
    return !item.studied && !item.later && !(item.summary || "").trim() &&
      Object.values(item.sources || {}).every(s => !s.studied && !(s.note || "").trim());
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
  hasNotes(item) {
    return !!item && (!!(item.summary || "").trim() || Object.values(item.sources || {}).some(s => (s.note || "").trim()));
  },
  // Started but not finished: not marked studied, with a note or a source marked studied.
  inProgress(item) {
    return !!item && !item.studied && (this.hasNotes(item) || Object.values(item.sources || {}).some(s => s.studied));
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

// --- Questions, banks, exam results and edits (all in this browser, shared by every edition) ---
const DAY = 864e5;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const QUESTIONS_KEY = "bees-questions";
const Questions = {
  data: {v: 1, questions: {}},
  load() {
    const data = Store.get(QUESTIONS_KEY);
    this.data = data && data.questions ? data : {v: 1, questions: {}};
    this.cache = null;
  },
  save() { this.cache = null; return Store.set(QUESTIONS_KEY, this.data); },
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

// A bank is yours: a name, a description, a colour, and the questions you put in it, in your
// order. A question can be in several banks, or in none.
const BANKS_KEY = "bees-banks";
const BANK_COLORS = ["#b7791f", "#2f7a48", "#3c6ea6", "#8a4fa3", "#b0402c", "#2b8a8a", "#6b6b6b", "#c2577a"];
const Banks = {
  data: {v: 1, banks: {}},
  load() {
    const data = Store.get(BANKS_KEY);
    this.data = data && data.banks ? data : {v: 1, banks: {}};
  },
  save() { return Store.set(BANKS_KEY, this.data); },
  all() { return Object.values(this.data.banks).sort((a, b) => (a.pos || 0) - (b.pos || 0) || (a.created || 0) - (b.created || 0)); },
  get(id) { return this.data.banks[id] || null; },
  create(name, description = "", color = "") {
    const banks = this.all();
    const bank = {id: newId(), name: name || "", description, color: color || BANK_COLORS[banks.length % BANK_COLORS.length], items: [],
                  created: Date.now(), updated: Date.now(), pos: banks.length ? Math.max(...banks.map(b => b.pos || 0)) + 1 : 0};
    this.data.banks[bank.id] = bank;
    this.save();
    return bank;
  },
  touch(bank) { bank.updated = Date.now(); },
  questions(bank) { return (bank.items || []).map(id => Questions.get(id)).filter(Boolean); },
  of(questionId) { return this.all().filter(bank => (bank.items || []).includes(questionId)); },
  add(bankId, ids) {
    const bank = this.get(bankId);
    if (!bank) return;
    for (const id of [].concat(ids)) if (!bank.items.includes(id)) bank.items.push(id);
    this.touch(bank);
    this.save();
  },
  take(bankId, ids) {
    const bank = this.get(bankId);
    if (!bank) return;
    const out = new Set([].concat(ids));
    bank.items = bank.items.filter(id => !out.has(id));
    this.touch(bank);
    this.save();
  },
  // Which banks a question is in: exactly `bankIds`.
  set(questionId, bankIds) {
    for (const bank of this.all()) {
      const has = bank.items.includes(questionId), want = bankIds.includes(bank.id);
      if (want && !has) { bank.items.push(questionId); this.touch(bank); }
      if (!want && has) { bank.items = bank.items.filter(id => id !== questionId); this.touch(bank); }
    }
    this.save();
  },
  forget(ids) {
    const out = new Set(ids);
    for (const bank of this.all()) if (bank.items.some(id => out.has(id))) { bank.items = bank.items.filter(id => !out.has(id)); this.touch(bank); }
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

// Finished exams, kept to look back at them.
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
  empty(page) { return ["rows", "added", "removed", "order", "sources"].every(part => !Object.keys(page[part] || {}).length); },
  save() {
    for (const [key, page] of Object.entries(this.data.pages)) if (this.empty(page)) delete this.data.pages[key];
    return Store.set(EDITS_KEY, this.data);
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
addEventListener("storage", event => {
  const store = {[QUESTIONS_KEY]: Questions, [BANKS_KEY]: Banks, [RESULTS_KEY]: Results, [EDITS_KEY]: Edits}[event.key];
  if (store) { store.load(); document.dispatchEvent(new Event("bees:data-changed")); }
});

// Some forms became spellings of another entry (ながらにして of ながら): one grammar point,
// one set of marks, notes, questions and edits. What was kept under the old entry moves to
// the new one, once per browser, and again after importing an older copy.
const MOVED_VERSION = 1;
const MovedKeys = {
  map: null,
  async load() {
    if (!this.map) {
      const response = await fetch(`${root}assets/moved-keys.json?v=${MOVED_VERSION}`);
      if (!response.ok) throw new Error("moved-keys");
      this.map = (await response.json()).keys || {};
    }
    return this.map;
  },
  hasData() {
    return Object.keys(Study.data.grammars).length || Object.keys(Questions.data.questions).length ||
      Object.keys(Edits.data.pages).length || Results.data.sessions.length;
  },
  // Joins two texts without repeating one that is the same.
  join(a, b) { a = (a || "").trim(); b = (b || "").trim(); return a && b && a !== b ? `${a}\n\n${b}` : a || b; },
  apply(map) {
    let moved = 0;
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
        else for (const part of ["rows", "added", "removed", "order", "sources"]) {
          into[part] ||= {};
          for (const [id, value] of Object.entries(page[part] || {})) if (!(id in into[part])) into[part][id] = value;
        }
        delete Edits.data.pages[`${edition}:${old}`];
        moved++;
      }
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
    if (moved) { Study.save(); Questions.save(); Edits.save(); Results.save(); }
    return moved;
  },
  async run() {
    try { return this.apply(await this.load()); } catch { return 0; }
  },
};
if ((Store.get("bees-keys-moved") || 0) < MOVED_VERSION) {
  if (!MovedKeys.hasData()) Store.set("bees-keys-moved", MOVED_VERSION, true);
  else MovedKeys.load().then(map => {
    const moved = MovedKeys.apply(map);
    Store.set("bees-keys-moved", MOVED_VERSION, true);
    if (moved) location.reload();  // the page was drawn with the old entries
  }).catch(() => { /* offline: tried again next time */ });
}

// Only harmless markup is kept from an edited explanation (or from an imported copy).
const CLEAN_TAGS = new Set(["P", "BR", "DIV", "SPAN", "RUBY", "RT", "RP", "STRONG", "B", "EM", "I", "U", "S", "STRIKE", "DEL", "MARK",
  "SUB", "SUP", "SMALL", "UL", "OL", "LI", "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TD", "TH", "H3", "H4", "H5", "DETAILS",
  "SUMMARY", "FIGURE", "FIGCAPTION", "IMG", "A", "BLOCKQUOTE", "CODE", "PICTURE", "SOURCE"]);
const CLEAN_DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "svg", "MATH", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT"]);
const CLEAN_ATTRIBUTES = {"*": ["class", "lang"], A: ["href"], IMG: ["src", "srcset", "sizes", "alt", "width", "height", "loading", "decoding"],
                          SOURCE: ["srcset", "type", "media", "sizes"], TD: ["colspan", "rowspan"], TH: ["colspan", "rowspan"], DETAILS: ["open"]};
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
        if (!/^https?:\/\//i.test(child.getAttribute("href") || "")) child.removeAttribute("href");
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
  for (const [name, source] of Object.entries(page.sources || {})) if (!section(name) && (!source.builtin || placedFrom(name))) addOwnSource(name, source);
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

// A full copy: notes and marks, questions and banks, exams and their results, edits and pictures.
// The notes stay at the top level ("grammars"), as in the first notes exports.
const Backup = {
  async collect() {
    const images = {};
    for (const id of Images.used()) {
      try { const data = await Images.dataUrl("img:" + id); if (data) images[id] = data; } catch { /* ignore */ }
    }
    return {app: "shiori", v: 3, exported: new Date().toISOString(), grammars: Study.data.grammars,
            questions: Questions.data.questions, banks: Banks.data.banks, results: Results.data.sessions,
            edits: Edits.data.pages, exams: (Store.get("bees-exams") || {exams: {}}).exams, images};
  },
  async download() {
    saveFile(`shiori-${today()}.json`, "application/json", JSON.stringify(await this.collect(), null, 1));
    Store.set("bees-last-backup", String(Date.now()), true);
    toast("✓ " + t("Copy saved"), [], 2500);
  },
  // Adds what is new and keeps, of anything in both, the version changed last.
  async restore(data) {
    if (!data || typeof data !== "object" || (typeof data.grammars !== "object" && typeof data.questions !== "object")) throw new Error("format");
    const counts = {grammars: [0, 0], questions: [0, 0], banks: [0, 0], results: 0, edits: 0, images: 0};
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
    counts.questions = merge(Questions.data.questions, data.questions, q => q.updated || 0);
    counts.banks = merge(Banks.data.banks, data.banks, b => b.updated || 0);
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
    }
    if (data.exams && typeof data.exams === "object") {
      const exams = Store.get("bees-exams") || {v: 1, exams: {}};
      for (const [id, exam] of Object.entries(data.exams)) if (exam && !exams.exams[id]) exams.exams[id] = exam;
      Store.set("bees-exams", exams);
    }
    Study.save(); Questions.save(); Banks.save(); Results.save(); Edits.save();
    await MovedKeys.run();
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

// A note shown as Markdown: paragraphs, # headings, - and 1. lists, > quotes, **bold**,
// *italic*, `code`, [links](https://…) and ![pictures](img:…|https://…). Text is escaped
// first; only web and stored-picture addresses become links or images.
function renderMarkdown(text) {
  const box = element("div", "note-rendered");
  const esc = value => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const inline = value => esc(value)
    .replace(/!\[([^\]]*)\]\((img:[\w-]+|https?:\/\/[^)\s]+)\)/g, '<img data-ref="$2" alt="$1">')
    .replace(/\{([^{}|]+)\|([^{}]+)\}/g, "<ruby>$1<rp>(</rp><rt>$2</rt><rp>)</rp></ruby>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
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
  node.preload = "metadata";
  node.src = src;
  if (kind === "video") node.playsInline = true;
  if (label) node.setAttribute("aria-label", label);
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
  if (want === "progress") return Study.inProgress(item);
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
  card.append(element("p", "card-meaning", record.summary), footer);
  studyMarks(card, record.path);
  return card;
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
  if (!["level", "source", "study", "sort"].some(name => params.has(name))) {
    try {
      const saved = new URLSearchParams(localStorage.getItem(FILTERS_KEY) || "");
      for (const [name, value] of saved) params.set(name, value);
    } catch { /* ignore */ }
  }
  let level = params.get("level") || "";
  let records = null;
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
  source.closest("label").after(studyLabel);
  if ([...studyFilter.options].some(option => option.value === params.get("study"))) studyFilter.value = params.get("study");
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
  studyLabel.after(sortLabel);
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
  search.value = params.get("q") || "";
  if ([...source.options].some(option => option.value === params.get("source"))) source.value = params.get("source");
  if (!buttons.some(button => button.dataset.level === level)) level = "";

  function render(reset = true) {
    if (!records) return;
    if (reset) shown = 36;
    const words = fold(search.value).split(" ").filter(Boolean);
    matches = records.filter(record => (!level || record.levels.includes(level)) &&
      (!source.value || record.sources.includes(source.value)) && studyMatch(record) &&
      words.every(word => record.search.includes(word)));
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
  const KEY = "bees-hidden-sources";
  const chips = [...picker.querySelectorAll(".source-chip")];
  const onPage = chips.map(chip => chip.dataset.source);
  const sections = new Map([...document.querySelectorAll(".source-section[data-source]")]
    .map(section => [section.dataset.source, section]));
  const status = picker.querySelector(".picker-status");
  const count = picker.querySelector(".picker-count");
  let hidden;
  try { hidden = new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { hidden = new Set(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...hidden])); } catch { /* private mode */ } };
  let note = "";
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

// "L" switches between the English and Spanish editions of the same page
// (from the original edition it opens the Spanish one). Every grammar page,
// the library and the About page exist in both; the sources page lives at the
// original edition's address in English.
function otherEdition() {
  const root = new URL(document.body.dataset.root || "./", location.href);
  if (!location.href.startsWith(root.href)) return null;
  const rest = location.pathname.slice(root.pathname.length);
  let target;
  if (rest.startsWith("es/")) target = "en/" + rest.slice(3);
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
  if (!place || place.path !== location.pathname || location.hash) return;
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

// "#row=<id>" (from a source's list) opens a page at one explanation and marks it for a moment.
(function jumpToRow() {
  const match = location.hash.match(/^#row=(.+)$/);
  if (!match) return;
  const id = decodeURIComponent(match[1]);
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
    entry: ["bees-hidden-sources", "bees-entry-levels"],
    study: ["bees-notes-filter", "bees-notes-jump", "bees-notes-full", "bees-notes-open"],
    view: ["bees-hide-furigana", "bees-dark"],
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
    notes: {keys: ["bees-study"], count: async () => Object.keys(stored("bees-study").grammars || {}).length, unit: say("grammar points", "gramáticas")},
    questions: {keys: ["bees-questions", "bees-banks", "bees-quiz-filter"], count: async () => Object.keys(stored("bees-questions").questions || {}).length, unit: say("questions", "preguntas")},
    exams: {keys: ["bees-exams", "bees-results", "bees-exam-progress", "bees-exam-draft"],
            count: async () => Object.keys(stored("bees-exams").exams || {}).length + (stored("bees-results").sessions || []).length, unit: say("exams and results", "exámenes y resultados")},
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

const editionKeyHint = spanish ? "Atajo: tecla L (español ⇄ inglés)" : "Shortcut: L (English ⇄ Spanish)";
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
async function goToGrammar(delta) {
  let list;
  try { list = await libraryOrder(); } catch { return; }
  const key = entryPage.dataset.studyKey;
  let at = list.findIndex(r => slugOf(r.path) === key);
  if (at < 0) { list = libraryRecords; at = list.findIndex(r => slugOf(r.path) === key); }
  const target = at < 0 ? null : list[at + delta];
  if (!target) { toast(t(delta > 0 ? "This is the last grammar of the library with its filters." : "This is the first grammar of the library with its filters."), [], 3500); return; }
  location.href = root + target.path;
}
function goToSource(delta) {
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
  pager.append(previous, next);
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
  const notesButton = button("study-toggle notes", "✎ " + t("Study mode"), t("Open study mode: notes and progress by source"));
  // The page shows only "Study mode"; the grammar's own marks sit in its Summary tab.
  bar.append(notesButton);
  (document.querySelector(".entry-meta") || studyPage.querySelector("h1")).after(bar);

  // Two quiet icons in every source heading: studied, note.
  for (const s of sections) {
    const tools = element("div", "study-tools");
    s.check = button("study-icon check", "✓", t("Mark this source as studied"));
    s.pen = button("study-icon pen", "✎", t("Write a note on this source"));
    tools.append(s.check, s.pen);
    const heading = s.section.querySelector(".source-heading");
    heading.append(tools);
    s.check.addEventListener("click", () => toggleSource(s));
    s.pen.addEventListener("click", () => openPanel(s.name));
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
  notesButton.addEventListener("click", () => panel.hidden ? openPanel(current || "") : closePanel());
  // Shortcut: E opens or closes study mode (not while typing).
  notesButton.title += " — " + t("Shortcut: E");
  document.addEventListener("keydown", event => {
    if (event.key.toLowerCase() !== "e" || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const active = document.activeElement;
    if (active && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable)) return;
    event.preventDefault();
    if (panel.hidden) openPanel(current || "");
    else { closePanel(); notesButton.focus(); }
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
  let current = "";  // "" is the summary, otherwise a source name

  function tab(name, text) {
    const node = button("notes-tab", text);
    node.setAttribute("role", "tab");
    node.dataset.name = name;
    node.addEventListener("click", () => { saveNow(); jumpedAt = Date.now(); select(name, jump.checked); });
    return node;
  }
  tabs.append(tab("", t("Summary")), ...sections.map(s => {
    const node = tab(s.name, s.number ? `${s.number} ${s.label}` : s.label);
    node.title = s.label;
    s.tab = node;
    return node;
  }), tabsEmpty);

  // A source is "on screen" when part of it shows above the panel (the panel covers the
  // bottom of a narrow screen).
  let onScreen = new Set();
  let reading = "";       // the source across the reading line
  let followed = "";      // the reading source the note last followed (or was chosen at)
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
    for (const s of sections) {
      const rect = s.section.getBoundingClientRect();
      if (rect.bottom > 60 && rect.top < bottom - 40) seen.add(s.name);
      if (rect.height && rect.top <= line && rect.bottom > line) reading = s.name;
    }
    const changed = seen.size !== onScreen.size || [...seen].some(name => !onScreen.has(name));
    onScreen = seen;
    return changed;
  }
  function shown(s) {
    const source = (item() || {sources: {}}).sources[s.name] || {};
    switch (filter.value) {
      case "screen": return isFull() || onScreen.has(s.name);  // full screen hides the page: list all
      case "filtered": return !s.section.hidden && !s.section.classList.contains("level-off");
      case "pending": return !source.studied;
      case "studied": return !!source.studied;
      case "notes": return !!(source.note || "").trim();
      default: return true;
    }
  }
  function applyFilter() {
    let count = 0;
    for (const s of sections) {
      const visible = shown(s) || (s.name === current && !panel.hidden);
      s.tab.hidden = !visible;
      if (visible) count++;
    }
    tabsEmpty.textContent = count ? "" : t(filter.value === "screen" ? "No source on screen right now." : "No source matches this filter.");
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

  function noteOf(name) {
    const c = item();
    if (!c) return "";
    return name ? ((c.sources[name] || {}).note || "") : (c.summary || "");
  }
  // A locked note cannot be edited until it is unlocked.
  function isLocked(name) {
    const c = item();
    if (!c) return false;
    return name ? !!(c.sources[name] || {}).locked : !!c.summaryLocked;
  }
  function lockButton(name) {
    const node = button("notes-lock", "");
    node.addEventListener("click", () => {
      saveNow();
      const c = Study.edit(key, expression);
      if (name) { const source = Study.source(c, name, (sections.find(x => x.name === name) || {}).label); source.locked = !source.locked; }
      else c.summaryLocked = !c.summaryLocked;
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
    const s = sections.find(x => x.name === name);
    area.placeholder = t(name ? "Your note on this source… (a picture by link: ![](https://…))" : "Your summary of this grammar, in your own words… (a picture by link: ![](https://…))");
    context.replaceChildren();
    if (s) {
      const link = button("notes-link", "↥ " + t("Show in the page"));
      link.addEventListener("click", () => goTo(s));
      const done = button("notes-done", "✓ " + t("Source studied"), t("Mark this source as studied"));
      done.addEventListener("click", () => toggleSource(s));
      const label = element("span", "notes-ctx-source", `${t("Source")}: ${s.label}`);
      context.append(label, done, lockButton(name), link);
      if (scroll && !isFull()) goTo(s);  // a source the filters hide is shown first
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
  // With the summary open, your source notes are listed below it, to write from them.
  function renderOthers() {
    others.replaceChildren();
    others.hidden = current !== "";
    if (current !== "") return;
    others.append(element("h4", "", t("Your notes by source")));
    const all = sections.filter(s => noteOf(s.name).trim());
    const written = all.filter(shown);
    if (!written.length) {
      others.append(element("p", "notes-none", t(all.length ? "No notes on the sources shown." : "No notes on the sources yet. Open a source from the tabs to write one.")));
      return;
    }
    for (const s of written) {
      const card = element("div", "notes-other");
      const top = element("div", "notes-other-top");
      top.append(element("strong", "", s.label));
      const go = button("notes-link", "↥", t("Show in the page"));
      go.addEventListener("click", () => goTo(s));
      const edit = button("notes-link", t("Edit"));
      edit.addEventListener("click", () => { saveNow(); jumpedAt = Date.now(); select(s.name, jump.checked); });
      const copy = button("notes-link", "⧉", t("Copy this note"));
      copy.addEventListener("click", () => copyText(noteOf(s.name).trim(), copy, "⧉"));
      top.append(go, copy, edit);
      card.append(top, renderMarkdown(noteOf(s.name)));
      others.append(card);
    }
  }
  let timer = 0;
  function saveNow() {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    const c = Study.edit(key, expression);
    if (current) Study.source(c, current, (sections.find(s => s.name === current) || {}).label).note = area.value;
    else c.summary = area.value;
    Study.save(); refresh(false);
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
    try { localStorage.removeItem("bees-notes-open"); } catch { /* ignore */ }
    refresh(false);
  }
  close.addEventListener("click", closePanel);
  // Only one side panel at a time: opening the questions closes the notes.
  document.addEventListener("bees:panel", event => { if (event.detail !== "notes" && !panel.hidden) closePanel(); });
  // Escape: out of full screen first, then closes (wherever the focus is).
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || panel.hidden) return;
    if (isFull()) setFull(false);
    else { closePanel(); notesButton.focus(); }
  });

  function isFull() { return panel.classList.contains("full"); }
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
    try { on ? localStorage.setItem("bees-notes-full", "1") : localStorage.removeItem("bees-notes-full"); } catch { /* ignore */ }
    layout();
    measure(); applyFilter();
  }
  expand.addEventListener("click", () => setFull(!isFull()));
  // "Show in the page" from full screen goes back to the side first.
  // "Show in the page": a source the filters hide is shown alone (and every level), then
  // the page goes to it; a visible one is simply scrolled to.
  function goTo(s) {
    const scroll = () => s.section.scrollIntoView({behavior: "smooth", block: "start"});
    let moved = false;
    if (s.section.hidden) { document.dispatchEvent(new CustomEvent("bees:only-source", {detail: s.name})); moved = true; }
    if (s.section.classList.contains("level-off")) { document.dispatchEvent(new Event("bees:clear-levels")); moved = true; }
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
    const s = sections.find(x => x.name === current);
    if (!s) return;
    const copy = s.section.cloneNode(true);
    copy.hidden = false;
    copy.classList.remove("source-section", "level-off", "studied");
    copy.classList.add("notes-ref-section");
    for (const node of copy.querySelectorAll(".study-tools")) node.remove();
    for (const node of [copy, ...copy.querySelectorAll("[id]")]) node.removeAttribute("id");
    ref.append(copy);
    ref.scrollTop = 0;
  }

  function refresh(reloadArea = true) {
    const c = item() || {sources: {}};
    studied.setAttribute("aria-pressed", String(!!c.studied));
    later.setAttribute("aria-pressed", String(!!c.later));
    notesButton.setAttribute("aria-pressed", String(!panel.hidden));
    notesButton.classList.toggle("has-notes", Study.hasNotes(item()));
    for (const s of sections) {
      const source = c.sources[s.name] || {};
      s.check.setAttribute("aria-pressed", String(!!source.studied));
      s.section.classList.toggle("studied", !!source.studied);
      s.pen.classList.toggle("has-note", !!(source.note || "").trim());
      s.pen.setAttribute("aria-pressed", String(!panel.hidden && current === s.name));
    }
    showLock();
    const done = context.querySelector(".notes-done");
    if (done) done.setAttribute("aria-pressed", String(!!(c.sources[current] || {}).studied));
    for (const node of tabs.children) {
      const name = node.dataset.name;
      if (name === undefined) continue;
      node.classList.toggle("has-note", !!noteOf(name).trim());
      node.classList.toggle("studied", !!name && !!(c.sources[name] || {}).studied);
    }
    if (!panel.hidden) applyFilter();
    if (reloadArea && !panel.hidden && document.activeElement !== area) area.value = noteOf(current);
  }
  // Another tab of this site changed the notes.
  addEventListener("storage", event => { if (event.key === STUDY_KEY) { Study.load(); refresh(); } });
  try { if (localStorage.getItem("bees-notes-full")) { panel.classList.add("full"); expand.textContent = "⤡"; expand.title = t("Back to the side"); screenMode(); } } catch { /* ignore */ }
  refresh();
  // The panel stays open from one grammar to the next.
  if (localStorage.getItem("bees-notes-open")) {
    let tabName = "";
    try { const last = JSON.parse(sessionStorage.getItem("bees-notes-tab") || "null"); if (last && last.key === key) tabName = last.name; } catch { /* ignore */ }
    openPanel(sections.some(s => s.name === tabName) ? tabName : "");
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
  if (Study.hasNotes(item)) marks.append(Object.assign(element("span", "mark-notes", "✎"), {title: t("With notes")}));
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
  const exportJson = element("button", "notes-action", t("Export a full copy"));
  const exportMd = element("button", "notes-action", t("Export as Markdown"));
  const importLabel = element("label", "notes-action", t("Import a copy"));
  importLabel.title = t("A Shiori copy: what is new is added; of anything in both, the version changed last is kept");
  exportMd.title = t("Markdown: your notes only, to read or print");
  const importInput = element("input");
  importInput.type = "file";
  importInput.accept = "application/json,.json";
  importInput.hidden = true;
  importLabel.append(importInput);
  toolbar.append(query, exportJson, exportMd, importLabel);
  const summaryLine = element("p", "notes-summary");
  const safety = element("p", "notes-safety");
  const list = element("div", "notes-list");
  const message = element("p", "notes-message");
  message.setAttribute("aria-live", "polite");
  notesPage.append(toolbar, filterBox, summaryLine, safety, message, list);
  // Filters: your study mark, a JLPT level, and the order.
  const saved = Store.get("bees-notes-view") || {};
  let filter = ["", "progress", "studied", "later"].includes(saved.filter) ? saved.filter : "";
  let level = JLPT.includes(saved.level) ? saved.level : "";
  const remember = () => Store.set("bees-notes-view", {filter, level, sort: sortSelect.value}, true);
  const marks = element("div", "notes-filter-group");
  for (const [value, label] of [["", "All entries"], ["progress", "In progress"], ["studied", "Studied"], ["later", "Review later"]]) {
    const node = element("button", "pick", value === "studied" && spanish ? "Estudiadas" : t(label));
    node.type = "button";
    node.dataset.filter = value;
    node.addEventListener("click", () => { filter = value; remember(); render(); });
    marks.append(node);
  }
  const levels = element("div", "notes-filter-group");
  for (const value of JLPT) {
    const node = element("button", "pick level-pick", value);
    node.type = "button";
    node.dataset.level = value;
    node.title = t("Only this level (click again for all)");
    node.addEventListener("click", () => { level = level === value ? "" : value; remember(); render(); });
    levels.append(node);
  }
  const sortSelect = element("select");
  for (const [value, label] of [["", "Recent activity"], ["alpha", "Alphabetical"], ["level", "By level"]]) {
    const option = element("option", "", t(label));
    option.value = value;
    sortSelect.append(option);
  }
  if ([...sortSelect.options].some(option => option.value === saved.sort)) sortSelect.value = saved.sort;
  sortSelect.addEventListener("change", () => { remember(); render(); });
  const sortLabel = element("label", "notes-sort", t("Order") + " ");
  sortLabel.append(sortSelect);
  filterBox.append(marks, levels, sortLabel);
  // The levels of each grammar point come from the search index.
  let levelOf = null;
  fetch(root + edition + "search.json").then(response => response.ok ? response.json() : [])
    .then(records => { levelOf = new Map(records.map(record => [slugOf(record.path), record.levels || []])); render(); })
    .catch(() => { levelOf = new Map(); });
  const levelsOf = key => (levelOf && levelOf.get(key)) || [];
  const easiest = key => Math.max(-1, ...levelsOf(key).map(l => Number(l.slice(1))));
  const pathOf = key => root + edition + "grammar/" + key + "/";
  // When you last exported a copy, and whether the browser may clear the data on its own.
  async function showSafety() {
    const last = Store.get("bees-last-backup", 0);
    safety.replaceChildren(element("span", "", last ? `${t("Last full copy")}: ${when(Number(last))}` : t("You have not exported a full copy yet")));
    const persisted = await Persist.persisted();
    if (persisted === null) return;
    if (persisted) {
      safety.append(element("span", "notes-safe", " · 🔒 " + t("Protected: the browser will not clear your data on its own")));
      return;
    }
    const protect = element("button", "notes-protect", t("Protect my data"));
    protect.type = "button";
    protect.title = t("Ask the browser not to clear this site's data when it needs space");
    protect.addEventListener("click", async () => {
      const ok = await Persist.persist(true);
      message.textContent = ok ? t("Done: the browser will keep your data.") : t("The browser did not allow it. Export a copy now and then to be safe.");
      showSafety();
    });
    safety.append(" · ", protect);
  }
  showSafety();

  function render() {
    const recent = (a, b) => (b[1].updated || 0) - (a[1].updated || 0);
    const name = ([key, i]) => i.expression || key;
    const order = {
      "": recent,
      alpha: (a, b) => name(a).localeCompare(name(b), "ja"),
      level: (a, b) => easiest(b[0]) - easiest(a[0]) || recent(a, b),
    }[sortSelect.value] || recent;
    const entries = Object.entries(Study.data.grammars).sort(order);
    const all = entries.map(([, i]) => i);
    summaryLine.textContent = `${all.filter(i => i.studied).length} ${t("studied")} · ` +
      `${all.filter(i => Study.inProgress(i)).length} ${t("in progress")} · ${all.filter(i => i.later).length} ${t("to review")}`;
    for (const node of marks.children) node.setAttribute("aria-pressed", String(node.dataset.filter === filter));
    for (const node of levels.children) node.setAttribute("aria-pressed", String(node.dataset.level === level));
    const words = fold(query.value).split(" ").filter(Boolean);
    const shown = entries.filter(([key, i]) => (!filter || (filter === "progress" ? Study.inProgress(i) : i[filter])) &&
      (!level || levelsOf(key).includes(level)) &&
      words.every(word => fold([i.expression, i.summary].join(" ")).includes(word)));
    list.replaceChildren();
    if (!entries.length) { list.append(element("p", "notes-none", t("You have no notes or study marks yet. Open a grammar point and use Notes, Studied or Review later."))); return; }
    if (!shown.length) { list.append(element("p", "notes-none", t("Nothing matches."))); return; }
    for (const [key, i] of shown) {
      const card = element("article", "notes-card");
      const top = element("div", "notes-card-top");
      const name = element("a", "notes-card-title", i.expression || key);
      name.href = pathOf(key);
      name.lang = "ja";
      top.append(name);
      for (const value of levelsOf(key)) top.append(element("span", "level " + value.toLowerCase(), value));
      if (i.studied) top.append(element("span", "notes-badge studied", "✓ " + t("Studied")));
      else if (Study.inProgress(i)) top.append(element("span", "notes-badge progress", "◐ " + t("In progress")));
      if (i.later) top.append(element("span", "notes-badge", "🔖 " + t("Review later")));
      const open = element("a", "notes-card-open", t("Open →"));
      open.href = pathOf(key);
      const drop = element("button", "notes-card-delete", "🗑");
      drop.type = "button";
      drop.title = t("Delete the notes and marks of this grammar point");
      drop.setAttribute("aria-label", drop.title);
      drop.addEventListener("click", () => {
        if (!confirm(`${t("Delete your notes and study marks on")} ${i.expression || key}? ${t("This cannot be undone.")}`)) return;
        delete Study.data.grammars[key];
        Study.save();
        render();
      });
      top.append(open, drop);
      card.append(top);
      if ((i.summary || "").trim()) card.append(renderMarkdown(i.summary));
      list.append(card);
    }
  }
  // The JSON export is the full copy (notes, questions, banks, exams, edits, pictures).
  exportJson.title = t("Everything: notes, questions, banks, exams, edits and pictures");
  exportJson.addEventListener("click", () => Backup.download());
  exportMd.addEventListener("click", async () => {
    const images = {};
    // Only the pictures the notes use go into the Markdown file.
    for (const {ref} of Images.refs(JSON.stringify(Study.data).replace(/\\"/g, '"'))) {
      const id = ref.startsWith("img:") ? ref.slice(4) : "";
      if (!id || images[id]) continue;
      try { const data = await Images.dataUrl(ref); if (data) images[id] = data; } catch { /* ignore */ }
    }
    const inline = text => String(text).replace(/\(img:([\w-]+)\)/g, (all, id) => images[id] ? `(${images[id]})` : all);
    const parts = [`# ${t("My notes")}\n`];
    for (const [key, i] of Object.entries(Study.data.grammars)) {
      const marks = [i.studied ? "✓ " + t("Studied") : "", i.later ? "🔖 " + t("Review later") : ""].filter(Boolean).join(" · ");
      parts.push(`## ${i.expression || key}\n${marks ? `_${marks}_\n` : ""}`);
      if ((i.summary || "").trim()) parts.push(inline(i.summary.trim()) + "\n");
      for (const s of Object.values(i.sources || {})) if ((s.note || "").trim()) parts.push(`### ${s.label || ""}\n${inline(s.note.trim())}\n`);
    }
    saveFile(`shiori-notes-${today()}.md`, "text/markdown", parts.join("\n"));
  });
  importInput.addEventListener("change", async () => {
    const file = importInput.files[0];
    importInput.value = "";
    if (!file) return;
    try {
      const counts = await Backup.restore(JSON.parse(await file.text()));
      message.textContent = `${t("Imported")}: ${counts.grammars[0]} ${t("new")}, ${counts.grammars[1]} ${t("updated")}` +
        (counts.questions[0] + counts.questions[1] ? ` · ${counts.questions[0] + counts.questions[1]} ${t("questions")}` : "") +
        (counts.banks[0] + counts.banks[1] ? ` · ${counts.banks[0] + counts.banks[1]} ${t("banks")}` : "") +
        (counts.edits ? ` · ${counts.edits} ${t("edits")}` : "") + ".";
      render();
    } catch { message.textContent = t("This file is not a notes export."); }
  });
  query.addEventListener("input", render);
  addEventListener("storage", event => { if (event.key === STUDY_KEY) { Study.load(); render(); } });
  render();
}
