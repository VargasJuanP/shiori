"use strict";
// Questions, banks and exams: the grammar page's questions mode (Q), the question runner
// (practice and exams) and the Practice page. Everything is kept in this browser. Builds on
// site.js, loaded first (element, t, Study, Questions, Banks, Results, Images, Store, toast,
// saveFile, renderMarkdown, fold, typing, when, slugOf, ...).

const L = (en, es) => (spanish ? es : en);
const TYPES = {
  choice: {icon: "◉", name: L("Multiple choice", "Opción múltiple"), help: L("One or several correct options.", "Una o varias opciones correctas.")},
  truefalse: {icon: "◐", name: L("True or false", "Verdadero o falso"), help: L("A statement to judge.", "Una afirmación para juzgar.")},
  cloze: {icon: "▭", name: L("Fill in the blanks", "Completar huecos"), help: L("A sentence with gaps to type or pick.", "Una frase con huecos para escribir o elegir.")},
  short: {icon: "⌨", name: L("Short answer", "Respuesta corta"), help: L("A typed answer, checked against those you accept.", "Una respuesta escrita, comparada con las que aceptes.")},
  order: {icon: "⇅", name: L("Put in order", "Ordenar"), help: L("Rebuild a sentence from its pieces.", "Reconstruir una frase con sus fragmentos.")},
  match: {icon: "⇄", name: L("Match pairs", "Relacionar"), help: L("Join each item with its partner.", "Unir cada elemento con su pareja.")},
  card: {icon: "▣", name: L("Flashcard", "Tarjeta"), help: L("Front and back; you judge your own answer.", "Anverso y reverso; tú evalúas tu respuesta.")},
  star: {icon: "★", name: L("Sentence building ★", "Frase con ★"), help: L("JLPT style: four pieces make the sentence; choose the one that goes in ★.", "Estilo JLPT: cuatro fragmentos forman la frase; elige el que va en ★.")},
};
// The sentence of a ★ question: blanks (one of them ★), or with its pieces in place.
function starSentence(q, filled = false) {
  const blanks = (q.pieces || []).map((piece, i) => (filled ? plain(piece) : i === q.star ? "＿★＿" : "＿＿"));
  return [plain(q.before), blanks.join(filled ? "" : " "), plain(q.after)].filter(Boolean).join(filled ? "" : " ");
}
const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
const grammarUrl = key => `${root}${edition}grammar/${key}/`;

// --- small helpers ---------------------------------------------------------------------
function btn(className, text, title, iconOnly = false) {
  const node = element("button", className, text);
  node.type = "button";
  if (title) node.title = title;
  if (title && iconOnly) node.setAttribute("aria-label", title);
  return node;
}
// Questions on the same shared material (or the same reading text) stay together, in their order (as in the JLPT).
const textKey = q => (q.material && Materials.get(q.material) ? "m:" + q.material : "") || (q.passage || "").trim();
function groupTexts(list) {
  const groups = new Map();
  list.forEach((q, i) => { const key = textKey(q) || "#" + i; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(q); });
  return [...groups.values()].flat();
}
function shuffleKeepingTexts(list) {
  const groups = new Map();
  list.forEach((q, i) => { const key = textKey(q) || "#" + i; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(q); });
  return shuffle([...groups.values()]).flat();
}
// The first `count` questions, without cutting a reading text's questions in two.
function takeKeepingTexts(list, count) {
  const out = [];
  for (let i = 0; i < list.length && out.length < count; i++) {
    const key = textKey(list[i]);
    out.push(list[i]);
    while (key && i + 1 < list.length && textKey(list[i + 1]) === key) out.push(list[++i]);
  }
  return out;
}
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Answers are compared without caring about width, case, spaces or a final full stop.
const norm = text => String(text ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().replace(/[。.!！?？、,]+$/u, "").toLowerCase();
// A question's tolerance for typed answers: "normal" (above), "loose" (no spaces or punctuation
// at all, and hiragana = katakana) or "exact" (only the spaces around are ignored).
const TOLERANCES = {
  normal: L("Normal: width, case, spaces and a final full stop do not matter", "Normal: no importan el ancho, las mayúsculas, los espacios ni el punto final"),
  loose: L("Lenient: also any punctuation or space, and hiragana = katakana", "Flexible: tampoco importan la puntuación, los espacios ni hiragana/katakana"),
  exact: L("Exact: it must be written exactly the same", "Exacta: tiene que escribirse exactamente igual"),
};
const answerKey = (text, mode = "normal") => {
  if (mode === "exact") return String(text ?? "").trim();
  if (mode !== "loose") return norm(text);
  return norm(text).replace(/[\s\p{P}\p{S}]/gu, "").replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
};
const sameAnswer = (a, b, mode) => answerKey(a, mode) === answerKey(b, mode);
// Furigana is written {漢字|かんじ}; in plain text only the kanji stay.
const RUBY = /\{([^{}|]+)\|([^{}]+)\}/g;
const plain = text => String(text || "").replace(PITCH, "$1 [$2]").replace(RUBY, "$1").replace(/\+\+([^+]+)\+\+/g, "$1").replace(/!\[[^\]]*\]\([^)]*\)/g, "🖼").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
  .replace(/[#>*`_]/g, "").replace(/\s+/g, " ").trim();
// Text with {漢字|かんじ} furigana and {はし:2} pitch accent, as nodes (for blanks' sentences, pieces and pairs).
function rubyText(text) {
  const out = document.createDocumentFragment();
  let last = 0;
  text = String(text ?? "");
  for (const m of text.matchAll(new RegExp(`${PITCH.source}|${RUBY.source}`, "g"))) {
    if (m.index > last) out.append(text.slice(last, m.index));
    if (m[1]) out.append(pitchNode(m[1], m[2]) || m[0]);
    else {
      const ruby = element("ruby", "", m[3]);
      ruby.append(element("rp", "", "("), element("rt", "", m[4]), element("rp", "", ")"));
      out.append(ruby);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.append(text.slice(last));
  return out;
}
const splitList = text => String(text || "").split(/[,，、\n]/).map(s => s.trim()).filter(Boolean);
const CLOZE = /[[［]([^\]］]+)[\]］]/g;
function parseCloze(text) {
  const parts = [];
  let last = 0, n = 0;
  text = String(text || "");
  for (const m of text.matchAll(CLOZE)) {
    if (m.index > last) parts.push({text: text.slice(last, m.index)});
    parts.push({blank: n++, answers: m[1].split(/[|｜]/).map(s => s.trim()).filter(Boolean)});
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({text: text.slice(last)});
  return parts;
}
const joinChunks = chunks => chunks.join(/[a-z]/i.test(chunks.join("")) ? " " : "");
// Japanese text of a node, without furigana.
function japaneseText(node) {
  const copy = node.cloneNode(true);
  for (const extra of copy.querySelectorAll("rt, rp, button")) extra.remove();
  return copy.textContent.replace(/\s+/g, " ").trim();
}
// The spellings of the grammar, ready to find in a sentence (no 〜, no N/V notation).
function grammarForms() {
  const page = document.querySelector(".entry-wrap[data-study-key]");
  if (!page) return [];
  const forms = [page.dataset.studyExpression];
  const variants = document.querySelector(".variants span[lang=ja]");
  if (variants) forms.push(...variants.textContent.split(/[,、]\s*/));
  return [...new Set(forms.map(f => String(f).replace(/[〜～~…・\s]/g, "").replace(/[A-Za-z+＋()（）/]/g, "")).filter(f => f.length))]
    .sort((a, b) => b.length - a.length);
}
// A rough split of a Japanese sentence into pieces to put in order: after a particle that
// follows kanji or katakana, and after commas; the grammar form stays one piece.
function chunk(sentence, form) {
  const text = String(sentence).replace(/\s+/g, "");
  const pieces = text.split(/(?<=[\p{Script=Han}\p{Script=Katakana}ー](?:から|まで|より|は|が|を|に|で|へ|と|も))|(?<=[、，,])/u).filter(Boolean);
  if (!form) return pieces;
  const out = [];
  for (const piece of pieces) {
    const at = piece.indexOf(form);
    if (at < 0 || piece === form) { out.push(piece); continue; }
    if (at > 0) out.push(piece.slice(0, at));
    out.push(piece.slice(at, at + form.length));
    if (at + form.length < piece.length) out.push(piece.slice(at + form.length));
  }
  return out;
}
function duration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}
const pct = (a, b) => (b ? Math.round(100 * a / b) : 0);
// How much a question counts in an exam's score (1 unless you gave it more or fewer points).
const weight = q => { const n = Number(q && q.points); return Number.isFinite(n) && n > 0 ? n : 1; };
// Pictures, sound and video in a question: by link only (a picture, an audio or video file, YouTube).
// Puts text at the cursor of a text box or input, as if typed.
function insertAtCursor(node, text, block = false) {
  if (!text) return;
  if (block) text = `\n${text}\n`;
  const at = node.selectionStart ?? node.value.length;
  node.setRangeText(text, at, node.selectionEnd ?? at, "end");
  node.dispatchEvent(new Event("input"));
  node.focus();
}
// A "🔗 Picture, audio or video" button for a text box (`compact`: an icon, for one-line inputs).
function mediaButtons(target, {compact = false} = {}) {
  const box = element("span", "qe-media" + (compact ? " compact" : ""));
  const link = btn("qe-media-button", compact ? "🔗" : "🔗 " + L("Picture, audio or video (link)", "Imagen, audio o vídeo (enlace)"),
                   L("A link to a picture, an audio or video file, or a YouTube video", "Un enlace a una imagen, un audio o vídeo, o un vídeo de YouTube"), compact);
  link.addEventListener("click", () => {
    const url = (prompt(L("Address (https://…) of a picture, an audio or video file, or a YouTube video:",
                          "Dirección (https://…) de una imagen, un audio o vídeo, o un vídeo de YouTube:")) || "").trim();
    if (!url) return;
    if (!/^https?:\/\/\S+$/i.test(url)) { toast(L("That is not a web address.", "Eso no es una dirección web."), [], 3500); return; }
    insertAtCursor(target, `![${L("media", "multimedia")}](${url.replace(/\)/g, "%29")})`, !compact);
  });
  box.append(link);
  return box;
}
// A dialog over the page; Escape or the × closes it.
// A menu stays inside the window: moved sideways if it would stick out, and opened upwards
// when there is more room above than below.
function placeMenu(menu) {
  const box = menu.querySelector(":scope > .bank-export-menu");
  const summary = menu.querySelector(":scope > summary");
  if (!box || !summary) return;
  Object.assign(box.style, {transform: "", top: "", bottom: "", maxHeight: ""});
  const width = document.documentElement.clientWidth, height = innerHeight;
  const r = box.getBoundingClientRect();
  let dx = 0;
  if (r.right > width - 8) dx = width - 8 - r.right;
  if (r.left + dx < 8) dx = 8 - r.left;
  if (dx) box.style.transform = `translateX(${Math.round(dx)}px)`;
  const s = summary.getBoundingClientRect();
  const below = height - s.bottom - 12, above = s.top - 12;
  if (r.height > below && above > below) Object.assign(box.style, {top: "auto", bottom: "calc(100% + 4px)", maxHeight: Math.round(above) + "px"});
  else box.style.maxHeight = Math.round(Math.max(180, below)) + "px";
}
document.addEventListener("toggle", event => {
  const menu = event.target;
  if (menu instanceof HTMLDetailsElement && menu.open && menu.classList.contains("bank-export")) requestAnimationFrame(() => placeMenu(menu));
}, true);
addEventListener("resize", () => { for (const menu of document.querySelectorAll("details.bank-export[open]")) placeMenu(menu); });

function modal(title, content, {wide = false, onClose, canClose} = {}) {
  const shade = element("div", "modal-shade");
  const box = element("div", "modal" + (wide ? " wide" : ""));
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", title);
  const head = element("div", "modal-head");
  head.append(element("h2", "", title));
  const x = btn("modal-close", "×", t("Close"), true);
  head.append(x);
  const body = element("div", "modal-body");
  body.append(content);
  box.append(head, body);
  shade.append(box);
  const before = document.activeElement;
  // canClose: asked before you close it (×, Esc, a click outside); false keeps it open.
  const ask = () => { if (!canClose || canClose()) close(); };
  const close = () => {
    shade.remove();
    removeEventListener("keydown", onKey, true);
    document.body.classList.remove("modal-open");
    if (before && before.focus) before.focus();
    onClose && onClose();
  };
  const onKey = event => {
    if (!shade.isConnected || document.querySelector(".runner")) return;
    if ([...document.querySelectorAll(".modal-shade")].pop() !== shade) return;  // a dialog on top of this one has the keys
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); ask(); return; }
    if (!typing()) event.stopPropagation();  // the site's shortcuts stay quiet while a dialog is open
  };
  x.addEventListener("click", ask);
  shade.addEventListener("mousedown", event => { if (event.target === shade) ask(); });
  addEventListener("keydown", onKey, true);
  document.body.append(shade);
  document.body.classList.add("modal-open");
  setTimeout(() => (box.querySelector("input, textarea, select, button:not(.modal-close)") || x).focus(), 0);
  return close;
}

// Looking through a list one by one, without editing: ‹ Previous · 3 of 25 · Next › (or ← →)
// go through the list as it was filtered when you opened it. show(item, area, view) fills the
// page and returns its title; view.stale() redraws it when a dialog opened from it closes.
function browseModal({items, index = 0, show, className = ""}) {
  if (!items.length) return null;
  const box = element("div", "browse " + className);
  const nav = element("div", "browse-nav");
  const prev = btn("quiz-secondary browse-step", "‹ " + L("Previous", "Anterior"), L("Previous (←)", "Anterior (←)"));
  const where = element("span", "browse-where");
  const next = btn("quiz-secondary browse-step", L("Next", "Siguiente") + " ›", L("Next (→)", "Siguiente (→)"));
  nav.append(prev, where, next);
  const area = element("div", "browse-area");
  box.append(nav, area);
  let at = Math.max(0, Math.min(index, items.length - 1)), stale = false, drawing = 0;
  const pause = () => { for (const media of area.querySelectorAll("audio, video")) media.pause(); };
  const close = modal("", box, {wide: true, onClose: () => { pause(); removeEventListener("keydown", onKey, true); }});
  const shade = box.closest(".modal-shade");
  const head = shade.querySelector(".modal-head h2");
  const view = {close, redraw: () => draw(), stale: () => { stale = true; }, top: () => [...document.querySelectorAll(".modal-shade")].pop() === shade,
                get index() { return at; }};
  async function draw() {
    const mine = ++drawing;
    pause();
    stale = false;
    where.textContent = items.length > 1 ? L(`${at + 1} of ${items.length}`, `${at + 1} de ${items.length}`) : "";
    prev.disabled = at === 0;
    next.disabled = at === items.length - 1;
    nav.hidden = items.length < 2;
    const page = element("div", "browse-page");
    const title = await show(items[at], page, view);
    if (mine !== drawing) return;  // a newer page is on its way
    head.textContent = title || "";
    shade.querySelector(".modal").setAttribute("aria-label", title || "");
    area.replaceChildren(page);
    shade.querySelector(".modal-body").scrollTop = 0;
  }
  const go = step => { const to = at + step; if (to < 0 || to >= items.length) return; at = to; draw(); };
  prev.addEventListener("click", () => go(-1));
  next.addEventListener("click", () => go(1));
  const onKey = event => {
    if (!shade.isConnected || document.querySelector(".runner") || typing()) return;
    if ([...document.querySelectorAll(".modal-shade")].pop() !== shade) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft") { event.preventDefault(); go(-1); }
    if (event.key === "ArrowRight") { event.preventDefault(); go(1); }
  };
  addEventListener("keydown", onKey, true);
  // Back from an editor opened here: show what changed.
  box.addEventListener("focusin", () => { if (stale) draw(); });
  draw();
  return view;
}

// Looking through questions: as whoever answers sees them, or with the answer.
const BROWSE_ANSWER_KEY = "bees-browse-answer";
function browseQuestions(list, start = 0, {onEdit = q => editInModal(q)} = {}) {
  const ids = list.map(q => q.id);
  return browseModal({items: ids, index: start, className: "browse-questions", show: (id, page, view) => {
    const q = Questions.get(id);
    if (!q) { page.append(element("p", "notes-none", L("This question was deleted.", "Esta pregunta se eliminó."))); return L("Deleted question", "Pregunta eliminada"); }
    const withAnswer = Store.get(BROWSE_ANSWER_KEY, true) !== false;
    const top = element("div", "browse-meta");
    const type = TYPES[q.type] || {icon: "?", name: q.type};
    top.append(element("span", "browse-type", `${type.icon} ${type.name}`));
    if (q.expression) { const word = element("a", "q-grammar", q.expression); word.lang = "ja"; word.href = grammarUrl(q.grammar); top.append(word); }
    const format = Formats.get(q.format);
    if (format) top.append(element("span", "q-format", "◇ " + format.name));
    const state = Answers.state(q.id), a = Answers.get(q.id);
    top.append(element("span", "browse-state " + state, {new: L("Never answered", "Sin responder aún"),
      missed: L("Missed last time", "Fallada la última vez"), shaky: L("Right last time, missed before", "Acertada la última vez, fallada antes"),
      known: L("Always right", "Siempre acertada")}[state] + (a ? ` · ${a.n}×` : "")));
    const rate = rateNode(q, "q-rate browse-rate");
    if (rate) top.append(rate);
    for (const b of Banks.of(q.id).slice(0, 3)) top.append(bankChip(b, "bank-chip small"));
    page.append(top);
    const toggle = element("div", "browse-switch");
    for (const [value, label] of [[false, L("As it is asked", "Como se pregunta")], [true, L("With the answer", "Con la respuesta")]]) {
      const pill = btn("exam-chip", label);
      pill.setAttribute("aria-pressed", String(withAnswer === value));
      pill.addEventListener("click", () => { Store.set(BROWSE_ANSWER_KEY, value); view.redraw(); });
      toggle.append(pill);
    }
    const play = btn("quiz-secondary", "▶ " + L("Try it", "Probar"));
    play.addEventListener("click", () => startRunner({title: L("One question", "Una pregunta"), questions: [q], kind: "practice"}));
    const edit = btn("quiz-secondary", "✎ " + L("Edit", "Editar"));
    // An editor in a dialog opens over this one; one elsewhere on the page closes it.
    edit.addEventListener("click", () => { view.stale(); onEdit(q); if (view.top()) view.close(); });
    toggle.append(element("span", "qe-spacer"), play, edit);
    page.append(toggle);
    const item = {q, revealed: withAnswer, order: q.options ? q.options.map((_, i) => i) : undefined};
    page.append(questionView(item, {locked: withAnswer}));
    if (withAnswer) {
      const answer = element("div", "qv-feedback browse-answer");
      if (!["choice", "truefalse", "card", "info"].includes(q.type) && expectedText(q)) answer.append(element("p", "qv-fix-line", `${L("Answer", "Respuesta")}: ${expectedText(q)}`));
      if ((q.hint || "").trim()) { const hint = renderMarkdown(q.hint); hint.classList.add("browse-hint"); answer.append(element("p", "browse-label", "💡 " + L("Hint", "Pista")), hint); }
      if ((q.explanation || "").trim()) answer.append(element("p", "browse-label", L("Explanation", "Explicación")), renderMarkdown(q.explanation));
      if (answer.childNodes.length) page.append(answer);
    }
    const named = promptText(q);
    return (/[^🖼\s—]/u.test(named) ? named.slice(0, 80) : "") || q.expression || type.name;
  }});
}

// The library's records (expression, reading, levels, summary), for names and pickers.
let recordsPromise = null;
function loadRecords() {
  recordsPromise ||= fetch(root + edition + "search.json")
    .then(response => { if (!response.ok) throw new Error("search"); return response.json(); })
    .then(list => {
      const map = new Map();
      for (const record of list) { record.key = slugOf(record.path); map.set(record.key, record); }
      return {list, map};
    })
    .catch(error => { recordsPromise = null; throw error; });
  return recordsPromise;
}

// --- grading -----------------------------------------------------------------------------
function grade(q, a) {
  switch (q.type) {
    case "choice": {
      const want = q.options.map((o, i) => (o.correct ? i : -1)).filter(i => i >= 0);
      const got = [...(a || [])].sort((x, y) => x - y);
      const ok = want.length === got.length && want.every((i, k) => i === got[k]);
      return {correct: ok, score: ok ? 1 : 0};
    }
    case "truefalse": return {correct: a === q.answer, score: a === q.answer ? 1 : 0};
    case "cloze": {
      const blanks = parseCloze(q.text).filter(p => p.blank !== undefined);
      const right = blanks.filter(b => b.answers.some(x => sameAnswer(x, (a || [])[b.blank], q.tolerance))).length;
      return {correct: !!blanks.length && right === blanks.length, score: blanks.length ? right / blanks.length : 0};
    }
    case "short": {
      const ok = (q.answers || []).some(x => sameAnswer(x, a, q.tolerance)) && norm(a) !== "";
      return {correct: ok, score: ok ? 1 : 0};
    }
    case "order": {
      const seq = (a || []).map(i => q.chunks[i]);
      const right = q.chunks.filter((c, i) => norm(seq[i]) === norm(c)).length;
      return {correct: right === q.chunks.length, score: q.chunks.length ? right / q.chunks.length : 0};
    }
    case "match": {
      const right = q.pairs.filter((p, i) => a && a[i] >= 0 && norm((q.pairs[a[i]] || {}).right) === norm(p.right)).length;
      return {correct: right === q.pairs.length, score: q.pairs.length ? right / q.pairs.length : 0};
    }
    case "card": return {correct: a === true, score: a === true ? 1 : 0};
    case "star": return {correct: a === q.star, score: a === q.star ? 1 : 0};
    default: return {correct: false, score: 0};
  }
}
function isAnswered(item) {
  const {q, answer: a} = item;
  switch (q.type) {
    case "choice": return !!(a && a.length);
    case "truefalse": return typeof a === "boolean";
    case "cloze": return !!(a && a.some(x => String(x).trim()));
    case "short": return !!String(a || "").trim();
    case "order": return !!(a && a.length);
    case "match": return !!(a && a.some(x => x >= 0));
    case "card": return typeof a === "boolean";
    case "star": return Number.isInteger(a);
    default: return false;
  }
}
function expectedText(q) {
  switch (q.type) {
    case "choice": return q.options.filter(o => o.correct).map(o => plain(o.text)).join(" · ");
    case "truefalse": return q.answer ? L("True", "Verdadero") : L("False", "Falso");
    case "cloze": return parseCloze(q.text).map(p => (p.blank === undefined ? p.text : `[${p.answers[0]}]`)).join("");
    case "short": return (q.answers || []).join(" / ");
    case "order": return joinChunks(q.chunks.map(plain));
    case "match": return q.pairs.map(p => `${plain(p.left)} → ${plain(p.right)}`).join("; ");
    case "card": return plain(q.back);
    case "star": return `${plain((q.pieces || [])[q.star])} (${starSentence(q, true)})`;
    default: return "";
  }
}
function answerText(q, a) {
  if (a === undefined || a === null) return "—";
  switch (q.type) {
    case "choice": return a.map(i => plain((q.options[i] || {}).text)).join(" · ") || "—";
    case "truefalse": case "card": return a ? (q.type === "card" ? L("I knew it", "Lo sabía") : L("True", "Verdadero")) : (q.type === "card" ? L("I did not know", "No lo sabía") : L("False", "Falso"));
    case "cloze": { let k = 0; return parseCloze(q.text).map(p => (p.blank === undefined ? p.text : `[${a[k++] || "…"}]`)).join(""); }
    case "short": return String(a) || "—";
    case "order": return joinChunks(a.map(i => plain(q.chunks[i]))) || "—";
    case "match": return q.pairs.map((p, i) => `${plain(p.left)} → ${a[i] >= 0 ? plain((q.pairs[a[i]] || {}).right) : "…"}`).join("; ");
    case "star": return plain((q.pieces || [])[a]) || "—";
    default: return "—";
  }
}
// A prompt that is only a picture or a recording is named by its format's instruction.
const promptText = q => (/^[🖼\s]+$/u.test(plain(q.prompt)) && plain(q.instruction) ? `${plain(q.instruction)} ${plain(q.prompt)}` : "") ||
  plain(q.prompt) || (q.type === "cloze" ? plain(q.text).replace(CLOZE, "＿＿") : "") ||
  (q.type === "order" ? q.chunks.map(plain).join(" / ") : "") || (q.type === "match" ? q.pairs.map(p => plain(p.left)).join(" · ") : "") ||
  (q.type === "star" ? starSentence(q) : "") || "—";

// --- a question on screen ------------------------------------------------------------------
// `item` holds the answer and the shuffled order of its options, so both survive a redraw.
// material: how a shared material shows: "inline" (with the question), "back" (folded, to go
// back to it), "none" (seen once, before its questions) or "details" (folded, outside a practice).
function questionView(item, {locked = false, onChange = () => {}, material = "details"} = {}) {
  const q = item.q;
  const box = element("div", "qv qv-type-" + q.type);
  if (q.size) box.classList.add("qv-size-" + q.size);
  if (q.furigana) box.classList.add("qv-furigana-" + q.furigana);
  box.focusFirst = () => {};
  // A format's instruction, as on an exam paper.
  if ((q.instruction || "").trim()) {
    const instruction = renderMarkdown(q.instruction);
    instruction.classList.add("qv-instruction");
    box.append(instruction);
  }
  // A reading text (or a picture, a recording) that several questions share, as in the JLPT.
  const shared = Materials.get(q.material);
  if (shared) {
    if (material !== "none") {
      const inline = material === "inline";
      const holder = element(inline ? "div" : "details", "qv-material" + (inline ? "" : " qv-material-back"));
      const body = renderMarkdown(shared.body || "");
      body.classList.add("qv-passage");
      if (inline) { if (shared.title) holder.append(element("p", "qv-material-title", "📄 " + shared.title)); }
      else holder.append(element("summary", "", "📄 " + (material === "back" ? L("Back to the material", "Volver al material") : L("Material", "Material")) + (shared.title ? ": " + shared.title : "")));
      holder.append(body);
      box.append(holder);
    }
  } else if ((q.passage || "").trim()) {
    const passage = renderMarkdown(q.passage);
    passage.classList.add("qv-passage");
    box.append(passage);
  }
  if (q.type !== "card" && (q.prompt || "").trim()) {
    const prompt = renderMarkdown(q.prompt);
    prompt.classList.add("qv-prompt");
    box.append(prompt);
  }
  const markPressed = (nodes, test) => nodes.forEach((node, k) => node.setAttribute("aria-pressed", String(test(k))));
  if (q.type === "choice") {
    const multi = q.options.filter(o => o.correct).length > 1;
    box.append(element("p", "qv-hint", multi ? L("Choose every correct option.", "Elige todas las opciones correctas.") : L("Choose one option.", "Elige una opción.")));
    item.order ||= q.shuffle === false ? q.options.map((_, i) => i) : shuffle(q.options.map((_, i) => i));
    const list = element("div", "qv-options" + (q.layout === "grid" ? " qv-grid" : ""));
    const nodes = item.order.map((index, k) => {
      const option = q.options[index] || {text: ""};
      // An option with sound or video is a box, not a button, so that its player works.
      const rich = /!\[/.test(option.text);
      const node = rich ? element("div", "qv-option qv-option-rich") : btn("qv-option");
      if (rich) {
        node.tabIndex = locked ? -1 : 0;
        node.setAttribute("role", "button");
        node.addEventListener("keydown", event => { if ((event.key === "Enter" || event.key === " ") && event.target === node) { event.preventDefault(); event.stopPropagation(); node.click(); } });
      }
      node.append(element("span", "qv-key", String(k + 1)), renderMarkdown(option.text));
      const chosen = (item.answer || []).includes(index);
      if (locked) {
        if (rich) node.setAttribute("aria-disabled", "true"); else node.disabled = true;
        if (option.correct) node.classList.add("is-right");
        else if (chosen) node.classList.add("is-wrong");
      }
      node.addEventListener("click", event => {
        if (locked || (event && event.target && event.target.closest && event.target.closest("audio, video, iframe, .qv-play, a"))) return;
        const now = new Set(item.answer || []);
        if (multi) now.has(index) ? now.delete(index) : now.add(index); else { now.clear(); now.add(index); }
        item.answer = [...now];
        markPressed(nodes, j => item.answer.includes(item.order[j]));
        onChange();
      });
      list.append(node);
      return node;
    });
    markPressed(nodes, j => (item.answer || []).includes(item.order[j]));
    box.append(list);
    box.pick = k => nodes[k] && nodes[k].click();
  } else if (q.type === "truefalse") {
    const row = element("div", "qv-options qv-tf");
    const nodes = [[true, L("True", "Verdadero")], [false, L("False", "Falso")]].map(([value, label], k) => {
      const node = btn("qv-option");
      node.append(element("span", "qv-key", String(k + 1)), element("span", "", label));
      if (locked) {
        node.disabled = true;
        if (value === q.answer) node.classList.add("is-right");
        else if (item.answer === value) node.classList.add("is-wrong");
      }
      node.addEventListener("click", () => {
        if (locked) return;
        item.answer = value;
        markPressed(nodes, j => (j === 0) === value);
        onChange();
      });
      row.append(node);
      return node;
    });
    markPressed(nodes, j => item.answer === (j === 0));
    box.append(row);
    box.pick = k => nodes[k] && nodes[k].click();
  } else if (q.type === "cloze") {
    const parts = parseCloze(q.text);
    const blanks = parts.filter(p => p.blank !== undefined);
    item.answer ||= blanks.map(() => "");
    const line = element("div", "qv-cloze");
    line.lang = "ja";
    const inputs = [];
    let lastInput = null;
    for (const part of parts) {
      if (part.blank === undefined) { line.append(rubyText(part.text)); continue; }
      const input = element("input", "qv-blank");
      input.type = "text";
      input.autocomplete = "off";
      input.spellcheck = false;
      input.value = item.answer[part.blank] || "";
      input.style.width = `${Math.min(14, Math.max(3, ...part.answers.map(x => x.length)) + 1.5)}em`;
      input.setAttribute("aria-label", L(`Blank ${part.blank + 1}`, `Hueco ${part.blank + 1}`));
      input.addEventListener("input", () => { item.answer[part.blank] = input.value; onChange(); });
      input.addEventListener("focus", () => { lastInput = input; });
      line.append(input);
      if (locked) {
        input.disabled = true;
        const ok = part.answers.some(x => sameAnswer(x, input.value, q.tolerance));
        input.classList.add(ok ? "is-right" : "is-wrong");
        if (!ok) line.append(element("span", "qv-fix", part.answers.join(" / ")));
      } else inputs.push(input);
    }
    box.append(line);
    if (q.bank && !locked) {
      item.pool ||= shuffle([...blanks.map(b => b.answers[0]), ...splitList(q.distractors)]);
      const chips = element("div", "qv-pool");
      chips.lang = "ja";
      for (const word of item.pool) {
        const chip = btn("qv-chip", word);
        chip.addEventListener("click", () => {
          const target = (lastInput && !lastInput.value && lastInput) || inputs.find(i => !i.value) || lastInput || inputs[0];
          if (!target) return;
          target.value = word;
          target.dispatchEvent(new Event("input"));
          (inputs.find(i => !i.value) || target).focus();
        });
        chips.append(chip);
      }
      box.append(element("p", "qv-hint", L("Pick a word for the selected blank, or type it.", "Elige una palabra para el hueco seleccionado, o escríbela.")), chips);
    }
    box.focusFirst = () => inputs[0] && inputs[0].focus();
  } else if (q.type === "short") {
    const input = element("input", "qv-short");
    input.type = "text";
    input.autocomplete = "off";
    input.placeholder = L("Your answer", "Tu respuesta");
    input.value = item.answer || "";
    input.addEventListener("input", () => { item.answer = input.value; onChange(); });
    box.append(input);
    if (locked) {
      input.disabled = true;
      const ok = grade(q, item.answer).correct;
      input.classList.add(ok ? "is-right" : "is-wrong");
      if (!ok || q.answers.length > 1) box.append(element("p", "qv-fix-line", `${L("Accepted", "Se acepta")}: ${q.answers.join(" / ")}`));
    }
    box.focusFirst = () => input.focus();
  } else if (q.type === "star") {
    const line = element("p", "qv-star-sentence");
    line.lang = "ja";
    if (q.before) line.append(rubyText(q.before), " ");
    (q.pieces || []).forEach((piece, i) => {
      const filled = locked && i === q.star;
      line.append(element("span", "qv-star-blank" + (i === q.star ? " star" : ""), filled ? plain(piece) : i === q.star ? "★" : ""), " ");
    });
    if (q.after) line.append(rubyText(q.after));
    box.append(line, element("p", "qv-hint", L("Choose the piece that goes in ★.", "Elige el fragmento que va en ★.")));
    item.order ||= shuffle((q.pieces || []).map((_, i) => i));
    const list = element("div", "qv-options qv-grid");
    const nodes = item.order.map((index, k) => {
      const node = btn("qv-option");
      node.lang = "ja";
      node.append(element("span", "qv-key", String(k + 1)), rubyText(q.pieces[index]));
      if (locked) {
        node.disabled = true;
        if (index === q.star) node.classList.add("is-right");
        else if (item.answer === index) node.classList.add("is-wrong");
      }
      node.addEventListener("click", () => {
        if (locked) return;
        item.answer = index;
        markPressed(nodes, j => item.order[j] === index);
        onChange();
      });
      list.append(node);
      return node;
    });
    markPressed(nodes, j => item.order[j] === item.answer);
    box.append(list);
    box.pick = k => nodes[k] && nodes[k].click();
    if (locked) box.append(element("p", "qv-fix-line", `${L("The sentence", "La frase")}: ${starSentence(q, true)}`));
  } else if (q.type === "order") {
    if (!item.pool) {
      const indices = q.chunks.map((_, i) => i);
      let pool = shuffle(indices);
      for (let k = 0; k < 6 && indices.length > 1 && pool.every((v, i) => v === i); k++) pool = shuffle(indices);
      item.pool = pool;
    }
    item.answer ||= [];
    const built = element("div", "qv-built");
    const pool = element("div", "qv-pool");
    built.lang = pool.lang = "ja";
    const draw = () => {
      built.replaceChildren();
      pool.replaceChildren();
      item.answer.forEach((index, at) => {
        const chip = btn("qv-chip placed");
        chip.append(rubyText(q.chunks[index]));
        if (locked) {
          chip.disabled = true;
          chip.classList.add(norm(q.chunks[index]) === norm(q.chunks[at]) ? "is-right" : "is-wrong");
        } else chip.addEventListener("click", () => { item.answer.splice(at, 1); draw(); onChange(); });
        built.append(chip);
      });
      if (!item.answer.length) built.append(element("span", "qv-placeholder", L("Tap the pieces in order…", "Toca los fragmentos en orden…")));
      if (locked) return;
      for (const index of item.pool) {
        if (item.answer.includes(index)) continue;
        const chip = btn("qv-chip");
        chip.append(rubyText(q.chunks[index]));
        chip.addEventListener("click", () => { item.answer.push(index); draw(); onChange(); });
        pool.append(chip);
      }
    };
    draw();
    box.append(built, pool);
    if (locked && !grade(q, item.answer).correct) box.append(element("p", "qv-fix-line", `${L("Correct order", "Orden correcto")}: ${joinChunks(q.chunks.map(plain))}`));
  } else if (q.type === "match") {
    item.rights ||= shuffle(q.pairs.map((_, i) => i));
    item.answer ||= q.pairs.map(() => -1);
    // Partners with a picture or sound are listed with a letter, and chosen by it.
    const rich = q.pairs.some(p => /!\[/.test(p.right));
    const letter = k => String.fromCharCode(65 + k);
    if (rich) {
      const legend = element("ol", "qv-legend");
      item.rights.forEach((index, k) => {
        const li = element("li");
        li.append(element("span", "qv-key", letter(k)), renderMarkdown((q.pairs[index] || {}).right));
        legend.append(li);
      });
      box.append(legend);
    }
    const table = element("div", "qv-match");
    q.pairs.forEach((pair, i) => {
      const row = element("div", "qv-match-row");
      const left = element("span", "qv-left");
      left.append(/!\[|\{/.test(pair.left) ? renderMarkdown(pair.left) : document.createTextNode(pair.left));
      const select = element("select", "qv-right");
      select.setAttribute("aria-label", plain(pair.left));
      const none = element("option", "", "—");
      none.value = "-1";
      select.append(none);
      item.rights.forEach((index, k) => {
        const right = plain((q.pairs[index] || {}).right);
        const option = element("option", "", rich ? `${letter(k)}${right.replace(/🖼/g, "").trim() ? " · " + right : ""}` : right);
        option.value = String(index);
        select.append(option);
      });
      select.value = String(item.answer[i]);
      select.addEventListener("change", () => { item.answer[i] = Number(select.value); onChange(); });
      row.append(left, element("span", "qv-arrow", "→"), select);
      if (locked) {
        select.disabled = true;
        const ok = item.answer[i] >= 0 && norm((q.pairs[item.answer[i]] || {}).right) === norm(pair.right);
        row.classList.add(ok ? "is-right" : "is-wrong");
        if (!ok) row.append(element("span", "qv-fix", rich ? letter(item.rights.indexOf(i)) + " · " + plain(pair.right) : plain(pair.right)));
      }
      table.append(row);
    });
    box.append(table);
    box.focusFirst = () => { const first = table.querySelector("select"); if (first) first.focus(); };
  } else if (q.type === "card") {
    const front = renderMarkdown(q.prompt);
    front.classList.add("qv-front");
    box.append(front);
    if (item.revealed || locked) {
      const back = renderMarkdown(q.back);
      back.classList.add("qv-back");
      box.append(back);
    } else box.append(element("p", "qv-hint", L("Think of the answer, then show it (Space).", "Piensa la respuesta y luego muéstrala (Espacio).")));
  }
  return box;
}
// After answering: right or wrong, the expected answer and the explanation.
function feedbackView(item) {
  const q = item.q;
  const result = item.result || grade(q, item.answer);
  const box = element("div", "qv-feedback " + (result.correct ? "right" : "wrong"));
  const partial = !result.correct && result.score > 0 ? ` (${Math.round(result.score * 100)} %)` : "";
  box.append(element("p", "qv-verdict", result.correct ? "✓ " + L("Correct", "Correcto") : "✗ " + L("Not quite", "No del todo") + partial));
  if (!result.correct && ["choice", "truefalse"].includes(q.type)) box.append(element("p", "qv-fix-line", `${L("Answer", "Respuesta")}: ${expectedText(q)}`));
  if ((q.explanation || "").trim()) box.append(renderMarkdown(q.explanation));
  if (item.retry === false && !result.correct) box.append(element("p", "qv-hint", L("It will come back at the end.", "Volverá al final.")));
  return box;
}

// --- the runner: practice and exams --------------------------------------------------------------
const PROGRESS_KEY = "bees-exam-progress";
let runnerOpen = false;
function startRunner(options) {
  if (runnerOpen) return;
  // kind: "practice", "exam" or "preview" (a question being written: nothing is recorded).
  const o = Object.assign({title: L("Practice", "Práctica"), mode: "practice", limit: 0, kind: "practice",
                           passing: 0, shuffle: false, resume: null, template: null, banks: []}, options);
  const exam = o.mode === "exam";
  let items;
  if (o.resume) {
    items = o.resume.items.map(saved => ({...saved, q: Questions.get(saved.id)})).filter(item => item.q);
  } else {
    items = (o.shuffle ? shuffleKeepingTexts(o.questions) : o.questions).map(q => ({id: q.id, q, answer: undefined, result: null, checked: false, flagged: false}));
  }
  if (!items.length) { toast(L("There are no questions here yet.", "Aún no hay preguntas aquí."), [], 3500); return; }
  runnerOpen = true;
  const started = o.resume ? o.resume.started : Date.now();
  const deadline = o.resume ? o.resume.deadline : o.limit ? started + o.limit * 1000 : 0;
  let index = o.resume ? Math.min(o.resume.index, items.length - 1) : 0;
  let finished = false;
  // Shared materials: shown once before their questions (matSeen), and their plays counted
  // over the whole set, not per question (matPlays, matAuto).
  const matSeen = (o.resume && o.resume.matSeen) || {};
  const matPlays = (o.resume && o.resume.matPlays) || {};
  const matAuto = (o.resume && o.resume.matAuto) || {};
  let onMaterial = null;
  const before = document.activeElement;

  const shade = element("div", "runner");
  shade.setAttribute("role", "dialog");
  shade.setAttribute("aria-modal", "true");
  shade.setAttribute("aria-label", o.title);
  const top = element("div", "runner-top");
  const title = element("h2", "runner-title", o.title);
  const progress = element("div", "runner-progress");
  const bar = element("span", "runner-bar");
  const fill = element("span", "runner-fill");
  bar.append(fill);
  const count = element("span", "runner-count");
  progress.append(bar, count);
  const timer = element("span", "runner-timer");
  const qtimer = element("span", "runner-qtimer");
  qtimer.hidden = true;
  qtimer.title = L("Time left for this question", "Tiempo que queda para esta pregunta");
  const flag = btn("runner-flag", "⚑", L("Flag to review before handing in (F)", "Marcar para revisar antes de entregar (F)"), true);
  const close = btn("runner-close", "×", L("Leave (Esc)", "Salir (Esc)"), true);
  top.append(title, progress, qtimer, timer);
  if (exam) top.append(flag);
  top.append(close);
  const main = element("div", "runner-main");
  const card = element("div", "runner-card");
  main.append(card);
  const palette = element("div", "runner-palette");
  const bottom = element("div", "runner-bottom");
  shade.append(top, main, bottom);
  if (exam) shade.insertBefore(palette, bottom);
  document.body.append(shade);
  document.body.classList.add("runner-open");

  const firstItems = () => items.filter(item => !item.retry);
  const current = () => items[index];
  const save = () => {
    if (!exam || finished || o.kind === "preview") return;
    Store.set(PROGRESS_KEY, {title: o.title, started, deadline, index, limit: o.limit, passing: o.passing,
                             template: o.template, kind: o.kind, banks: o.banks, matSeen, matPlays, matAuto,
                             items: items.map(({q, ...rest}) => rest)}, true);
  };

  function meta(item) {
    const row = element("div", "runner-meta");
    const q = item.q;
    const type = TYPES[q.type];
    row.append(element("span", "runner-type", type ? `${type.icon} ${type.name}` : q.type));
    if (q.grammar) {
      const link = element("a", "runner-grammar", q.expression || "");
      link.lang = "ja";
      link.href = grammarUrl(q.grammar);
      link.target = "_blank";
      link.title = L("Open the grammar in a new tab", "Abrir la gramática en otra pestaña");
      row.append(link);
    }
    if (q.sourceLabel) row.append(element("span", "runner-source", whereText(q)));
    if (weight(q) !== 1) row.append(element("span", "runner-points", L(`${weight(q)} points`, `${weight(q)} puntos`)));
    if (item.retry) row.append(element("span", "runner-retry", "↻ " + L("again", "otra vez")));
    return row;
  }
  let view = null;
  const stopMedia = () => { for (const media of shade.querySelectorAll("audio, video")) media.pause(); };
  const materialOf = item => Materials.get(item.q.material);
  const setSize = m => firstItems().filter(i => i.q.material === m.id).length;
  // The material first, on its own, when its questions do not show it themselves.
  function drawMaterial(item, m) {
    stopMedia();
    onMaterial = m;
    const head = element("div", "runner-meta");
    const n = setSize(m);
    head.append(element("span", "runner-type", "📄 " + L("Material", "Material")),
                element("span", "runner-source", L(`${n} question${n === 1 ? "" : "s"} on it`, `${n} pregunta${n === 1 ? "" : "s"} sobre él`)));
    const holder = element("div", "qv qv-material-intro");
    if (m.title) holder.append(element("h3", "qv-material-title", m.title));
    const body = renderMarkdown(m.body || "");
    body.classList.add("qv-passage");
    holder.append(body);
    const rules = [m.show === "once" ? L("You see it only now: the questions do not show it again.", "Solo lo ves ahora: las preguntas no lo vuelven a mostrar.")
                                     : L("Each question lets you go back to it (📄 Back to the material).", "Desde cada pregunta podrás volver a él (📄 Volver al material).")];
    if (m.plays) rules.push(L(`Its audio and video play ${m.plays === 1 ? "once" : m.plays + " times"} in the whole set.`,
                              `Su audio y vídeo se reproducen ${m.plays === 1 ? "una vez" : m.plays + " veces"} en todo el conjunto.`));
    holder.append(element("p", "qv-material-rule", "ⓘ " + rules.join(" ")));
    card.replaceChildren(head, holder);
    mediaRules(holder, item, m);
    count.textContent = `${Math.min(index + 1, items.length)}/${items.length}`;
    qtimer.hidden = true;
    buttons();
    main.scrollTop = 0;
  }
  function startSet() {
    if (!onMaterial) return;
    matSeen[onMaterial.id] = true;
    save();
    draw();
  }
  function draw() {
    const item = current();
    const locked = !exam && item.checked;
    onMaterial = null;
    const m = materialOf(item);
    if (m && m.show !== "each" && !matSeen[m.id] && !locked && !item.expired) return drawMaterial(item, m);
    stopMedia();
    card.replaceChildren(meta(item));
    view = questionView(item, {locked, onChange: buttons, material: !m ? "none" : m.show === "each" ? "inline" : m.show === "back" ? "back" : "none"});
    card.append(view);
    // A question whose own time ran out in an exam can be seen, not changed.
    if (exam && item.expired) {
      view.inert = true;
      view.classList.add("qv-expired");
      card.insertBefore(element("p", "runner-expired", "⏳ " + L("Time is up for this question: its answer can no longer change.", "Se acabó el tiempo de esta pregunta: su respuesta ya no puede cambiar.")), view);
    }
    if ((item.q.hint || "").trim() && item.hintShown) {
      const hint = renderMarkdown(item.q.hint);
      hint.classList.add("qv-hintbox");
      hint.prepend(element("strong", "qv-hint-title", "💡 " + L("Hint", "Pista")));
      card.append(hint);
    }
    if (!locked) mediaRules(view, item);
    lastTick = Date.now();
    if (locked && item.q.type !== "card") card.append(feedbackView(item));
    else if (locked && item.q.type === "card" && (item.q.explanation || "").trim()) card.append(renderMarkdown(item.q.explanation));
    const total = firstItems().length, extra = items.length - total;
    const at = Math.min(index + 1, items.length);
    count.textContent = `${at}/${items.length}` + (extra ? ` (${extra} ↻)` : "");
    flag.setAttribute("aria-pressed", String(!!item.flagged));
    buttons();
    main.scrollTop = 0;
    if (!locked) setTimeout(() => (view.focusFirst() || null), 0);
  }
  // Sound and video of a question: played at most `plays` times (as in the JLPT listening
  // section), and started on their own when `autoplay` is set. Counted per question; those of
  // a shared material are counted over all its questions, with the material's own settings.
  async function mediaRules(node, item, material = null) {
    const q = item.q;
    const m = material || Materials.get(q.material);
    const boxes = [...node.querySelectorAll(".note-rendered")].filter(box => box.media);
    const lists = await Promise.all(boxes.map(box => box.media));
    if (!node.isConnected || current() !== item) return;
    const own = [], shared = [];
    boxes.forEach((box, k) => (m && (material || box.closest(".qv-material")) ? shared : own).push(...lists[k].filter(media => media.isConnected)));
    item.plays ||= {};
    limitPlays(own, Math.max(0, Number(q.plays) || 0), item.plays);
    let sharedStarts = false;
    if (m && shared.length) {
      limitPlays(shared, Math.max(0, Number(m.plays) || 0), matPlays[m.id] ||= {});
      if (m.autoplay && !matAuto[m.id]) { matAuto[m.id] = true; save(); playFirst(shared); sharedStarts = true; }
    }
    // The question's own audio waits for the material's, when that one is playing: never both at once.
    if (q.autoplay && !item.autoplayed && own.length) {
      item.autoplayed = true;
      save();
      const playing = shared.find(media => !media.paused) || (sharedStarts ? shared[0] : null);
      if (!playing) playFirst(own);
      else playing.addEventListener("ended", () => { if (node.isConnected && current() === item) playFirst(own); }, {once: true});
    }
  }
  function playFirst(players) { const first = players[0]; if (first.playOnce) first.playOnce(); else first.play().catch(() => {}); }
  function limitPlays(players, plays, counts) {
    if (!plays) return;
    players.forEach((media, k) => {
      media.controls = false;
      const used = () => counts[k] || 0;
      const button = btn("qv-play", "");
      const label = () => {
        const left = plays - used();
        button.textContent = !media.paused ? "♪ " + L("Playing…", "Reproduciendo…")
          : left > 0 ? "▶ " + L(`Play (${left} left)`, `Reproducir (${left === 1 ? "queda 1" : `quedan ${left}`})`) : L("No plays left", "Sin reproducciones");
        button.disabled = left <= 0 || !media.paused;
      };
      media.playOnce = () => {
        if (used() >= plays || !media.paused) return;
        counts[k] = used() + 1;
        save();
        media.currentTime = 0;
        media.play().catch(() => { counts[k] = used() - 1; label(); });
        label();
      };
      button.addEventListener("click", media.playOnce);
      for (const event of ["play", "pause", "ended"]) media.addEventListener(event, label);
      media.after(button);
      label();
    });
  }
  function showHint() {
    const item = current();
    if (!(item.q.hint || "").trim() || item.hintShown) return;
    item.hintShown = true;
    save();
    draw();
  }
  // A question's own time limit: counted while it is on screen and still open.
  let lastTick = Date.now();
  const clockOpen = item => !!item && Number(item.q.seconds) > 0 && !finished && !onMaterial &&
    (item.q.type === "card" ? !item.revealed : exam ? !item.expired : !item.checked);
  function questionClock() {
    const now = Date.now();
    const item = current();
    const open = clockOpen(item);
    if (open) item.spent = (item.spent || 0) + Math.min(now - lastTick, 2000);
    lastTick = now;
    qtimer.hidden = !open;
    if (!open) return;
    const left = Number(item.q.seconds) * 1000 - item.spent;
    qtimer.textContent = "⏳ " + duration(Math.max(0, left));
    qtimer.classList.toggle("low", left < 5000);
    if (left > 0) return;
    qtimer.hidden = true;
    if (item.q.type === "card") { reveal(); return; }
    if (!exam) { check(!isAnswered(item)); return; }
    item.expired = true;
    save();
    if (index < items.length - 1) go(1); else draw();
  }
  function drawPalette() {
    palette.replaceChildren();
    items.forEach((item, k) => {
      const node = btn("palette-dot", String(k + 1), L(`Question ${k + 1}`, `Pregunta ${k + 1}`));
      node.classList.toggle("answered", isAnswered(item));
      node.classList.toggle("flagged", !!item.flagged);
      node.setAttribute("aria-current", String(k === index));
      node.addEventListener("click", () => { index = k; save(); draw(); });
      palette.append(node);
    });
  }
  // The buttons under the question depend on its type and on whether it was checked.
  function buttons() {
    const item = current();
    const q = item.q;
    // The progress bar and the palette follow every answer.
    fill.style.width = `${pct(items.filter(i => (exam ? isAnswered(i) : i.checked)).length, items.length)}%`;
    if (exam) { drawPalette(); save(); }
    bottom.replaceChildren();
    const left = element("div", "runner-actions-left");
    const right = element("div", "runner-actions");
    bottom.append(left, right);
    const add = (where, className, text, action, title) => { const node = btn(className, text, title); node.addEventListener("click", action); where.append(node); return node; };
    if (onMaterial) {
      if (exam) add(left, "runner-secondary", "← " + L("Previous", "Anterior"), () => go(-1)).disabled = index === 0;
      const n = setSize(onMaterial);
      add(right, "runner-primary", L(`Start the questions (${n}) →`, `Empezar las preguntas (${n}) →`), startSet, "Enter");
      return;
    }
    if ((q.hint || "").trim() && !item.hintShown && !(exam ? item.expired : item.checked)) add(left, "runner-secondary", "💡 " + L("Hint", "Pista"), showHint, "H");
    if (exam) {
      add(left, "runner-secondary", "← " + L("Previous", "Anterior"), () => go(-1)).disabled = index === 0;
      if (q.type === "card" && !item.revealed) add(right, "runner-primary", L("Show the answer", "Mostrar la respuesta"), reveal, "Espacio / Space");
      else if (q.type === "card") {
        add(right, "runner-secondary" + (item.answer === false ? " chosen" : ""), "✗ " + L("I did not know", "No lo sabía") + " (1)", () => cardAnswer(false));
        add(right, "runner-secondary" + (item.answer === true ? " chosen" : ""), "✓ " + L("I knew it", "Lo sabía") + " (2)", () => cardAnswer(true));
      }
      if (index < items.length - 1) add(right, "runner-primary", L("Next", "Siguiente") + " →", () => go(1));
      add(right, index === items.length - 1 ? "runner-primary" : "runner-secondary", L("Hand in", "Entregar"), submit);
      return;
    }
    if (q.type === "card" && !item.checked) {
      if (!item.revealed) add(right, "runner-primary", L("Show the answer", "Mostrar la respuesta"), reveal, "Espacio / Space");
      else {
        add(right, "runner-secondary wrong", "✗ " + L("I did not know", "No lo sabía") + " (1)", () => selfGrade(false));
        add(right, "runner-secondary right", "✓ " + L("I knew it", "Lo sabía") + " (2)", () => selfGrade(true));
      }
      return;
    }
    if (!item.checked) {
      add(left, "runner-secondary", L("I don't know", "No lo sé"), () => { check(true); });
      add(right, "runner-primary", L("Check", "Comprobar"), () => check(false), "Enter").disabled = !isAnswered(item);
    } else {
      add(right, "runner-primary", index < items.length - 1 ? L("Next", "Siguiente") + " →" : L("See results", "Ver resultados"), () => go(1, true), "Enter");
    }
  }
  function reveal() { current().revealed = true; save(); draw(); }
  // In an exam a flashcard's self-assessment is its answer; the last question waits for "Hand in".
  function cardAnswer(knew) {
    current().answer = knew;
    save();
    if (index < items.length - 1) go(1); else draw();
  }
  function check(giveUp) {
    const item = current();
    if (item.checked) return;
    if (giveUp) item.answer = item.answer ?? undefined;
    item.result = giveUp && !isAnswered(item) ? {correct: false, score: 0} : grade(item.q, item.answer);
    item.checked = true;
    // A wrong answer comes back once at the end of a practice.
    if (!item.result.correct && !item.retry && o.kind !== "preview") {
      item.retry = false;
      items.push({id: item.id, q: item.q, answer: undefined, result: null, checked: false, retry: true});
    }
    draw();
  }
  function selfGrade(knew) {
    const item = current();
    item.answer = knew;
    item.result = grade(item.q, knew);
    item.checked = true;
    if (!knew && !item.retry && o.kind !== "preview") items.push({id: item.id, q: item.q, answer: undefined, result: null, checked: false, retry: true});
    go(1, true);
  }
  function go(delta, finishAtEnd = false) {
    const next = index + delta;
    if (next >= items.length) { if (finishAtEnd || !exam) finish(false); return; }
    if (next < 0) return;
    index = next;
    save();
    draw();
  }
  function submit() {
    const missing = items.filter(item => !isAnswered(item)).length;
    const flagged = items.filter(item => item.flagged).length;
    const lines = [L("Hand in the exam?", "¿Entregar el examen?")];
    if (missing) lines.push(L(`${missing} unanswered.`, `${missing} sin responder.`));
    if (flagged) lines.push(L(`${flagged} flagged to review.`, `${flagged} marcadas para revisar.`));
    if ((missing || flagged) && !confirm(lines.join("\n"))) return;
    finish(false);
  }
  function finish(timeUp) {
    if (finished) return;
    finished = true;
    clearInterval(tick);
    Store.remove(PROGRESS_KEY);
    const done = exam ? firstItems() : firstItems().filter(item => item.checked);
    if (exam) for (const item of done) item.result = grade(item.q, item.answer);
    if (!done.length) { closeNow(); return; }
    const points = done.reduce((sum, item) => sum + item.result.score * weight(item.q), 0);
    const worth = done.reduce((sum, item) => sum + weight(item.q), 0);
    const session = {
      id: newId(), kind: o.kind, mode: o.mode, title: o.title, started, finished: Date.now(), duration: Date.now() - started,
      limit: o.limit, passing: o.passing, template: o.template, banks: o.banks, timeUp: !!timeUp,
      total: done.length, correct: done.filter(item => item.result.correct).length, score: pct(points, worth),
      points: Math.round(points * 100) / 100, worth,
      items: done.map(item => ({q: item.q.id, grammar: item.q.grammar, expression: item.q.expression, type: item.q.type,
                                levels: item.q.levels || [], prompt: promptText(item.q).slice(0, 160),
                                correct: !!item.result.correct, score: Math.round(item.result.score * 100) / 100, points: weight(item.q),
                                hint: !!item.hintShown, expired: !!item.expired,
                                answer: answerText(item.q, item.answer).slice(0, 300), expected: expectedText(item.q).slice(0, 300)})),
    };
    if (o.kind !== "preview") Answers.record(done.map(item => ({id: item.q.id, correct: !!item.result.correct})));
    // Nothing is kept of the session itself: each question remembers how you did, and an exam
    // template its last score. The results screen offers to copy or save them.
    if (o.template && Exams.data.exams[o.template] && o.kind !== "preview") {
      const exam = Exams.data.exams[o.template];
      Object.assign(exam, {lastScore: session.score, lastAt: session.finished, taken: (exam.taken || 0) + 1, lastPassed: session.passing ? session.score >= session.passing : null});
      Exams.save();
    }
    showResults(session, done, timeUp);
    document.dispatchEvent(new Event("bees:data-changed"));
  }
  function showResults(session, done, timeUp) {
    stopMedia();
    top.replaceChildren(title, close);
    palette.remove();
    bottom.replaceChildren();
    const box = element("div", "runner-results");
    if (timeUp) box.append(element("p", "results-timeup", "⏱ " + L("Time is up: the exam was handed in.", "Se acabó el tiempo: el examen se entregó.")));
    const ring = element("div", "score-ring");
    ring.style.setProperty("--score", session.score);
    ring.append(element("strong", "", `${session.score} %`));
    const passed = session.passing ? session.score >= session.passing : null;
    const summary = element("div", "results-summary");
    summary.append(ring);
    const text = element("div", "results-text");
    text.append(element("p", "results-line", L(`${session.correct} of ${session.total} correct`, `${session.correct} de ${session.total} correctas`)));
    if (session.worth !== session.total) text.append(element("p", "results-sub", L(`${session.points} of ${session.worth} points`, `${session.points} de ${session.worth} puntos`)));
    text.append(element("p", "results-sub", `⏱ ${duration(session.duration)}` + (session.limit ? ` / ${duration(session.limit * 1000)}` : "")));
    if (passed !== null) text.append(element("p", "results-pass " + (passed ? "pass" : "fail"),
      passed ? L(`Passed (≥ ${session.passing} %)`, `Aprobado (≥ ${session.passing} %)`) : L(`Not passed (needs ${session.passing} %)`, `No aprobado (hace falta ${session.passing} %)`)));
    summary.append(text);
    box.append(summary);
    const wrong = done.filter(item => !item.result.correct);
    const actions = element("div", "results-actions");
    if (wrong.length) {
      const again = btn("runner-primary", `↻ ${L("Practise the ones I missed", "Practicar las falladas")} (${wrong.length})`);
      again.addEventListener("click", () => { closeNow(); startRunner({title: L("The ones I missed", "Las falladas"), questions: wrong.map(i => i.q), kind: o.kind === "preview" ? "preview" : "practice"}); });
      actions.append(again);
    }
    if (o.kind !== "preview") {
      const repeat = btn("runner-secondary", "↻ " + L("Repeat all", "Repetir todo"));
      repeat.addEventListener("click", () => { closeNow(); startRunner({...o, resume: null, questions: done.map(i => i.q), shuffle: true}); });
      actions.append(repeat);
    }
    if (o.kind !== "preview") actions.append(resultsShareMenu(session));
    const done_ = btn("runner-secondary", L("Close", "Cerrar"));
    done_.addEventListener("click", closeNow);
    actions.append(done_);
    box.append(actions);
    const list = element("ol", "results-list");
    for (const item of done) {
      const row = element("li", item.result.correct ? "right" : "wrong");
      const head = element("details", "");
      const summaryLine = element("summary", "");
      summaryLine.append(element("span", "results-mark", item.result.correct ? "✓" : "✗"), element("span", "results-prompt", promptText(item.q)));
      head.append(summaryLine);
      const detail = element("div", "results-detail");
      detail.append(questionView({...item, revealed: true}, {locked: true}), feedbackView(item));
      head.append(detail);
      row.append(head);
      list.append(row);
    }
    box.append(list);
    card.replaceChildren(box);
    main.scrollTop = 0;
    setTimeout(() => (actions.querySelector("button") || close).focus(), 0);
  }
  function closeNow() {
    clearInterval(tick);
    stopMedia();
    shade.remove();
    removeEventListener("keydown", onKey, true);
    document.body.classList.remove("runner-open");
    runnerOpen = false;
    if (before && before.focus) before.focus();
    o.onClose && o.onClose();
    document.dispatchEvent(new Event("bees:data-changed"));
  }
  function requestClose() {
    if (finished || o.kind === "preview") return closeNow();
    if (exam) {
      if (!confirm(L("Leave the exam? Your answers are kept and the clock keeps running; continue it from Practice.",
                     "¿Salir del examen? Tus respuestas se guardan y el reloj sigue corriendo; puedes continuarlo desde Práctica."))) return;
      save();
      return closeNow();
    }
    if (!firstItems().some(item => item.checked)) return closeNow();
    if (!confirm(L("End this practice and see how it went?", "¿Terminar esta práctica y ver cómo te fue?"))) return;
    finish(false);
  }
  close.addEventListener("click", requestClose);
  flag.addEventListener("click", () => { current().flagged = !current().flagged; save(); draw(); });
  // The timer: an exam's time left (handed in at zero), or the time spent.
  const tick = setInterval(update, 250);
  function update() {
    if (finished) return;
    questionClock();
    if (finished) return;
    if (deadline) {
      const left = deadline - Date.now();
      timer.textContent = "⏱ " + duration(left);
      timer.classList.toggle("low", left < 60e3);
      if (left <= 0) finish(true);
    } else timer.textContent = "⏱ " + duration(Date.now() - started);
  }
  // Keys: Enter checks or goes on, 1–9 choose, Space shows a card, ←/→ and F in exams, Esc leaves.
  const onKey = event => {
    if (!shade.isConnected) return;
    if (document.querySelector(".image-viewer")) return;
    event.stopPropagation();
    if (event.key === "Escape") { event.preventDefault(); requestClose(); return; }
    if (finished) return;
    const active = document.activeElement;
    const inField = active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName);
    const item = current();
    if (event.key === "Enter" && !event.isComposing && event.keyCode !== 229) {
      if (active && active.closest(".runner-bottom, .runner-top, .runner-palette")) return;  // a focused button clicks itself
      event.preventDefault();
      if (onMaterial) return startSet();
      if (exam) { if (item.q.type === "card" && !item.revealed) reveal(); else if (index < items.length - 1) go(1); else submit(); return; }
      if (item.q.type === "card" && !item.revealed) return reveal();
      if (item.q.type === "card") return;
      if (!item.checked) { if (isAnswered(item)) check(false); } else go(1, true);
      return;
    }
    if (inField || event.ctrlKey || event.metaKey || event.altKey) return;
    if (onMaterial) { if (exam && event.key === "ArrowLeft") { event.preventDefault(); go(-1); } return; }
    if (event.key === " " && item.q.type === "card" && !item.revealed) { event.preventDefault(); reveal(); return; }
    if (/^[1-9]$/.test(event.key)) {
      const k = Number(event.key) - 1;
      if (item.q.type === "card" && item.revealed && !item.checked && k < 2) {
        if (exam) return cardAnswer(k === 1);
        return selfGrade(k === 1);
      }
      if (view && view.pick && !(item.checked && !exam) && !item.expired) view.pick(k);
      return;
    }
    if (exam && event.key === "ArrowRight") { event.preventDefault(); go(1); }
    if (exam && event.key === "ArrowLeft") { event.preventDefault(); go(-1); }
    if (exam && event.key.toLowerCase() === "f") { item.flagged = !item.flagged; save(); draw(); }
    if (event.key.toLowerCase() === "h") showHint();
  };
  addEventListener("keydown", onKey, true);
  save();
  draw();
  update();  // a resumed exam whose time is up is handed in at once
}

// --- sources and their entries -------------------------------------------------------------------
// A question may come from one source of its grammar and, inside it, from one entry (one
// explanation: a .sense, the same as a row of the source's list). Both are optional.
const whereText = q => [q.sourceLabel, q.entryLabel].filter(Boolean).join(" · ");
const entryHref = q => (q.grammar && q.entry ? grammarUrl(q.grammar) + "#row=" + encodeURIComponent(q.entry) : "");
// "Source · entry", as a link to that entry on the grammar page when there is one.
function whereNode(q, className = "q-where") {
  const href = entryHref(q);
  const node = element(href ? "a" : "span", className, (q.entry ? "◇ " : "") + whereText(q));
  if (href) { node.href = href; node.title = L("Open this entry of the source", "Abrir esta entrada de la fuente"); }
  return node;
}
// The name of one entry: its title, else the heading the source gives it.
function senseName(sense, number) {
  const heading = sense.dataset.heading || (sense.querySelector(":scope > h3.sense-heading") || {}).textContent || "";
  return heading.trim() || L(`Entry ${number}`, `Entrada ${number}`);
}
// The sources of a page (or of a page read from the server) with their entries, in order.
function sourcesIn(content) {
  return [...content.querySelectorAll(".source-section[data-source]")].map(section => {
    const senses = [...section.querySelectorAll(":scope > .sense[data-source-row]")].filter(sense => !sense.classList.contains("user-removed"));
    return {name: section.dataset.source,
            label: ((section.querySelector(".source-heading h2") || {}).textContent || section.dataset.source).trim(),
            entries: senses.map((sense, i) => ({id: sense.dataset.sourceRow, label: senseName(sense, i + 1)}))};
  }).map(source => {
    // Two entries of a source with the same name are told apart by their place: "ながら · 2".
    const names = source.entries.map(e => e.label);
    source.entries.forEach((e, i) => { if (names.filter(name => name === e.label).length > 1) e.label += ` · ${i + 1}`; });
    return source;
  });
}
const entryName = (source, entry) => entry.label;
// Another grammar's sources (for the editor on the Practice page): read from its page, with
// your edits (explanations you took out, put there or wrote) applied.
const sourceCache = new Map();
function grammarSources(key) {
  if (!key) return Promise.resolve([]);
  if (!sourceCache.has(key)) {
    sourceCache.set(key, fetch(grammarUrl(key)).then(response => (response.ok ? response.text() : "")).then(html => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const content = doc.querySelector(".entry-content");
      if (!content) return [];
      const page = Edits.get(key);
      const find = id => content.querySelector(`.sense[data-source-row="${CSS.escape(id)}"]`);
      if (page) {
        for (const id of Object.keys(page.removed || {})) find(id)?.classList.add("user-removed");
        for (const [id, added] of Object.entries(page.added || {})) {
          if (find(id)) continue;
          let section = content.querySelector(`.source-section[data-source="${CSS.escape(added.source)}"]`);
          if (!section) {
            section = doc.createElement("section");
            section.className = "source-section";
            section.dataset.source = added.source;
            section.innerHTML = '<div class="source-heading"><h2></h2></div>';
            section.querySelector("h2").textContent = (page.sources && page.sources[added.source] && page.sources[added.source].label) || added.source;
            content.append(section);
          }
          const sense = doc.createElement("div");
          sense.className = "sense";
          sense.dataset.sourceRow = id;
          sense.innerHTML = cleanHtml((page.rows && page.rows[id] && page.rows[id].html) || "");
          section.append(sense);
        }
      }
      return sourcesIn(content);
    }).catch(() => { sourceCache.delete(key); return []; }));
  }
  return sourceCache.get(key);
}

// --- JLPT formats ------------------------------------------------------------------------------
// Each one sets the type, the exam's usual instruction (in Japanese, as in the test) and the
// settings that format needs; tags JLPT and its section are added.
const LISTEN = L("(add the recording with 🔗: a link to an audio file or a YouTube video)", "(añade la grabación con 🔗: un enlace a un audio o a un vídeo de YouTube)");
const TEXT_HERE = L("(write or paste the text here; a picture or table can go in with 🔗)", "(escribe o pega aquí el texto; con 🔗 también una imagen o una tabla)");
const JLPT_FORMATS = [
  [L("Vocabulary (文字・語彙)", "Vocabulario (文字・語彙)"), [
    {id: "kanji", tag: "文字・語彙", name: L("Kanji reading (漢字読み)", "Lectura de kanji (漢字読み)"), type: "choice", options: 4,
     prompt: "＿＿＿の言葉の読み方として最もよいものを、１・２・３・４から一つ選びなさい。\n\n" + L("Sentence with the ++word++ underlined", "Frase con la ++palabra++ subrayada")},
    {id: "hyouki", tag: "文字・語彙", name: L("Writing in kanji (表記)", "Escritura en kanji (表記)"), type: "choice", options: 4,
     prompt: "＿＿＿の言葉を漢字で書くとき、最もよいものを、１・２・３・４から一つ選びなさい。\n\n" + L("Sentence with the ++word++ in kana", "Frase con la ++palabra++ en kana")},
    {id: "context", tag: "文字・語彙", name: L("Word in context (文脈規定)", "Palabra en contexto (文脈規定)"), type: "choice", options: 4,
     prompt: "（　　）に入れるのに最もよいものを、１・２・３・４から一つ選びなさい。\n\n" + L("Sentence with a （　　） gap", "Frase con un hueco （　　）")},
    {id: "paraphrase", tag: "文字・語彙", name: L("Closest meaning (言い換え類義)", "Significado más cercano (言い換え類義)"), type: "choice", options: 4,
     prompt: "＿＿＿に意味が最も近いものを、１・２・３・４から一つ選びなさい。\n\n" + L("Sentence with the ++expression++ underlined", "Frase con la ++expresión++ subrayada")},
    {id: "usage", tag: "文字・語彙", name: L("Correct usage (用法)", "Uso correcto (用法)"), type: "choice", options: 4,
     prompt: "次の言葉の使い方として最もよいものを、１・２・３・４から一つ選びなさい。\n\n**" + L("word", "palabra") + "**"},
  ]],
  [L("Grammar (文法)", "Gramática (文法)"), [
    {id: "form", tag: "文法", name: L("Grammar form (文法形式の判断)", "Forma gramatical (文法形式の判断)"), type: "choice", options: 4,
     prompt: "次の文の（　　）に入れるのに最もよいものを、１・２・３・４から一つ選びなさい。\n\n" + L("Sentence with a （　　） gap", "Frase con un hueco （　　）")},
    {id: "star", tag: "文法", name: L("Sentence building ★ (文の組み立て)", "Construir la frase ★ (文の組み立て)"), type: "star",
     prompt: "次の文の ★ に入る最もよいものを、１・２・３・４から一つ選びなさい。"},
    {id: "textgrammar", tag: "文法", name: L("Grammar in a text (文章の文法)", "Gramática en un texto (文章の文法)"), type: "choice", options: 4, passage: TEXT_HERE,
     prompt: "次の文章を読んで、文章全体の内容を考えて、（　１　）の中に入る最もよいものを、１・２・３・４から一つ選びなさい。"},
  ]],
  [L("Reading (読解)", "Lectura (読解)"), [
    {id: "reading", tag: "読解", name: L("Understanding a text (内容理解)", "Comprensión de un texto (内容理解)"), type: "choice", options: 4, passage: TEXT_HERE,
     prompt: "次の文章を読んで、質問に答えなさい。答えは、１・２・３・４から最もよいものを一つ選びなさい。\n\n" + L("Question about the text", "Pregunta sobre el texto")},
    {id: "integrated", tag: "読解", name: L("Comparing two texts (統合理解)", "Comparar dos textos (統合理解)"), type: "choice", options: 4, passage: "**A**\n\n" + TEXT_HERE + "\n\n**B**\n\n" + TEXT_HERE,
     prompt: "次のAとBの文章を読んで、後の質問に答えなさい。答えは、１・２・３・４から最もよいものを一つ選びなさい。"},
    {id: "info", tag: "読解", name: L("Finding information (情報検索)", "Buscar información (情報検索)"), type: "choice", options: 4, passage: TEXT_HERE,
     prompt: "右のページを見て、下の質問に答えなさい。答えは、１・２・３・４から最もよいものを一つ選びなさい。"},
  ]],
  [L("Listening (聴解)", "Comprensión auditiva (聴解)"), [
    {id: "task", tag: "聴解", name: L("Task (課題理解)", "Tarea (課題理解)"), type: "choice", options: 4, plays: 1, autoplay: true, shuffle: false,
     prompt: "まず質問を聞いてください。それから話を聞いて、問題用紙の１から４の中から、最もよいものを一つ選んでください。\n\n" + LISTEN},
    {id: "point", tag: "聴解", name: L("Key point (ポイント理解)", "Punto clave (ポイント理解)"), type: "choice", options: 4, plays: 1, autoplay: true, shuffle: false,
     prompt: "まず質問を聞いてください。そのあと、問題用紙を見てください。読む時間があります。それから話を聞いて、問題用紙の１から４の中から、最もよいものを一つ選んでください。\n\n" + LISTEN},
    {id: "gist", tag: "聴解", name: L("General idea (概要理解)", "Idea general (概要理解)"), type: "choice", options: 4, plays: 1, autoplay: true, shuffle: false, labels: ["1", "2", "3", "4"],
     prompt: "問題用紙に何もいんさつされていません。まず話を聞いてください。それから、質問と選択肢を聞いて、１から４の中から、最もよいものを一つ選んでください。\n\n" + LISTEN},
    {id: "utterance", tag: "聴解", name: L("What to say (発話表現)", "Qué decir (発話表現)"), type: "choice", options: 3, plays: 1, autoplay: true, shuffle: false, labels: ["1", "2", "3"],
     prompt: "絵を見ながら質問を聞いてください。➡（やじるし）の人は何と言いますか。１から３の中から、最もよいものを一つ選んでください。\n\n" + L("(add the picture and the recording with 🔗)", "(añade la imagen y la grabación con 🔗)")},
    {id: "reply", tag: "聴解", name: L("Quick reply (即時応答)", "Respuesta inmediata (即時応答)"), type: "choice", options: 3, plays: 1, autoplay: true, shuffle: false, labels: ["1", "2", "3"],
     prompt: "問題用紙に何もいんさつされていません。まず文を聞いてください。それから、その返事を聞いて、１から３の中から、最もよいものを一つ選んでください。\n\n" + LISTEN},
  ]],
];

// --- the question editor -----------------------------------------------------------------------
const blankQuestion = () => ({
  type: Store.get("bees-practice-prefs", {}).lastType || "choice", prompt: "", explanation: "", source: "", entry: "",
  before: "", pieces: ["", "", "", ""], star: 2, after: "",
  options: [{text: "", correct: true}, {text: "", correct: false}, {text: "", correct: false}], shuffle: true,
  answer: true, text: "", bank: false, distractors: "", answers: [""], chunks: [], pairs: [{left: "", right: ""}, {left: "", right: ""}, {left: "", right: ""}], back: "",
  ...EXTRAS,
});
// Optional settings of a question; a setting left as here is not stored.
const EXTRAS = {passage: "", material: "", hint: "", tags: [], points: 1, seconds: 0, size: "", furigana: "", plays: 0, autoplay: false, layout: "list", tolerance: "normal"};
const COMMON = ["id", "type", "format", "instruction", "grammar", "expression", "levels", "source", "sourceLabel", "entry", "entryLabel", "prompt", "explanation",
                "passage", "material", "hint", "tags", "points", "seconds", "size", "furigana", "plays", "autoplay", "created", "updated"];
const OWN = {choice: ["options", "shuffle", "layout"], truefalse: ["answer"], cloze: ["text", "bank", "distractors", "tolerance"], short: ["answers", "tolerance"],
             order: ["chunks"], match: ["pairs"], card: ["back"], star: ["before", "pieces", "star", "after"]};
const allTags = () => [...new Set(Questions.all().flatMap(q => q.tags || []))].sort((a, b) => a.localeCompare(b, spanish ? "es" : "en"));
function cleanQuestion(draft) {
  const q = {};
  for (const field of [...COMMON, ...OWN[draft.type]]) if (draft[field] !== undefined) q[field] = draft[field];
  if (q.tags) q.tags = [...new Set(q.tags.map(tag => String(tag).trim().replace(/^#/, "")).filter(Boolean))];
  if (typeof q.hint === "string" && !q.hint.trim()) q.hint = "";
  for (const [field, value] of Object.entries(EXTRAS)) if (JSON.stringify(q[field]) === JSON.stringify(value)) delete q[field];
  if (q.options) q.options = q.options.filter(o => o.text.trim());
  if (q.answers) q.answers = q.answers.map(a => a.trim()).filter(Boolean);
  if (q.chunks) q.chunks = q.chunks.map(c => c.trim()).filter(Boolean);
  if (q.pieces) { q.pieces = q.pieces.map(c => String(c).trim()).filter(Boolean); q.star = Math.min(Number(q.star) || 0, Math.max(0, q.pieces.length - 1)); }
  if (q.pairs) q.pairs = q.pairs.filter(p => p.left.trim() && p.right.trim()).map(p => ({left: p.left.trim(), right: p.right.trim()}));
  if (q.material) delete q.passage;
  return q;
}
// More ready-made formats, for media and everyday practice (not JLPT tasks).
// Pitch accent: written {はし:2}, drawn over the kana (see pitchNode).
const PITCH_TYPES = ["平板型（へいばん）· 0", "頭高型（あたまだか）· 1", "中高型（なかだか）", "尾高型（おだか）"];
const PITCH_FORMATS = [L("Pitch accent (アクセント)", "Acento tonal (アクセント)"), [
  {id: "pitch-type", name: L("Word → accent type", "Palabra → tipo de acento"), type: "choice", options: 4, shuffle: false, labels: PITCH_TYPES, tags: ["アクセント"],
   instruction: L("Which accent type does this word have?", "¿Qué tipo de acento tiene esta palabra?"), prompt: "**{箸|はし}**"},
  {id: "pitch-pick", name: L("Word → its accent (one or several)", "Palabra → su acento (uno o varios)"), type: "choice", options: 3, shuffle: true, tags: ["アクセント"],
   labels: ["{はし:0}", "{はし:1}", "{はし:2}"],
   instruction: L("How is this word said? Some words have more than one accepted accent: mark them all.", "¿Cómo se dice esta palabra? Algunas tienen más de un acento aceptado: márcalos todos."),
   prompt: "**{橋|はし}**"},
  {id: "pitch-which", name: L("Accent type → which words", "Tipo de acento → qué palabras"), type: "choice", options: 4, shuffle: true, tags: ["アクセント"],
   instruction: L("Which of these words have this accent? There may be several.", "¿Cuáles de estas palabras tienen este acento? Puede haber varias."),
   prompt: L("**尾高型** (odaka): low, high to the end, and the particle falls. Example: {はなが:2}", "**尾高型** (odaka): baja, alta hasta el final y la partícula cae. Ejemplo: {はなが:2}")},
  {id: "pitch-number", name: L("Write the accent number", "Escribe el número de acento"), type: "short", tolerance: "normal", tags: ["アクセント"],
   instruction: L("Write the accent number (0 = heiban; otherwise, the mora after which it falls).", "Escribe el número de acento (0 = 平板; si no, la mora tras la que baja)."),
   prompt: "**{雨|あめ}**"},
  {id: "pitch-listen", name: L("Listen → which accent", "Escucha → qué acento"), type: "choice", options: 3, plays: 2, shuffle: false, tags: ["アクセント"],
   labels: ["{はし:0}", "{はし:1}", "{はし:2}"],
   instruction: L("Listen and choose the accent you hear.", "Escucha y elige el acento que oyes."), prompt: LISTEN},
  {id: "pitch-pairs", name: L("Minimal pairs (listen and match)", "Pares mínimos (escucha y relaciona)"), type: "match", plays: 2, tags: ["アクセント"],
   instruction: L("Listen to each recording and match it with its word: they sound alike, only the accent changes.", "Escucha cada grabación y únela con su palabra: suenan igual, solo cambia el acento."),
   prompt: L("For example 箸・橋・端 ({はし:1} · {はし:2} · {はし:0}). Put each recording (🔗) on the left.", "Por ejemplo 箸・橋・端 ({はし:1} · {はし:2} · {はし:0}). Pon cada grabación (🔗) a la izquierda.")},
]];
// Classic exercises beyond the JLPT's own formats.
const DRILL_FORMATS = [L("Grammar drills", "Ejercicios de gramática"), [
  {id: "drill-fix", name: L("Find the mistake (誤文訂正)", "Encuentra el error (誤文訂正)"), type: "choice", options: 4, shuffle: false,
   instruction: L("One of the underlined parts is wrong. Which one?", "Una de las partes subrayadas es incorrecta. ¿Cuál?"),
   prompt: L("A sentence with four ++underlined++ parts; the options are those parts.", "Una frase con cuatro partes ++subrayadas++; las opciones son esas partes.")},
  {id: "drill-particles", name: L("Particles", "Partículas"), type: "cloze", tolerance: "normal",
   instruction: L("Fill in the right particle.", "Completa con la partícula correcta."), text: "私[は]毎朝コーヒー[を]飲みます。"},
  {id: "drill-transform", name: L("Transform the sentence", "Transforma la frase"), type: "short", tolerance: "normal",
   instruction: L("Rewrite the sentence with the form asked for.", "Reescribe la frase con la forma que se pide."),
   prompt: "雨が降る。→ **〜そうだ**"},
  {id: "drill-reading", name: L("Write the reading", "Escribe la lectura"), type: "short", tolerance: "normal",
   instruction: L("Write the reading of the underlined word in hiragana.", "Escribe en hiragana la lectura de la palabra subrayada."),
   prompt: L("Sentence with the ++word++ underlined", "Frase con la ++palabra++ subrayada")},
  {id: "drill-order", name: L("Put the sentence in order", "Ordena la frase"), type: "order",
   instruction: L("Put the pieces in order to make the sentence.", "Ordena los fragmentos para formar la frase.")},
  {id: "drill-reply", name: L("The right reply", "La respuesta adecuada"), type: "choice", options: 3, shuffle: true,
   instruction: L("Read what the person says and choose the most natural reply.", "Lee lo que dice la persona y elige la respuesta más natural."),
   passage: "A：（" + L("what the person says", "lo que dice la persona") + "）", prompt: "B：（　　）"},
  {id: "drill-keigo", name: L("Into keigo (敬語)", "Pasar a keigo (敬語)"), type: "short", tolerance: "normal",
   instruction: L("Rewrite it in respectful (尊敬語) or humble (謙譲語) language, as asked.", "Reescríbela en lenguaje respetuoso (尊敬語) o humilde (謙譲語), según se pida."),
   prompt: "先生が来る。→ **尊敬語**"},
  {id: "drill-meaning", name: L("What does it mean?", "¿Qué significa?"), type: "short", tolerance: "loose",
   instruction: L("Translate the sentence.", "Traduce la frase."), prompt: L("Japanese sentence", "Frase en japonés")},
]];
const MORE_FORMATS = [L("Media and more", "Multimedia y más"), [
  {id: "video", name: L("Video with questions", "Vídeo con preguntas"), type: "choice", options: 3, shuffle: true,
   instruction: L("Watch the video and answer.", "Mira el vídeo y responde."), passage: L("(the video, with 🔗)", "(el vídeo, con 🔗)"),
   prompt: L("Question about the video", "Pregunta sobre el vídeo")},
  {id: "listenpick", name: L("Listen and choose", "Escucha y elige"), type: "choice", options: 3, plays: 2, shuffle: false,
   instruction: "音声を聞いて、正しいものを一つ選んでください。", prompt: LISTEN},
  {id: "dictation", name: L("Dictation", "Dictado"), type: "short", plays: 3, tolerance: "loose",
   instruction: "音声を聞いて、聞こえた文を書いてください。", prompt: LISTEN},
  {id: "shadowing", name: L("Shadowing (repeat aloud)", "Shadowing (repetir en voz alta)"), type: "card", autoplay: true,
   instruction: L("Listen, say it aloud, then turn the card to compare.", "Escucha, repítelo en voz alta y luego gira la tarjeta para comparar."), prompt: LISTEN},
  {id: "picture", name: L("Picture: what is it?", "Imagen: ¿qué es?"), type: "choice", options: 4, layout: "grid", shuffle: true,
   instruction: "絵を見て、正しいものを一つ選んでください。", prompt: L("(the picture, with 🔗)", "(la imagen, con 🔗)")},
  {id: "translate", name: L("Translate into Japanese", "Traducir al japonés"), type: "short", tolerance: "normal",
   instruction: L("Translate into Japanese.", "Traduce al japonés."), prompt: L("Sentence to translate", "Frase que hay que traducir")},
  {id: "conjugate", name: L("Conjugation", "Conjugación"), type: "cloze", tolerance: "normal",
   instruction: "（　）の中の言葉を正しい形にしてください。", text: "毎日、日本語を[勉強して]います。（勉強する）"},
]];

// --- Formats -------------------------------------------------------------------------------------
// A format is a reusable setup for questions: a type, an instruction shown above the question,
// and settings (plays, time, points, shuffling…). A question linked to one (q.format) takes all of
// that and changes with it; unlinked, it keeps what it had and is fully editable again.
// The ready-made ones (JLPT and more) can be edited or deleted too, and restored.
const FORMATS_KEY = "bees-formats";
const FORMAT_COMMON = ["plays", "autoplay", "seconds", "points", "size", "furigana"];
const FORMAT_OWN = {choice: ["shuffle", "layout"], cloze: ["tolerance"], short: ["tolerance"]};
const formatKeys = type => [...FORMAT_COMMON, ...(FORMAT_OWN[type] || [])];
const FORMAT_DEFAULTS = {plays: 0, autoplay: false, seconds: 0, points: 1, size: "", furigana: "", shuffle: true, layout: "list", tolerance: "normal"};
const Formats = {
  data: {v: 1, formats: {}, hidden: []},
  load() {
    const data = Store.get(FORMATS_KEY);
    this.data = data && data.formats ? data : {v: 1, formats: {}, hidden: []};
    this.data.hidden ||= [];
    this.cache = null;
  },
  save() { this.cache = null; return Store.set(FORMATS_KEY, this.data); },
  // The ready-made formats, with their instruction apart from the example text.
  defaults() {
    if (this.built) return this.built;
    const list = [];
    for (const [group, formats] of [...JLPT_FORMATS, MORE_FORMATS, PITCH_FORMATS, DRILL_FORMATS]) {
      for (const f of formats) {
        const jlpt = !!f.tag;
        const [instruction, ...rest] = jlpt ? f.prompt.split("\n\n") : [f.instruction, f.prompt || ""];
        list.push({id: f.id, name: f.name, group, type: f.type, instruction: instruction || "", tags: jlpt ? ["JLPT", f.tag] : f.tags || [],
                   options: f.options || 0, labels: f.labels || [], prompt: rest.join("\n\n"), passage: f.passage || "", text: f.text || "",
                   ...Object.fromEntries(formatKeys(f.type).filter(key => f[key] !== undefined).map(key => [key, f[key]])), builtin: true});
      }
    }
    return (this.built = list);
  },
  isDefault(id) { return this.defaults().some(f => f.id === id); },
  all() {
    if (this.cache) return this.cache;
    const hidden = new Set(this.data.hidden);
    const list = this.defaults().filter(f => !hidden.has(f.id)).map(f => this.data.formats[f.id] ? {...f, ...this.data.formats[f.id], builtin: true} : f);
    for (const f of Object.values(this.data.formats)) if (!this.isDefault(f.id)) list.push(f);
    return (this.cache = list);
  },
  get(id) { return id ? this.all().find(f => f.id === id) || null : null; },
  groups() { return [...new Set(this.all().map(f => f.group || L("My formats", "Mis formatos")))]; },
  questions(id) { return Questions.all().filter(q => q.format === id); },
  edited(id) { return this.isDefault(id) && !!this.data.formats[id]; },
  // Saves a format and brings its questions up to date.
  put(f) {
    const before = this.get(f.id);
    f.updated = Date.now();
    this.data.formats[f.id] = f;
    this.data.hidden = this.data.hidden.filter(id => id !== f.id);
    this.save();
    this.sync(f.id, before);
  },
  // Deleting a format unlinks its questions: they keep their type, instruction and settings.
  remove(id) {
    for (const q of this.questions(id)) { this.unlink(q); q.updated = Date.now(); }
    Questions.save();
    delete this.data.formats[id];
    if (this.isDefault(id) && !this.data.hidden.includes(id)) this.data.hidden.push(id);
    this.save();
  },
  restoreDefaults() {
    const changed = this.defaults().filter(f => this.data.formats[f.id] || this.data.hidden.includes(f.id)).map(f => [f.id, this.get(f.id)]);
    for (const [id] of changed) delete this.data.formats[id];
    this.data.hidden = [];
    this.save();
    for (const [id, before] of changed) this.sync(id, before);
  },
  // Writes the format into a question: type, instruction, settings and tags. `fresh`: a new
  // question also gets the format's example text, options and reading text.
  apply(q, f, {fresh = false, before = null} = {}) {
    q.format = f.id;
    q.type = f.type;
    const own = (q.prompt || "").trim();
    for (const old of [f.instruction, before && before.instruction, q.instruction]) {
      const text = (old || "").trim();
      if (text && own.startsWith(text)) { q.prompt = own.slice(text.length).trim(); break; }
    }
    if ((f.instruction || "").trim()) q.instruction = f.instruction; else delete q.instruction;
    for (const key of formatKeys(f.type)) {
      const value = f[key] ?? FORMAT_DEFAULTS[key];
      if (key in EXTRAS && JSON.stringify(value) === JSON.stringify(EXTRAS[key])) delete q[key]; else q[key] = value;
    }
    const gone = new Set((before && before.tags || []).filter(tag => !(f.tags || []).includes(tag)));
    q.tags = [...new Set([...(q.tags || []).filter(tag => !gone.has(tag)), ...(f.tags || [])])];
    if (fresh) {
      if (!(q.prompt || "").trim()) q.prompt = f.prompt || "";
      if (f.passage && !(q.passage || "").trim()) q.passage = f.passage;
      if (f.text && !(q.text || "").trim()) q.text = f.text;
      if (f.type === "choice") {
        const n = f.options || 4;
        const kept = (q.options || []).filter(o => String(o.text || "").trim());
        q.options = Array.from({length: Math.max(n, kept.length)}, (_, i) => kept[i] || {text: (f.labels || [])[i] || "", correct: false});
      }
      if (f.type === "star" && !(q.pieces || []).some(p => String(p).trim())) { q.pieces = ["", "", "", ""]; q.star = 2; }
    }
    // Fixed options: every question has the format's, and only marks which are right. A mark
    // stays with its text, or with its place when the format renamed the option.
    if (f.type === "choice" && f.fixed && (f.labels || []).length >= 2) {
      const old = q.options || [];
      const was = before && before.fixed ? before.labels || [] : [];
      q.options = f.labels.map((text, i) => {
        const same = old.find(o => o.text === text) || (was[i] !== undefined ? old.find(o => o.text === was[i]) : null);
        return {text, correct: !!(same && same.correct)};
      });
    }
    return q;
  },
  // A question taken out of its format keeps everything; the instruction joins its text.
  unlink(q) {
    if ((q.instruction || "").trim()) q.prompt = [q.instruction.trim(), (q.prompt || "").trim()].filter(Boolean).join("\n\n");
    delete q.instruction;
    delete q.format;
    return q;
  },
  sync(id, before = null) {
    const f = this.get(id);
    const list = this.questions(id);
    if (!list.length) return;
    for (const q of list) {
      if (f && q.type === f.type) this.apply(q, f, {before}); else this.unlink(q);
      q.updated = Date.now();
    }
    Questions.save();
  },
  // Questions linked before formats could change (or imported): their settings follow the format.
  migrate() {
    let changed = false;
    for (const q of Questions.all()) {
      if (!q.format) continue;
      const f = this.get(q.format);
      const next = JSON.parse(JSON.stringify(q));
      if (f && q.type === f.type) this.apply(next, f); else this.unlink(next);
      if (JSON.stringify(next) === JSON.stringify(q)) continue;
      Questions.data.questions[q.id] = next;
      changed = true;
    }
    if (changed) Questions.save();
  },
  newId() { return "fmt-" + newId(); },
};
Formats.load();
Formats.migrate();

// What you answered, per question (practices and exams): times answered, times wrong, when, and
// whether the last answer was right. It decides what a practice asks first.
const ANSWERS_KEY = "bees-answers";
// Per question: how many times you answered it (n), how many wrong, when (last), whether the
// last one was right (ok) and the last 20 as 1/0 (h). Its success rate is right / answered.
const Answers = {
  data: {v: 1, q: {}},
  version: 0,
  load() { const data = Store.get(ANSWERS_KEY); this.data = data && data.q ? data : {v: 1, q: {}}; this.version++; },
  save() { this.version++; return Store.set(ANSWERS_KEY, this.data); },
  get(id) { return this.data.q[id] || null; },
  record(list) {
    const now = Date.now();
    for (const {id, correct} of list) {
      if (!id || id === "preview" || !Questions.get(id)) continue;
      const a = this.data.q[id] ||= {n: 0, wrong: 0, last: 0, ok: true};
      a.n++;
      if (!correct) a.wrong++;
      a.last = now;
      a.ok = !!correct;
      a.h = ((a.h || "") + (correct ? "1" : "0")).slice(-20);
    }
    this.save();
  },
  // new: never answered; missed: wrong the last time; shaky: right now, wrong before; known.
  state(id) { const a = this.get(id); return !a ? "new" : !a.ok ? "missed" : a.wrong ? "shaky" : "known"; },
  // Success rate, 0–100, or null if never answered.
  rate(id) { const a = this.get(id); return a && a.n ? Math.round(100 * Math.max(0, a.n - (a.wrong || 0)) / a.n) : null; },
  // In bands, for filters: new, low (under 50 %), mid (50–79 %), high (80 % or more).
  band(id) { const rate = this.rate(id); return rate === null ? "new" : rate < 50 ? "low" : rate < 80 ? "mid" : "high"; },
  // The average rate of a list (of those answered), or null.
  average(list) { const rates = list.map(q => this.rate(q.id)).filter(rate => rate !== null); return rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null; },
  count() { return Object.keys(this.data.q).length; },
};
const BANDS = {new: L("Never answered", "Sin responder"), low: L("Under 50 %", "Menos del 50 %"), mid: L("50–79 %", "Del 50 al 79 %"), high: L("80 % or more", "80 % o más")};
const STATES = {new: L("Never answered", "Sin responder"), missed: L("Missed last time", "Fallada la última vez"),
                shaky: L("Right last time, missed before", "Acertada la última vez, fallada antes"), known: L("Always right", "Siempre acertada")};
// A small "72 %" with its colour, and the detail in its tooltip.
function rateNode(q, className = "q-rate") {
  const a = Answers.get(q.id), rate = Answers.rate(q.id);
  if (rate === null) return null;
  const node = element("span", `${className} ${Answers.band(q.id)}`, `${rate} %`);
  const right = a.n - (a.wrong || 0);
  node.title = L(`Success rate: ${right} of ${a.n} right`, `Acierto: ${right} de ${a.n} bien`) + " · " +
               (a.ok ? L("right last time", "acertada la última vez") : L("missed last time", "fallada la última vez")) + (a.last ? ` (${when(a.last)})` : "") +
               (a.h && a.h.length > 1 ? "\n" + [...a.h].map(c => (c === "1" ? "●" : "○")).join("") : "");
  return node;
}

// A bank's filter: every condition you set must hold; within one, any of its values will do.
// {levels, tags, types, formats, grammars, states: [...], min, max: success rate %, days: not
// answered for that many days, text: words in the question}.
// The name of a question's source ("" when it has none), as its questions show it.
function sourceName(id) {
  if (!id) return L("No source", "Sin fuente");
  const q = Questions.all().find(q => q.source === id && q.sourceLabel);
  return q ? q.sourceLabel : id;
}
// Sources used by questions: [[id, name, count]], most used first.
function usedSources(list) {
  const counts = new Map();
  for (const q of list) counts.set(q.source || "", (counts.get(q.source || "") || 0) + 1);
  return [...counts].map(([id, n]) => [id, sourceName(id), n]).sort((a, b) => (!a[0]) - (!b[0]) || b[2] - a[2] || a[1].localeCompare(b[1]));
}
// bankSet(id): the question ids of a bank ("*": of every bank); a bank's own filter passes its own.
const bankSetNow = id => id === "*" ? Banks.banked() : new Set(Banks.ids(Banks.get(id)));
function ruleMatches(q, rule, bankSet = bankSetNow) {
  const any = (wanted, values) => !wanted || !wanted.length || values.some(value => wanted.includes(value));
  if (!any(rule.sources, [q.source || ""])) return false;
  if (!any(rule.levels, q.levels && q.levels.length ? q.levels : [""])) return false;
  if (!any(rule.tags, q.tags || [])) return false;
  if (!any(rule.types, [q.type])) return false;
  if (!any(rule.formats, [q.format || ""])) return false;
  // Shared material: one of them, any ("*") or none ("").
  const material = q.material && Materials.get(q.material) ? q.material : "";
  if (!any(rule.materials, material ? [material, "*"] : [""])) return false;
  if (!any(rule.grammars, [q.grammar || ""])) return false;
  if (!any(rule.states, [Answers.state(q.id)])) return false;
  if (rule.min != null || rule.max != null) {
    const rate = Answers.rate(q.id);
    if (rate === null || (rule.min != null && rate < rule.min) || (rule.max != null && rate > rule.max)) return false;
  }
  // In a bank: one of them, any ("*") or none ("").
  if (rule.banks && rule.banks.length && !rule.banks.some(id => id === "" ? !bankSet("*").has(q.id) : bankSet(id).has(q.id))) return false;
  if (rule.days) { const a = Answers.get(q.id); if (a && Date.now() - (a.last || 0) < rule.days * DAY) return false; }
  if (rule.text && !fold(rule.text).split(" ").filter(Boolean).every(word => searchText(q).includes(word))) return false;
  return true;
}
// A filter in a few words: "N3 · #partículas · acierto < 50 %".
function ruleText(rule = {}) {
  const parts = [];
  const names = (list, show) => list && list.length ? parts.push(list.map(show).join(L(" or ", " o "))) : 0;
  names(rule.levels, v => v || L("no level", "sin nivel"));
  names(rule.tags, v => "#" + v);
  names(rule.types, v => (TYPES[v] || {name: v}).name);
  names(rule.formats, v => v ? "◇ " + (Formats.get(v) || {name: v}).name : L("no format", "sin formato"));
  names(rule.materials, v => v === "*" ? L("with shared material", "con material compartido") : v ? "📄 " + Materials.name(Materials.get(v)) : L("no shared material", "sin material compartido"));
  names(rule.grammars, v => v ? (Questions.all().find(q => q.grammar === v) || {}).expression || v : L("no grammar", "sin gramática"));
  names(rule.sources, v => v ? sourceName(v) : L("no source", "sin fuente"));
  names(rule.banks, v => v === "*" ? L("in some bank", "en algún banco") : v ? "🗂 " + ((Banks.get(v) || {}).name || L("deleted bank", "banco eliminado")) : L("in no bank", "sin banco"));
  names(rule.states, v => STATES[v].toLowerCase());
  if (rule.min != null && rule.max != null) parts.push(L(`success ${rule.min}–${rule.max} %`, `acierto ${rule.min}–${rule.max} %`));
  else if (rule.max != null) parts.push(L(`success under ${rule.max + 1} %`, `acierto < ${rule.max + 1} %`));
  else if (rule.min != null) parts.push(L(`success ${rule.min} % or more`, `acierto ≥ ${rule.min} %`));
  if (rule.days) parts.push(L(`not answered for ${rule.days} days`, `sin responder en ${rule.days} día${rule.days === 1 ? "" : "s"}`));
  if (rule.text) parts.push(`«${rule.text}»`);
  return parts.join(" · ") || L("every question", "todas las preguntas");
}
// Writing or changing a filter: what it looks for, and what it finds now, as you go.
// mine: offer "★ Save in My filters too" (onSave then gets the saved filter's id as `saved`).
function filterEditor({title, name = "", rule = {}, onSave, saveLabel = L("Save", "Guardar"), mine = false}) {
  const all = Questions.all();
  const r = JSON.parse(JSON.stringify(rule));
  const box = element("div", "fe-filter pd");
  const nameInput = element("input", "qe-input");
  nameInput.value = name;
  nameInput.placeholder = L("Name (optional): e.g. My weak N3", "Nombre (opcional): p. ej. Mis flojas de N3");
  nameInput.setAttribute("aria-label", L("Name of the filter", "Nombre del filtro"));
  const row = (label, content, help) => {
    const node = element("div", "pd-row");
    const body = element("div", "fe-body");
    body.append(content);
    if (help) body.append(element("p", "qe-help", help));
    node.append(element("span", "pd-label", label), body);
    return node;
  };
  const pills = (field, values) => {
    const group = element("div", "pd-pills");
    for (const [value, label, n] of values) {
      const pill = btn("pd-pill", label + (n === undefined ? "" : ` (${n})`));
      const sync = () => pill.setAttribute("aria-pressed", String((r[field] || []).includes(value)));
      pill.addEventListener("click", () => {
        const list = r[field] ||= [];
        const at = list.indexOf(value);
        at < 0 ? list.push(value) : list.splice(at, 1);
        if (!list.length) delete r[field];
        sync(); count();
      });
      sync();
      group.append(pill);
    }
    return group;
  };
  const used = (values, show) => {
    const counts = new Map();
    for (const q of all) for (const value of values(q)) counts.set(value, (counts.get(value) || 0) + 1);
    return [...counts].map(([value, n]) => [value, show(value), n]);
  };
  box.append(row(L("Name", "Nombre"), nameInput));
  // How you did
  box.append(row(L("How you did", "Cómo te fue"), pills("states", Object.entries(STATES).map(([value, label]) => [value, label, all.filter(q => Answers.state(q.id) === value).length]))));
  const rates = element("div", "pd-pills fe-rates");
  const min = element("input", "qe-input qe-number");
  const max = element("input", "qe-input qe-number");
  for (const [input, value] of [[min, r.min], [max, r.max]]) { input.type = "number"; input.min = "0"; input.max = "100"; input.value = value ?? ""; }
  min.placeholder = "0"; max.placeholder = "100";
  min.setAttribute("aria-label", L("From (%)", "Desde (%)"));
  max.setAttribute("aria-label", L("To (%)", "Hasta (%)"));
  const presets = [[L("Any", "Cualquiera"), null, null], [L("Under 50 %", "Menos del 50 %"), null, 49], [L("Under 80 %", "Menos del 80 %"), null, 79], [L("80 % or more", "80 % o más"), 80, null]];
  const presetPills = presets.map(([label, lo, hi]) => {
    const pill = btn("pd-pill", label);
    pill.addEventListener("click", () => { min.value = lo ?? ""; max.value = hi ?? ""; readRates(); });
    return [pill, lo, hi];
  });
  const readRates = () => {
    const lo = min.value === "" ? null : Math.max(0, Math.min(100, Math.round(Number(min.value))));
    const hi = max.value === "" ? null : Math.max(0, Math.min(100, Math.round(Number(max.value))));
    if (lo === null) delete r.min; else r.min = lo;
    if (hi === null) delete r.max; else r.max = hi;
    for (const [pill, a, b] of presetPills) pill.setAttribute("aria-pressed", String((r.min ?? null) === a && (r.max ?? null) === b));
    count();
  };
  min.addEventListener("input", readRates);
  max.addEventListener("input", readRates);
  const custom = element("span", "fe-range");
  custom.append(L("from ", "de "), min, L(" to ", " a "), max, " %");
  rates.append(...presetPills.map(([pill]) => pill), custom);
  box.append(row(L("Success rate", "Acierto"), rates, L("Only questions you have answered; a rate counts every time you answered.", "Solo las que has respondido alguna vez; cuenta todas las veces que la respondiste.")));
  const days = element("select", "qe-input fe-days");
  for (const [value, label] of [[0, L("Any time", "Da igual")], [1, L("1 day", "1 día")], [3, L("3 days", "3 días")], [7, L("a week", "una semana")], [14, L("2 weeks", "2 semanas")], [30, L("a month", "un mes")]]) {
    days.append(Object.assign(element("option", "", label), {value: String(value)}));
  }
  days.value = String(r.days || 0);
  days.addEventListener("change", () => { const n = Number(days.value); if (n) r.days = n; else delete r.days; count(); });
  box.append(row(L("Not answered for at least", "Sin responder desde hace al menos"), days));
  // What the questions are
  const levels = used(q => q.levels && q.levels.length ? q.levels : [""], v => v || L("No level", "Sin nivel")).sort((a, b) => (LEVELS.indexOf(a[0]) + 1 || 9) - (LEVELS.indexOf(b[0]) + 1 || 9));
  if (levels.length) box.append(row(L("Level", "Nivel"), pills("levels", levels)));
  const tags = used(q => q.tags || [], v => "#" + v).sort((a, b) => b[2] - a[2]);
  if (tags.length) box.append(row(L("Tag", "Etiqueta"), pills("tags", tags)));
  const types = used(q => [q.type], v => `${(TYPES[v] || {}).icon || ""} ${(TYPES[v] || {name: v}).name}`);
  if (types.length > 1) box.append(row(L("Type", "Tipo"), pills("types", types)));
  const formats = used(q => [q.format || ""], v => v ? "◇ " + (Formats.get(v) || {name: v}).name : L("No format", "Sin formato"));
  if (formats.length > 1) box.append(row(L("Format", "Formato"), pills("formats", formats)));
  const materialOf = q => q.material && Materials.get(q.material) ? q.material : "";
  if (Materials.all().length) {
    const withAny = all.filter(q => materialOf(q)).length;
    const materials = [["*", L("Any material", "Con cualquier material"), withAny], ["", L("No material", "Sin material"), all.length - withAny],
                       ...Materials.all().map(m => [m.id, "📄 " + Materials.name(m), all.filter(q => materialOf(q) === m.id).length])];
    box.append(row(L("Shared material", "Material compartido"), pills("materials", materials)));
  }
  const grammars = used(q => [q.grammar || ""], v => v ? (all.find(q => q.grammar === v) || {}).expression || v : L("No grammar", "Sin gramática")).sort((a, b) => a[1].localeCompare(b[1], "ja"));
  if (grammars.length > 1) {
    const holder = element("div", "fe-grammars");
    const find = element("input", "qe-input");
    find.type = "search";
    find.placeholder = L("Find a grammar point…", "Buscar una gramática…");
    const group = pills("grammars", grammars);
    for (const pill of group.children) pill.lang = "ja";
    find.addEventListener("input", () => { const needle = fold(find.value); [...group.children].forEach((pill, i) => { pill.hidden = needle && !fold(grammars[i][1]).includes(needle); }); });
    holder.append(find, group);
    box.append(row(L("Grammar point", "Gramática"), holder));
  }
  if (Banks.all().length) {
    const banked = Banks.banked();
    const inBanks = [["*", L("In some bank", "En algún banco"), all.filter(q => banked.has(q.id)).length], ["", L("In no bank", "Sin banco"), all.filter(q => !banked.has(q.id)).length],
                     ...Banks.all().map(b => [b.id, "🗂 " + (b.name || L("Untitled bank", "Banco sin nombre")), Banks.ids(b).length])];
    box.append(row(L("Bank", "Banco"), pills("banks", inBanks)));
  }
  const sources = usedSources(all);
  if (sources.length > 1) box.append(row(L("Source", "Fuente"), pills("sources", sources), L("The source the question was written from; pick one or several.", "La fuente de la que sale la pregunta; elige una o varias.")));
  const text = element("input", "qe-input");
  text.type = "search";
  text.value = r.text || "";
  text.placeholder = L("Words in the question or its answer", "Palabras de la pregunta o su respuesta");
  text.addEventListener("input", () => { if (text.value.trim()) r.text = text.value.trim(); else delete r.text; count(); });
  box.append(row(L("Contains", "Contiene"), text));
  // What it finds now
  const found = element("div", "fe-found");
  const foot = element("div", "pd-foot fe-foot");
  const now = element("p", "fe-found-head");
  const cancel = btn("quiz-secondary", L("Cancel", "Cancelar"));
  const save = btn("quiz-primary", saveLabel);
  const keep = btn("quiz-secondary", "★ " + L("Also in My filters", "También en Mis filtros"), L("Save it in My filters too, to use it in other places; this bank follows its changes", "Guardarlo también en Mis filtros, para usarlo en otros sitios; este banco seguirá sus cambios"));
  foot.append(now, ...(mine ? [keep] : []), cancel, save);
  box.append(found, foot);
  function count() {
    const list = all.filter(q => ruleMatches(q, r));
    found.replaceChildren();
    now.replaceChildren(element("strong", "", questionCount(list.length)), " " + L("now", "ahora") + " · " + ruleText(r));
    found.append(element("span", "pd-label", L("Some of them", "Algunas")));
    const some = element("ul", "fe-found-list");
    for (const q of list.slice(0, 4)) some.append(element("li", "", promptText(q).slice(0, 90)));
    if (list.length > 4) some.append(element("li", "fe-more", L(`…and ${list.length - 4} more`, `…y ${list.length - 4} más`)));
    found.append(some);
  }
  readRates();
  const close = modal(title, box, {wide: true});
  cancel.addEventListener("click", () => close());
  save.addEventListener("click", () => { close(); onSave({name: nameInput.value.trim().slice(0, 80), rule: r}); });
  keep.addEventListener("click", () => {
    const named = nameInput.value.trim() || (prompt(L("Name of the filter", "Nombre del filtro"), ruleText(r)) || "").trim();
    if (!named) return;
    const saved = SavedFilters.put({kind: "questions", name: named, rule: r});
    close();
    onSave({name: named.slice(0, 80), rule: r, saved: saved.id});
  });
  setTimeout(() => nameInput.focus(), 0);
}

// --- "My filters" ------------------------------------------------------------------------------
// Named filters (questions, grammar points, sources) called up wherever they fit: a ★ menu
// next to each place's own filters, and one place to make, change or delete them.
const FILTER_KIND_NAMES = () => ({questions: L("Questions", "Preguntas"), grammars: L("Grammar points", "Gramáticas"), banks: L("Banks", "Bancos"), sources: L("Sources", "Fuentes")});
const BANK_PART_NAMES = () => ({items: L("questions chosen one by one", "preguntas elegidas una a una"), bank: L("other banks", "otros bancos"), group: L("groups of banks", "grupos de bancos"),
                                grammar: L("grammar points", "gramáticas"), format: L("formats", "formatos"), material: L("shared materials", "materiales compartidos"), filter: L("filters", "filtros")});
function bankRuleText(rule = {}) {
  const parts = [];
  if (rule.colors && rule.colors.length) parts.push(rule.colors.map(c => "●").join("") + " " + L("colour", "color"));
  if (rule.kinds && rule.kinds.length) parts.push(L("with ", "con ") + rule.kinds.map(k => BANK_PART_NAMES()[k] || k).join(L(" or ", " o ")));
  if (rule.sizeMin != null && rule.sizeMax != null) parts.push(rule.sizeMin === rule.sizeMax ? L(`${rule.sizeMin} questions`, `${rule.sizeMin} preguntas`) : L(`${rule.sizeMin}–${rule.sizeMax} questions`, `de ${rule.sizeMin} a ${rule.sizeMax} preguntas`));
  else if (rule.sizeMax === 0) parts.push(L("empty", "vacíos"));
  else if (rule.sizeMax != null) parts.push(L(`up to ${rule.sizeMax} questions`, `hasta ${rule.sizeMax} preguntas`));
  else if (rule.sizeMin != null) parts.push(L(`${rule.sizeMin} questions or more`, `${rule.sizeMin} preguntas o más`));
  if (rule.recent) parts.push(L(`changed in the last ${rule.recent} days`, `cambiados en los últimos ${rule.recent} días`));
  if (rule.text) parts.push(`«${rule.text}»`);
  return parts.join(" · ") || L("every bank", "todos los bancos");
}
const STUDY_NAMES = () => ({pending: L("Not studied", "Sin estudiar"), progress: L("In progress", "En progreso"), studied: L("Studied", "Estudiadas"), later: L("To review", "Para repasar")});
function grammarRuleText(rule = {}) {
  const parts = [];
  const names = (list, show) => list && list.length ? parts.push(list.map(show).join(L(" or ", " o "))) : 0;
  names(rule.levels, v => v || L("no level", "sin nivel"));
  names(rule.study, v => (STUDY_NAMES()[v] || v).toLowerCase());
  names(rule.sources, v => SourceNames.label(v));
  if ((rule.has || []).includes("notes")) parts.push(L("with notes", "con notas"));
  if ((rule.has || []).includes("questions")) parts.push(L("with questions", "con preguntas"));
  if (rule.text) parts.push(`«${rule.text}»`);
  return parts.join(" · ") || L("every grammar point", "todas las gramáticas");
}
function sourcesRuleText(rule = {}) {
  const show = rule.show || [];
  if (!show.length) return L("every source", "todas las fuentes");
  return show.slice(0, 4).map(name => SourceNames.label(name)).join(", ") + (show.length > 4 ? L(` and ${show.length - 4} more`, ` y ${show.length - 4} más`) : "");
}
const describeFilter = f => f.kind === "grammars" ? grammarRuleText(f.rule) : f.kind === "sources" ? sourcesRuleText(f.rule) : f.kind === "banks" ? bankRuleText(f.rule) : ruleText(f.rule);
const filterUses = f => f.kind === "questions" ? Banks.all().filter(bank => (bank.include || []).some(ref => ref.kind === "filter" && ref.saved === f.id))
  : f.kind === "banks" ? Banks.groups().filter(group => (group.filters || []).includes(f.id)) : [];
// The ★ menu: apply one (apply(filter) / apply(null) to stop), save what is on screen
// (current(): its rule), and manage them all.
// One or several of "My filters" (several: `apply` gets the list; a source set is one at a time).
function savedFilterMenu(kind, {active = () => [], apply = () => {}, current = null} = {}) {
  const single = kind === "sources";
  const chosen = () => filterIds(active()).map(id => SavedFilters.get(id)).filter(f => f.kind === kind);
  const menu = Transfer.menu("★", () => {
    const list = SavedFilters.all(kind);
    const on = chosen();
    const isOn = f => on.some(x => x.id === f.id);
    const items = [{questions: L("Your question filters", "Tus filtros de preguntas"), grammars: L("Your grammar filters", "Tus filtros de gramáticas"), banks: L("Your bank filters", "Tus filtros de bancos"),
                    sources: L("Your source sets", "Tus conjuntos de fuentes")}[kind] + (single ? "" : L(" · tick one or several", " · marca uno o varios"))];
    if (!list.length) items.push([L("None yet", "Aún no hay ninguno"), () => {}, {disabled: true, help: current ? L("Save what you have on screen, or make one in Manage.", "Guarda lo que tienes en pantalla o crea uno en Gestionar.") : ""}]);
    let baseHead = false;
    for (const f of list) {
      if (f.base && !baseHead) { baseHead = true; if (list.some(x => !x.base)) items.push(null); items.push(L("Ready-made", "De base")); }
      items.push([(isOn(f) ? "✓ " : "★ ") + f.name, () => {
        if (single) apply(isOn(f) ? null : f);
        else apply(isOn(f) ? on.filter(x => x.id !== f.id) : [...on, f]);
        menu.refresh();
      }, {help: describeFilter(f), keep: !single}]);
    }
    if (on.length) items.push(["✕ " + (on.length === 1 ? L(`Stop using “${on[0].name}”`, `Dejar de usar «${on[0].name}»`) : L(`Stop using all ${on.length}`, `Dejar de usar los ${on.length}`)),
                               () => { apply(single ? null : []); menu.refresh(); }]);
    items.push(null);
    if (current) items.push(["＋ " + L("Save what is on screen…", "Guardar lo que hay en pantalla…"), () => {
      const rule = current();
      const name = (prompt(L("Name of the filter", "Nombre del filtro"), kind === "grammars" ? grammarRuleText(rule) : kind === "sources" ? "" : kind === "banks" ? bankRuleText(rule) : ruleText(rule)) || "").trim();
      if (!name) return;
      SavedFilters.put({kind, name, rule});
      toast("✓ " + L(`Saved in My filters: “${name}”.`, `Guardado en Mis filtros: «${name}».`), [], 3000);
    }, {help: L("To call it up here or in other places later", "Para usarlo después aquí o en otros sitios")}]);
    items.push(["⚙ " + L("Manage my filters…", "Gestionar mis filtros…"), () => filtersManager(kind), {help: L("On the Filters page", "En la página Filtros")}]);
    return items;
  }, "saved-filters");
  menu.refresh = () => {
    const on = chosen();
    const summary = menu.querySelector("summary");
    summary.textContent = "★ " + (!on.length ? L("My filters", "Mis filtros") : on.length > 2 ? `${on[0].name} + ${on.length - 1}` : on.map(f => f.name).join(" + ")) + " ▾";
    summary.title = on.length ? on.map(f => f.name + ": " + describeFilter(f)).join("\n") : L("Filters you saved, to use here and in other places", "Filtros que guardaste, para usarlos aquí y en otros sitios");
    menu.classList.toggle("is-on", on.length > 0);
  };
  menu.refresh();
  return menu;
}
// The "Filters" page: making, changing and deleting them, by kind, and using them.
const FILTER_NEW = () => ({questions: L("New question filter", "Nuevo filtro de preguntas"), grammars: L("New grammar filter", "Nuevo filtro de gramáticas"), banks: L("New bank filter", "Nuevo filtro de bancos"), sources: L("New source set", "Nuevo conjunto de fuentes")});
const FILTER_HEADS = () => ({questions: L("Question filters", "Filtros de preguntas"), grammars: L("Grammar filters", "Filtros de gramáticas"), banks: L("Bank filters", "Filtros de bancos"), sources: L("Source sets", "Conjuntos de fuentes")});
const FILTER_WHERE = () => ({
  questions: L("By level, tag, type, format, grammar point, bank, source, words or how you did. Used in All questions, ▶ Practise, banks (＋ Add › ★ One of my filters) and exams.",
               "Por nivel, etiqueta, tipo, formato, gramática, banco, fuente, palabras o cómo te fue. Se usan en Todas las preguntas, ▶ Practicar, los bancos (＋ Añadir › ★ Uno de mis filtros) y los exámenes."),
  banks: L("By name, colour, size, what they are made of or when they changed. Used in the list of banks and in groups of banks.", "Por nombre, color, tamaño, de qué están hechos o cuándo cambiaron. Se usan en la lista de bancos y en los grupos de bancos."),
  grammars: L("By level, source, your study, with notes or questions, or words. Used in the library and in Notes.", "Por nivel, fuente, tu estudio, con notas o preguntas, o palabras. Se usan en la biblioteca y en Notas."),
  sources: L("Which sources show, and in what order. Used in Order and visibility, on Sources and on each grammar point.", "Qué fuentes se ven y en qué orden. Se usan en Orden y visibilidad, en Fuentes y en cada gramática.")});
const navLink = selector => { const node = document.querySelector(selector); return node ? node.href.split("#")[0] : ""; };
const filtersUrl = kind => { const base = navLink(".filters-nav"); return base ? base + "#" + kind : ""; };
// A source set as the default of every grammar point: these sources, in this order.
function applySourceSet(f) {
  const rule = f.rule || {};
  const before = [JSON.stringify(SourceView.order()), JSON.stringify([...HiddenSources.all()])];
  if (rule.order && rule.order.length) SourceView.setOrder(SourceView.by(rule.order, SourceView.order()));
  if (rule.show && rule.show.length) {
    const names = new Set([...Object.keys(SourceNames.all()), ...rule.order || [], ...HiddenSources.all()]);
    for (const name of names) HiddenSources.set(name, !rule.show.includes(name));
  }
  toast("✓ " + L(`“${f.name}” is now the setup of every grammar point.`, `«${f.name}» es ahora el ajuste de todas las gramáticas.`), [[L("Undo", "Deshacer"), () => {
    SourceView.setOrder(JSON.parse(before[0]));
    const hidden = new Set(JSON.parse(before[1]));
    for (const name of new Set([...hidden, ...HiddenSources.all()])) HiddenSources.set(name, hidden.has(name));
  }]], 8000);
}
// The list of one kind, with ＋ New; `page` adds the way to use each one.
function filterRows(kind, box, changed, page = false) {
  const add = btn(page ? "quiz-secondary" : "quiz-primary", "＋ " + FILTER_NEW()[kind]);
  add.addEventListener("click", () => editSavedFilter({kind}, changed));
  const tools = element("div", "fm-tools");
  tools.append(add);
  const changedBase = SavedFilters.changedBase(kind);
  if (changedBase.length) {
    const restore = btn("notes-link fm-restore", "↺ " + L(`Bring back the ready-made ones (${changedBase.length} changed or deleted)`, `Recuperar los de base (${changedBase.length} cambiado${changedBase.length === 1 ? "" : "s"} o eliminado${changedBase.length === 1 ? "" : "s"})`));
    restore.addEventListener("click", () => {
      const before = JSON.stringify(SavedFilters.data);
      SavedFilters.restoreBase(kind);
      changed();
      toast("✓ " + L("Ready-made filters back as they were.", "Filtros de base recuperados como eran."), [[L("Undo", "Deshacer"), () => { SavedFilters.data = JSON.parse(before); SavedFilters.save(); changed(); }]], 8000);
    });
    tools.append(restore);
  }
  box.append(tools);
  const list = SavedFilters.all(kind);
  if (!list.length) box.append(element("p", "p-empty", {questions: L("None yet. You can also save one from All questions, ▶ Practise or a bank's filter (★ My filters › Save).", "Aún no hay ninguno. También puedes guardarlo desde Todas las preguntas, ▶ Practicar o el filtro de un banco (★ Mis filtros › Guardar)."),
                                                       grammars: L("None yet. You can also save the library's or Notes' filters (★ My filters › Save).", "Aún no hay ninguno. También puedes guardar los filtros de la biblioteca o de Notas (★ Mis filtros › Guardar)."),
                                                       banks: L("None yet.", "Aún no hay ninguno."),
                                                       sources: L("None yet. You can also save one from Order and visibility.", "Aún no hay ninguno. También puedes guardarlo desde Orden y visibilidad.")}[kind]));
  const practice = navLink(".practice-nav");
  const home = navLink(".site-header .brand");
  for (const f of list) {
    const row = element("div", "fm-row");
    const text = element("div", "fm-text");
    const title = element("strong", "", f.name);
    if (f.base) title.append(element("span", "fm-base", SavedFilters.edited(f.id) ? L("ready-made, changed", "de base, cambiado") : L("ready-made", "de base")));
    text.append(title, element("span", "fm-rule", describeFilter(f)));
    const uses = filterUses(f);
    if (uses.length) text.append(element("span", "fm-uses", (kind === "banks" ? L(`Used by ${uses.length} group${uses.length === 1 ? "" : "s"}: `, `Lo usa${uses.length === 1 ? "" : "n"} ${uses.length} grupo${uses.length === 1 ? "" : "s"}: `)
      : L(`Used by ${uses.length} bank${uses.length === 1 ? "" : "s"}: `, `Lo usa${uses.length === 1 ? "" : "n"} ${uses.length} banco${uses.length === 1 ? "" : "s"}: `)) + uses.map(b => b.name).join(", ")));
    if (kind === "banks") text.append(element("span", "fm-uses", (n => L(`${n} bank${n === 1 ? "" : "s"} now`, `${n} banco${n === 1 ? "" : "s"} ahora`))(Banks.all().filter(bank => bankRuleMatches(f.rule || {}, bank)).length)));
    if (kind === "questions") text.append(element("span", "fm-uses", questionCount(Questions.all().filter(q => ruleMatches(q, f.rule)).length) + " " + L("now", "ahora")));
    const edit = btn("q-tool", "✎", L("Change", "Cambiar"), true);
    edit.addEventListener("click", () => editSavedFilter(f, changed));
    const copy = btn("q-tool", "⧉", L("Duplicate", "Duplicar"), true);
    copy.addEventListener("click", () => { SavedFilters.put({kind: f.kind, name: L(`${f.name} (copy)`, `${f.name} (copia)`), rule: f.rule}); changed(); });
    const drop = btn("q-tool", "🗑", L("Delete", "Eliminar"), true);
    drop.addEventListener("click", () => {
      const before = [JSON.stringify(SavedFilters.data), JSON.stringify(Banks.data)];
      // The groups that used it keep the banks it found then, chosen one by one.
      if (kind === "banks") for (const group of uses) { const found = Banks.groupBanks(group).map(b => b.id); group.filters = group.filters.filter(id => id !== f.id); group.banks = [...new Set([...group.banks, ...found])]; }
      // The banks that used it keep its conditions, as a filter of their own.
      if (kind === "questions") for (const bank of uses) for (const ref of bank.include) if (ref.kind === "filter" && ref.saved === f.id) { ref.rule = JSON.parse(JSON.stringify(f.rule)); ref.name ||= f.name; delete ref.saved; }
      if (uses.length) Banks.save();
      SavedFilters.remove(f.id);
      changed();
      toast(L(`“${f.name}” deleted`, `«${f.name}» eliminado`) + (uses.length ? kind === "banks" ? L("; its groups keep the banks it found.", "; sus grupos conservan los bancos que encontraba.") : L("; its banks keep a copy of it.", "; sus bancos conservan una copia.") : "."),
            [[L("Undo", "Deshacer"), () => { SavedFilters.data = JSON.parse(before[0]); SavedFilters.save(); Banks.data = JSON.parse(before[1]); Banks.save(); changed(); }]], 8000);
    });
    let use = null;
    if (page && kind === "questions" && practice) { use = element("a", "quiz-secondary fm-use", L("See its questions →", "Ver sus preguntas →")); use.href = practice + "?f=" + encodeURIComponent(f.id) + "#questions"; }
    if (page && kind === "grammars" && home) { use = element("a", "quiz-secondary fm-use", L("See in the library →", "Ver en la biblioteca →")); use.href = home + "?f=" + encodeURIComponent(f.id) + "#library"; }
    if (page && kind === "banks" && practice) { use = element("a", "quiz-secondary fm-use", L("See the banks →", "Ver los bancos →")); use.href = practice + "?f=" + encodeURIComponent(f.id) + "#banks"; }
    if (page && kind === "sources") { use = btn("quiz-secondary fm-use", L("Use on every grammar point", "Usar en todas las gramáticas")); use.title = L("Show these sources, in this order, on every grammar point (Sources › Order and visibility)", "Mostrar estas fuentes, en este orden, en todas las gramáticas (Fuentes › Orden y visibilidad)"); use.addEventListener("click", () => applySourceSet(f)); }
    row.append(text, ...(use ? [use] : []), edit, copy, drop);
    box.append(row);
  }
}
function filtersManager(focus = "questions") {
  const url = filtersUrl(focus);
  if (url) { location.href = url; return; }
  const box = element("div", "fm");
  const changed = () => { box.replaceChildren(); filterRows(focus, box, changed); document.dispatchEvent(new Event("bees:data-changed")); };
  filterRows(focus, box, changed);
  modal(L("My filters", "Mis filtros"), box, {wide: true});
}
function editSavedFilter(f, done = () => {}) {
  const title = f.id ? L(`Change “${f.name}”`, `Cambiar «${f.name}»`) : FILTER_NEW()[f.kind];
  const store = ({name, rule}) => { SavedFilters.put({...f, name: name || f.name, rule}); done(); };
  if (f.kind === "grammars") return grammarFilterEditor({title, name: f.name || "", rule: f.rule || {}, onSave: store});
  if (f.kind === "banks") return bankFilterEditor({title, name: f.name || "", rule: f.rule || {}, onSave: store});
  if (f.kind === "sources") {
    const known = SourceNames.all();
    for (const [id, source] of Object.entries(Edits.mine())) known[id] ||= source.label || id;
    const names = Object.keys(known);
    if (!names.length) return toast(L("Open Sources or the library once, so the site learns the sources' names.", "Abre Fuentes o la biblioteca una vez, para que el sitio conozca los nombres de las fuentes."), [], 5000);
    const rule = f.rule || {};
    const ordered = SourceView.by(names.sort((a, b) => known[a].localeCompare(known[b])), rule.order || SourceView.order());
    const shown = rule.show || [];
    return sourceSetupDialog({title, intro: L("Tick the sources of this set and put them in order. Applying it (★ in Order and visibility) shows these, in this order.", "Marca las fuentes de este conjunto y ordénalas. Al aplicarlo (★ en Orden y visibilidad) se muestran estas, en este orden."),
      items: ordered.map(name => ({name, label: known[name]})), hidden: new Set(shown.length ? ordered.filter(name => !shown.includes(name)) : []),
      onSave: ({order, hidden}) => {
        const name = (prompt(L("Name of the set", "Nombre del conjunto"), f.name || "") || "").trim();
        if (!name) return;
        store({name, rule: {show: order.filter(n => !hidden.has(n)), order}});
      }});
  }
  filterEditor({title, name: f.name || "", rule: f.rule || {}, onSave: store});
}
// The grammar points of the search index, for grammar filters (fetched once).
let searchRecordsCache = null;
const searchRecords = () => searchRecordsCache ||= fetch(root + edition + "search.json").then(response => response.ok ? response.json() : [])
  .then(list => list.map(r => ({key: slugOf(r.path), levels: r.levels || [], sources: r.sources || [], text: fold(`${r.terms || ""} ${r.summary || ""}`), expression: r.expression || ""})))
  .catch(() => []);
// A bank filter: what it looks for and which banks it finds now.
function bankFilterEditor({title, name = "", rule = {}, onSave}) {
  const r = JSON.parse(JSON.stringify(rule));
  const box = element("div", "fe-filter pd");
  const row = (label, content, help) => {
    const node = element("div", "pd-row");
    const body = element("div", "fe-body");
    body.append(content);
    if (help) body.append(element("p", "qe-help", help));
    node.append(element("span", "pd-label", label), body);
    return node;
  };
  const nameInput = element("input", "qe-input");
  nameInput.value = name;
  nameInput.placeholder = L("Name: e.g. Listening banks", "Nombre: p. ej. Bancos de escucha");
  nameInput.setAttribute("aria-label", L("Name of the filter", "Nombre del filtro"));
  box.append(row(L("Name", "Nombre"), nameInput));
  const pills = (field, values, decorate) => {
    const group = element("div", "pd-pills");
    for (const [value, label] of values) {
      const pill = btn("pd-pill", label);
      if (decorate) decorate(pill, value);
      const sync = () => pill.setAttribute("aria-pressed", String((r[field] || []).includes(value)));
      pill.addEventListener("click", () => { const list = r[field] ||= []; const at = list.indexOf(value); at < 0 ? list.push(value) : list.splice(at, 1); if (!list.length) delete r[field]; sync(); count(); });
      sync();
      group.append(pill);
    }
    return group;
  };
  const text = element("input", "qe-input");
  text.type = "search";
  text.value = r.text || "";
  text.placeholder = L("Words in the name or description", "Palabras del nombre o la descripción");
  text.addEventListener("input", () => { if (text.value.trim()) r.text = text.value.trim(); else delete r.text; count(); });
  box.append(row(L("Contains", "Contiene"), text));
  box.append(row(L("Colour", "Color"), pills("colors", BANK_COLORS.map(c => [c, "●"]), (pill, c) => { pill.style.color = c; pill.classList.add("fe-color"); })));
  box.append(row(L("Made of", "Hecho de"), pills("kinds", Object.entries(BANK_PART_NAMES())), L("Banks that have at least one of these.", "Bancos que tienen al menos uno de estos.")));
  const size = element("span", "fe-range");
  const lo = element("input", "qe-input qe-number"), hi = element("input", "qe-input qe-number");
  for (const [input, value] of [[lo, r.sizeMin], [hi, r.sizeMax]]) { input.type = "number"; input.min = "0"; input.value = value ?? ""; input.addEventListener("input", () => {
    const read = node => node.value === "" ? null : Math.max(0, Math.round(Number(node.value)));
    const a = read(lo), b = read(hi);
    if (a === null) delete r.sizeMin; else r.sizeMin = a;
    if (b === null) delete r.sizeMax; else r.sizeMax = b;
    count();
  }); }
  lo.setAttribute("aria-label", L("At least", "Al menos"));
  hi.setAttribute("aria-label", L("At most", "Como mucho"));
  size.append(L("from ", "de "), lo, L(" to ", " a "), hi, " " + L("questions", "preguntas"));
  box.append(row(L("Size", "Tamaño"), size));
  const recent = element("select", "qe-input fe-days");
  for (const [value, label] of [[0, L("Any time", "Da igual")], [1, L("today", "hoy")], [7, L("this week", "esta semana")], [30, L("this month", "este mes")]]) recent.append(Object.assign(element("option", "", label), {value: String(value)}));
  recent.value = String(r.recent || 0);
  recent.addEventListener("change", () => { const n = Number(recent.value); if (n) r.recent = n; else delete r.recent; count(); });
  box.append(row(L("Changed", "Cambiados"), recent));
  const found = element("div", "fe-found");
  const foot = element("div", "pd-foot fe-foot");
  const now = element("p", "fe-found-head");
  const cancel = btn("quiz-secondary", L("Cancel", "Cancelar"));
  const save = btn("quiz-primary", L("Save", "Guardar"));
  foot.append(now, cancel, save);
  box.append(found, foot);
  function count() {
    const list = Banks.all().filter(bank => bankRuleMatches(r, bank));
    now.replaceChildren(element("strong", "", L(`${list.length} banks`, `${list.length} bancos`)), " " + L("now", "ahora") + " · " + bankRuleText(r));
    found.replaceChildren(element("span", "pd-label", L("Some of them", "Algunos")));
    const some = element("ul", "fe-found-list");
    for (const bank of list.slice(0, 6)) some.append(element("li", "", bank.name || L("Untitled bank", "Banco sin nombre")));
    if (list.length > 6) some.append(element("li", "fe-more", L(`…and ${list.length - 6} more`, `…y ${list.length - 6} más`)));
    found.append(some);
  }
  count();
  const close = modal(title, box, {wide: true});
  cancel.addEventListener("click", () => close());
  save.addEventListener("click", () => { close(); onSave({name: nameInput.value.trim().slice(0, 80), rule: r}); });
  setTimeout(() => nameInput.focus(), 0);
}
function grammarFilterEditor({title, name = "", rule = {}, onSave}) {
  const r = JSON.parse(JSON.stringify(rule));
  const box = element("div", "fe-filter pd");
  const row = (label, content, help) => {
    const node = element("div", "pd-row");
    const body = element("div", "fe-body");
    body.append(content);
    if (help) body.append(element("p", "qe-help", help));
    node.append(element("span", "pd-label", label), body);
    return node;
  };
  const nameInput = element("input", "qe-input");
  nameInput.value = name;
  nameInput.placeholder = L("Name: e.g. N3 to review", "Nombre: p. ej. N3 por repasar");
  nameInput.setAttribute("aria-label", L("Name of the filter", "Nombre del filtro"));
  box.append(row(L("Name", "Nombre"), nameInput));
  let records = [];
  const pills = (field, values) => {
    const group = element("div", "pd-pills");
    for (const [value, label] of values) {
      const pill = btn("pd-pill", label);
      pill.dataset.value = value;
      const sync = () => pill.setAttribute("aria-pressed", String((r[field] || []).includes(value)));
      pill.addEventListener("click", () => { const list = r[field] ||= []; const at = list.indexOf(value); at < 0 ? list.push(value) : list.splice(at, 1); if (!list.length) delete r[field]; sync(); count(); });
      sync();
      group.append(pill);
    }
    return group;
  };
  box.append(row(L("Level", "Nivel"), pills("levels", [...LEVELS.map(v => [v, v]), ["", L("No level", "Sin nivel")]])));
  box.append(row(L("Your study", "Tu estudio"), pills("study", Object.entries(STUDY_NAMES()))));
  box.append(row(L("Has", "Tiene"), pills("has", [["notes", "✎ " + L("Notes", "Notas")], ["questions", "? " + L("Questions", "Preguntas")]])));
  const sourceHolder = element("div", "fe-grammars");
  box.append(row(L("Source", "Fuente"), sourceHolder, L("Grammar points explained in any of them.", "Gramáticas que explica alguna de ellas.")));
  const text = element("input", "qe-input");
  text.type = "search";
  text.value = r.text || "";
  text.placeholder = L("Words in the grammar point or its summary", "Palabras de la gramática o su resumen");
  text.addEventListener("input", () => { if (text.value.trim()) r.text = text.value.trim(); else delete r.text; count(); });
  box.append(row(L("Contains", "Contiene"), text));
  const found = element("div", "fe-found");
  const foot = element("div", "pd-foot fe-foot");
  const now = element("p", "fe-found-head", "…");
  const cancel = btn("quiz-secondary", L("Cancel", "Cancelar"));
  const save = btn("quiz-primary", L("Save", "Guardar"));
  foot.append(now, cancel, save);
  box.append(found, foot);
  function count() {
    if (!records.length) return;
    const list = records.filter(record => grammarRuleMatches(r, record));
    now.replaceChildren(element("strong", "", L(`${list.length} grammar points`, `${list.length} gramáticas`)), " " + L("now", "ahora") + " · " + grammarRuleText(r));
    found.replaceChildren(element("span", "pd-label", L("Some of them", "Algunas")));
    const some = element("ul", "fe-found-list");
    for (const record of list.slice(0, 6)) { const li = element("li", "", record.expression); li.lang = "ja"; some.append(li); }
    if (list.length > 6) some.append(element("li", "fe-more", L(`…and ${list.length - 6} more`, `…y ${list.length - 6} más`)));
    found.append(some);
  }
  searchRecords().then(list => {
    records = list;
    const counts = new Map();
    for (const record of list) for (const id of record.sources) counts.set(id, (counts.get(id) || 0) + 1);
    const values = [...counts].sort((a, b) => b[1] - a[1]).map(([id, n]) => [id, `${SourceNames.label(id)} (${n})`]);
    const find = element("input", "qe-input");
    find.type = "search";
    find.placeholder = L("Find a source…", "Buscar una fuente…");
    const group = pills("sources", values);
    find.addEventListener("input", () => { const needle = fold(find.value); [...group.children].forEach((pill, i) => { pill.hidden = needle && !fold(values[i][1]).includes(needle); }); });
    sourceHolder.append(...(values.length > 10 ? [find] : []), group);
    count();
  });
  const close = modal(title, box, {wide: true});
  cancel.addEventListener("click", () => close());
  save.addEventListener("click", () => { close(); onSave({name: nameInput.value.trim().slice(0, 80), rule: r}); });
  setTimeout(() => nameInput.focus(), 0);
}

// --- shared materials -------------------------------------------------------------------------
// A text, picture, audio or video that several questions depend on, with its own rules: shown
// with each question, or only before them (with or without going back), and how many times its
// audio or video can play in the whole set.
const MATERIAL_MODES = () => ({
  each: ["📄 " + L("With each question", "Con cada pregunta"), L("It is shown next to every question, like a reading text.", "Se ve junto a cada pregunta, como un texto de lectura.")],
  back: ["↩ " + L("Before them, can go back", "Antes, y se puede volver"), L("It is shown on its own before its questions; each question can open it again.", "Se muestra solo antes de sus preguntas; desde cada una se puede volver a abrir.")],
  once: ["1× " + L("Only before them", "Solo antes, sin volver"), L("It is shown once before its questions and does not come back (like JLPT listening).", "Se muestra una vez antes de sus preguntas y no vuelve (como el 聴解 del JLPT).")],
});
function materialRules(m) {
  const parts = [MATERIAL_MODES()[m.show || "each"][0]];
  parts.push(m.plays ? L(`plays ${m.plays} time${m.plays === 1 ? "" : "s"} in all`, `se reproduce ${m.plays} ${m.plays === 1 ? "vez" : "veces"} en total`) : L("plays without limit", "reproducciones sin límite"));
  if (m.autoplay) parts.push(L("starts on its own", "empieza solo"));
  return parts.join(" · ");
}
function materialEditor({material = null, onSave = () => {}} = {}) {
  const m = {title: "", body: "", show: "each", plays: 0, autoplay: false, ...(material || {})};
  const box = element("div", "pd me-material");
  const row = (label, content, help) => {
    const node = element("div", "pd-row");
    const body = element("div", "fe-body");
    body.append(content);
    if (help) body.append(element("p", "qe-help", help));
    node.append(element("span", "pd-label", label), body);
    return node;
  };
  const title = element("input", "qe-input");
  title.value = m.title || "";
  title.placeholder = L("Title (optional): e.g. Station announcement", "Título (opcional): p. ej. Aviso en la estación");
  title.setAttribute("aria-label", L("Title", "Título"));
  title.addEventListener("input", () => { m.title = title.value; });
  box.append(row(L("Title", "Título"), title));
  const body = element("textarea", "qe-text");
  body.rows = 6;
  body.lang = "ja";
  body.value = m.body || "";
  body.setAttribute("aria-label", L("The material", "El material"));
  const preview = element("div", "me-preview");
  let wait = 0;
  const drawPreview = () => {
    preview.replaceChildren();
    if (!m.body.trim()) { preview.append(element("p", "qe-help", L("The preview shows here.", "Aquí se ve la vista previa."))); return; }
    const shown = renderMarkdown(m.body);
    shown.classList.add("qv-passage");
    preview.append(shown);
  };
  body.addEventListener("input", () => { m.body = body.value; clearTimeout(wait); wait = setTimeout(drawPreview, 400); });
  const holder = element("div", "me-body");
  holder.append(body, mediaButtons(body));
  box.append(row(L("Text, picture, audio or video", "Texto, imagen, audio o vídeo"), holder,
                 L("Write the text, or add a link with 🔗 (a recording, a video, a picture). It can mix several.", "Escribe el texto o añade un enlace con 🔗 (una grabación, un vídeo, una imagen). Puede mezclar varios.")));
  // How it shows
  const modes = element("div", "me-modes");
  const modeHelp = element("p", "qe-help");
  const modeButtons = Object.entries(MATERIAL_MODES()).map(([value, [label, help]]) => {
    const pill = btn("pd-pill", label);
    pill.addEventListener("click", () => { m.show = value; syncModes(); });
    pill.help = help;
    pill.value = value;
    modes.append(pill);
    return pill;
  });
  const syncModes = () => { for (const pill of modeButtons) pill.setAttribute("aria-pressed", String(pill.value === m.show)); modeHelp.textContent = MATERIAL_MODES()[m.show][1]; };
  const modeBox = element("div", "");
  modeBox.append(modes, modeHelp);
  box.append(row(L("How it shows", "Cómo se muestra"), modeBox));
  // Plays in the whole set
  const plays = element("div", "pd-pills");
  const playButtons = [[0, L("No limit", "Sin límite")], [1, "1"], [2, "2"], [3, "3"]].map(([value, label]) => {
    const pill = btn("pd-pill", label);
    pill.addEventListener("click", () => { m.plays = value; syncPlays(); });
    pill.value = value;
    plays.append(pill);
    return pill;
  });
  const syncPlays = () => { for (const pill of playButtons) pill.setAttribute("aria-pressed", String(pill.value === (m.plays || 0))); };
  box.append(row(L("Plays", "Reproducciones"), plays, L("How many times its audio or video can play in the whole set of questions, not in each one.", "Cuántas veces puede reproducirse su audio o vídeo en todo el conjunto de preguntas, no en cada una.")));
  const auto = element("label", "pd-check");
  const autoBox = element("input");
  autoBox.type = "checkbox";
  autoBox.checked = !!m.autoplay;
  autoBox.addEventListener("change", () => { m.autoplay = autoBox.checked; });
  auto.append(autoBox, " " + L("Start its audio or video on its own when it appears (once per set)", "Reproducir su audio o vídeo solo al aparecer (una vez por conjunto)"));
  box.append(row(L("Start", "Inicio"), auto));
  box.append(row(L("Preview", "Vista previa"), preview));
  const n = m.id ? Materials.questions(m.id).length : 0;
  const foot = element("div", "pd-foot fe-foot");
  const note = element("p", "fe-found-head", m.id ? L(`${questionCount(n)} depend on it.`, `Dependen de él ${questionCount(n)}.`) : "");
  const cancel = btn("quiz-secondary", L("Cancel", "Cancelar"));
  const save = btn("quiz-primary", L("Save", "Guardar"));
  foot.append(note, cancel, save);
  box.append(foot);
  syncModes(); syncPlays(); drawPreview();
  const close = modal(m.id ? L("Edit the material", "Editar el material") : L("New shared material", "Nuevo material compartido"), box, {wide: true});
  cancel.addEventListener("click", () => close());
  save.addEventListener("click", () => {
    if (!m.body.trim()) { toast(L("Write the material or add a link first.", "Escribe el material o añade un enlace primero."), [], 3500); body.focus(); return; }
    const saved = Materials.put(m);
    close();
    onSave(saved);
    document.dispatchEvent(new Event("bees:data-changed"));
  });
  setTimeout(() => (m.id ? title : body).focus(), 0);
}
Answers.load();


// "Share or save" on the results screen: a text to paste anywhere, a picture, the whole detail in
// Markdown, or the phone's share sheet. Nothing is uploaded.
function resultsText(session) {
  const date = new Date(session.finished).toLocaleString(spanish ? "es" : "en", {dateStyle: "medium", timeStyle: "short"});
  const lines = [`📝 ${session.title} · Shiori`, ""];
  lines.push(`${session.score} % · ` + L(`${session.correct}/${session.total} correct`, `${session.correct}/${session.total} correctas`) +
             (session.worth !== session.total ? ` · ${session.points}/${session.worth} ` + L("points", "puntos") : "") +
             ` · ⏱ ${duration(session.duration)}`);
  if (session.passing) lines.push(session.score >= session.passing ? `✅ ${L("Passed", "Aprobado")} (≥ ${session.passing} %)` : `❌ ${L("Not passed", "No aprobado")} (${L("needs", "hace falta")} ${session.passing} %)`);
  const marks = session.items.map(item => item.correct ? "🟩" : "🟥");
  for (let i = 0; i < marks.length && i < 100; i += 10) lines.push(marks.slice(i, i + 10).join(""));
  const wrong = session.items.filter(item => !item.correct);
  if (wrong.length) {
    lines.push("", L("To review:", "Para repasar:"));
    for (const item of wrong.slice(0, 12)) lines.push(`✗ ${(item.prompt || item.expression || "").replace(/\s+/g, " ").slice(0, 90)}` + (item.expected ? ` → ${item.expected.replace(/\s+/g, " ").slice(0, 60)}` : ""));
    if (wrong.length > 12) lines.push(L(`…and ${wrong.length - 12} more`, `…y ${wrong.length - 12} más`));
  }
  lines.push("", date);
  return lines.join("\n");
}
function resultsMarkdown(session) {
  const cell = text => String(text || "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
  const date = new Date(session.finished).toLocaleString(spanish ? "es" : "en", {dateStyle: "long", timeStyle: "short"});
  const out = [`# ${session.title}`, "", `${date} · Shiori`, "",
    `| ${L("Score", "Nota")} | ${L("Correct", "Correctas")} | ${L("Time", "Tiempo")} |` + (session.passing ? ` ${L("Result", "Resultado")} |` : ""),
    "|---|---|---|" + (session.passing ? "---|" : ""),
    `| ${session.score} % | ${session.correct} / ${session.total}` + (session.worth !== session.total ? ` (${session.points} / ${session.worth} ${L("pts", "pts")})` : "") +
      ` | ${duration(session.duration)}` + (session.limit ? ` / ${duration(session.limit * 1000)}` : "") + " |" +
      (session.passing ? ` ${session.score >= session.passing ? L("Passed", "Aprobado") : L("Not passed", "No aprobado")} (${session.passing} %) |` : ""),
    "", `## ${L("Questions", "Preguntas")}`, ""];
  session.items.forEach((item, i) => {
    out.push(`### ${i + 1}. ${item.correct ? "✓" : "✗"} ${cell(item.prompt || item.expression)}`, "");
    out.push(`- ${L("Your answer", "Tu respuesta")}: ${cell(item.answer) || "—"}`);
    if (item.expected) out.push(`- ${L("Correct answer", "Respuesta correcta")}: ${cell(item.expected)}`);
    if (item.grammar && item.expression) out.push(`- ${L("Grammar", "Gramática")}: [${cell(item.expression)}](${new URL(grammarUrl(item.grammar), location.href).href})`);
    out.push("");
  });
  return out.join("\n");
}
async function resultsImage(session) {
  const css = getComputedStyle(document.body);
  const color = (name, fallback) => (css.getPropertyValue(name) || "").trim() || fallback;
  const paper = color("--paper", "#fffdf8"), ink = color("--ink", "#2b2622"), muted = color("--muted", "#7a6f66");
  const accent = color("--green", "#94620f"), green = color("--ok", "#2f7a48"), red = color("--bad", "#b0402c"), line = color("--line", "#e4dccf");
  const font = (size, weight = 400) => `${weight} ${size}px system-ui, "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`;
  const W = 1080, pad = 64;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const wrap = (text, size, width, max = 2) => {
    ctx.font = font(size);
    const out = [];
    let row = "";
    for (const ch of String(text || "").replace(/\s+/g, " ")) {
      if (ctx.measureText(row + ch).width > width) { out.push(row); row = ch.trim(); if (out.length === max) break; } else row += ch;
    }
    if (out.length < max && row) out.push(row);
    else if (out.length === max && row) out[max - 1] = out[max - 1].replace(/.$/, "…");
    return out;
  };
  const wrong = session.items.filter(item => !item.correct);
  const shownWrong = wrong.slice(0, 6);
  const cols = 15, cell = 44, gap = 8;
  const rows = Math.ceil(Math.min(session.items.length, 150) / cols);
  const titleLines = wrap(session.title, 46, W - pad * 2);
  let H = pad + titleLines.length * 58 + 24 + 260 + rows * (cell + gap) + 40;
  if (shownWrong.length) H += 60 + shownWrong.length * 76 + (wrong.length > shownWrong.length ? 40 : 0);
  H += 80;
  canvas.width = W; canvas.height = H;
  ctx.fillStyle = paper; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "top";
  let y = pad;
  ctx.fillStyle = ink; ctx.font = font(46, 700);
  for (const row of titleLines) { ctx.fillText(row, pad, y); y += 58; }
  y += 24;
  // The score ring.
  const cx = pad + 110, cy = y + 110;
  ctx.lineWidth = 26; ctx.strokeStyle = line;
  ctx.beginPath(); ctx.arc(cx, cy, 96, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.beginPath(); ctx.arc(cx, cy, 96, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * session.score / 100); ctx.stroke();
  ctx.fillStyle = ink; ctx.font = font(52, 700); ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(`${session.score} %`, cx, cy);
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  let ty = y + 26;
  const tx = pad + 270;
  ctx.font = font(38, 600); ctx.fillText(L(`${session.correct} of ${session.total} correct`, `${session.correct} de ${session.total} correctas`), tx, ty); ty += 56;
  ctx.font = font(30); ctx.fillStyle = muted;
  if (session.worth !== session.total) { ctx.fillText(L(`${session.points} of ${session.worth} points`, `${session.points} de ${session.worth} puntos`), tx, ty); ty += 44; }
  ctx.fillText(`⏱ ${duration(session.duration)}` + (session.limit ? ` / ${duration(session.limit * 1000)}` : ""), tx, ty); ty += 44;
  if (session.passing) {
    const ok = session.score >= session.passing;
    ctx.fillStyle = ok ? green : red; ctx.font = font(32, 700);
    ctx.fillText(ok ? `✓ ${L("Passed", "Aprobado")} (≥ ${session.passing} %)` : `✗ ${L("Not passed", "No aprobado")} (${session.passing} %)`, tx, ty);
  }
  y += 260;
  // One square per question.
  session.items.slice(0, 150).forEach((item, i) => {
    ctx.fillStyle = item.correct ? green : red;
    const x = pad + (i % cols) * (cell + gap), yy = y + Math.floor(i / cols) * (cell + gap);
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, yy, cell, cell, 8) : ctx.rect(x, yy, cell, cell); ctx.fill();
  });
  y += rows * (cell + gap) + 40;
  if (shownWrong.length) {
    ctx.fillStyle = ink; ctx.font = font(32, 700); ctx.fillText(L("To review", "Para repasar"), pad, y); y += 60;
    for (const item of shownWrong) {
      ctx.fillStyle = red; ctx.font = font(28, 700); ctx.fillText("✗", pad, y);
      ctx.fillStyle = ink; ctx.font = font(28);
      ctx.fillText(wrap(item.prompt || item.expression, 28, W - pad * 2 - 40, 1)[0] || "", pad + 40, y);
      if (item.expected) { ctx.fillStyle = muted; ctx.font = font(24); ctx.fillText("→ " + (wrap(item.expected, 24, W - pad * 2 - 70, 1)[0] || ""), pad + 40, y + 36); }
      y += 76;
    }
    if (wrong.length > shownWrong.length) { ctx.fillStyle = muted; ctx.font = font(26); ctx.fillText(L(`…and ${wrong.length - shownWrong.length} more`, `…y ${wrong.length - shownWrong.length} más`), pad + 40, y); y += 40; }
  }
  ctx.fillStyle = line; ctx.fillRect(pad, H - 72, W - pad * 2, 2);
  ctx.fillStyle = muted; ctx.font = font(24);
  ctx.fillText(`Shiori · ${new Date(session.finished).toLocaleString(spanish ? "es" : "en", {dateStyle: "medium", timeStyle: "short"})}`, pad, H - 52);
  return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
}
function resultsShareMenu(session) {
  const base = `shiori-${(session.title || "resultado").normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "resultado"}-${today()}`;
  const copy = async text => {
    try { await navigator.clipboard.writeText(text); toast("✓ " + L("Summary copied: paste it anywhere.", "Resumen copiado: pégalo donde quieras."), [], 3000); }
    catch { saveFile(base + ".txt", "text/plain", text); toast(L("Could not copy; saved as a text file.", "No se pudo copiar; se guardó como archivo de texto."), [], 4000); }
  };
  const items = () => {
    const list = [
      ["📋 " + L("Copy the summary (text)", "Copiar el resumen (texto)"), () => copy(resultsText(session)),
       {title: L("Score, time, a square per question and the ones to review", "Nota, tiempo, un cuadro por pregunta y las que hay que repasar")}],
      ["🖼 " + L("Save as an image (PNG)", "Guardar como imagen (PNG)"), async () => saveFile(base + ".png", "image/png", await resultsImage(session))],
      ["📄 " + L("Save the detail (Markdown)", "Guardar el detalle (Markdown)"), () => saveFile(base + ".md", "text/markdown", resultsMarkdown(session)),
       {title: L("Every question with your answer and the right one", "Cada pregunta con tu respuesta y la correcta")}],
    ];
    if (navigator.share) list.push(["↗ " + L("Send…", "Enviar…"), async () => {
      const text = resultsText(session);
      try {
        const file = new File([await resultsImage(session)], base + ".png", {type: "image/png"});
        if (navigator.canShare && navigator.canShare({files: [file]})) await navigator.share({title: session.title, text, files: [file]});
        else await navigator.share({title: session.title, text});
      } catch { /* cancelled */ }
    }]);
    return list;
  };
  const menu = Transfer.menu("⤴ " + L("Share or save", "Compartir o guardar"), items, "results-share");
  menu.querySelector("summary").className = "runner-secondary";
  return menu;
}

// Practising a set of questions (a grammar's, a format's, the notes shown…): how many, which
// ones first, spread over the grammar points, and optional filters. Remembered for next time.
// A choice you made by hand (selected questions) starts straight away instead.
function practiseDialog(pool, {title = L("Practice", "Práctica")} = {}) {
  pool = pool.filter(Boolean);
  if (!pool.length) { toast(L("There are no questions here yet.", "Aún no hay preguntas aquí."), [], 3500); return; }
  const saved = Store.get("bees-practice-setup", {}) || {};
  const state = {count: Number.isFinite(saved.count) ? saved.count : 10, pick: saved.pick === "random" ? "random" : "smart", spread: saved.spread !== false, saved: []};
  // Narrowing down is done with "My filters", one or several.
  const passes = q => { const list = state.saved.map(id => SavedFilters.get(id)).filter(Boolean); return !list.length || passesFilters(list, rule => ruleMatches(q, rule)); };
  const filtered = () => pool.filter(passes);
  const counts = list => {
    const c = {new: 0, missed: 0, shaky: 0, known: 0};
    for (const q of list) c[Answers.state(q.id)]++;
    return c;
  };
  const RANK = {missed: 0, new: 1, shaky: 2, known: 3};
  const order = list => {
    const mixed = shuffle(list);
    if (state.pick === "random") return mixed;
    const last = q => (Answers.get(q.id) || {}).last || 0;
    const rate = q => { const value = Answers.rate(q.id); return value === null ? 101 : value; };
    return mixed.sort((a, b) => RANK[Answers.state(a.id)] - RANK[Answers.state(b.id)] || rate(a) - rate(b) || last(a) - last(b));
  };
  const choose = () => {
    let list = filtered();
    const grammars = new Set(list.map(q => q.grammar || ""));
    let ordered;
    if (state.spread && grammars.size > 1) {
      // Round robin over the grammar points, each in its own order.
      const queues = [...grammars].map(g => order(list.filter(q => (q.grammar || "") === g)));
      ordered = [];
      for (let i = 0; ordered.length < list.length; i++) for (const queue of queues) if (queue[i]) ordered.push(queue[i]);
    } else ordered = order(list);
    return state.count ? takeKeepingTexts(ordered, state.count) : ordered;
  };

  const box = element("div", "pd");
  const summary = element("p", "pd-summary");
  // How many: a number of your own, or all of them.
  const howMany = element("div", "pd-pills pd-count");
  const countInput = element("input", "qe-input qe-number pd-count-input");
  countInput.type = "number";
  countInput.min = "1";
  countInput.setAttribute("aria-label", L("How many questions", "Cuántas preguntas"));
  const allPill = btn("pd-pill", "");
  countInput.addEventListener("input", () => { const n = Math.round(Number(countInput.value)); if (n >= 1) { state.count = n; draw(true); } });
  countInput.addEventListener("change", () => draw());
  allPill.addEventListener("click", () => { state.count = 0; draw(); });
  howMany.append(countInput, allPill);
  // Which first, when there are more than you ask for: what you need most, or at random.
  const random = element("label", "qe-check pd-random");
  const randomBox = element("input");
  randomBox.type = "checkbox";
  randomBox.addEventListener("change", () => { state.pick = randomBox.checked ? "random" : "smart"; draw(); });
  random.append(randomBox, element("span", "", L("At random (otherwise: missed ones first, then new ones, then the lowest success rate)", "Al azar (si no: primero las falladas, luego las nuevas y luego las de menor acierto)")));
  const spread = element("label", "qe-check pd-spread");
  const spreadBox = element("input");
  spreadBox.type = "checkbox";
  spreadBox.addEventListener("change", () => { state.spread = spreadBox.checked; draw(); });
  spread.append(spreadBox, element("span"));
  const refineBody = element("div", "pd-pills pd-mine");
  const start = btn("quiz-primary pd-start", "");
  const cancel = btn("quiz-secondary", L("Cancel", "Cancelar"));
  const foot = element("div", "pd-foot");
  foot.append(cancel, start);
  const row = (label, content) => { const r = element("div", "pd-row"); r.append(element("span", "pd-label", label), content); return r; };
  box.append(summary, row(L("How many", "Cuántas"), howMany), random, spread, row("★ " + L("My filters", "Mis filtros"), refineBody), foot);

  // One of "My filters" (those that leave something here).
  const usable = SavedFilters.all("questions").filter(f => pool.some(q => ruleMatches(q, f.rule)));
  for (const f of usable) {
    const chip = btn("pd-pill pd-saved", "★ " + f.name + ` (${pool.filter(q => ruleMatches(q, f.rule)).length})`, ruleText(f.rule));
    chip.dataset.saved = f.id;
    chip.addEventListener("click", () => { state.saved = state.saved.includes(f.id) ? state.saved.filter(id => id !== f.id) : [...state.saved, f.id]; draw(); });
    refineBody.append(chip);
  }
  const manage = filtersUrl("questions");
  if (!usable.length) refineBody.append(element("span", "qe-help", L("None of your question filters leaves questions here.", "Ninguno de tus filtros de preguntas deja preguntas aquí.")));
  if (manage) { const link = element("a", "notes-link pd-manage", (usable.length ? "" : " ") + L("Make one on the Filters page →", "Crear uno en la página Filtros →")); link.href = manage; refineBody.append(link); }

  const draw = editing => {
    const list = filtered();
    const c = counts(list);
    const grammars = new Set(list.map(q => q.grammar || "")).size;
    const average = Answers.average(list);
    summary.textContent = L(`${questionCount(list.length)}`, `${questionCount(list.length)}`) +
      (grammars > 1 ? L(` from ${grammars} grammar points`, ` de ${grammars} gramáticas`) : "") +
      ` · ${c.new} ${L("never answered", c.new === 1 ? "sin hacer" : "sin hacer")} · ${c.missed} ${L("missed last time", c.missed === 1 ? "fallada la última vez" : "falladas la última vez")}` +
      (average === null ? "" : ` · ${L("average success", "acierto medio")} ${average} %`);
    countInput.max = String(list.length);
    const all = !state.count || state.count >= list.length;
    if (!editing) countInput.value = String(all ? list.length : state.count);
    allPill.textContent = L(`All (${list.length})`, `Todas (${list.length})`);
    allPill.setAttribute("aria-pressed", String(all));
    randomBox.checked = state.pick === "random";
    spread.hidden = grammars < 2;
    spreadBox.checked = state.spread;
    spread.lastChild.textContent = L(`Spread over the ${grammars} grammar points`, `Repartir entre las ${grammars} gramáticas`);
    for (const chip of refineBody.querySelectorAll(".pd-saved")) chip.setAttribute("aria-pressed", String(state.saved.includes(chip.dataset.saved)));
    const n = choose().length;
    start.textContent = "▶ " + (n ? L(`Start · ${questionCount(n)}`, `Empezar · ${questionCount(n)}`) : L("No questions", "Ninguna pregunta"));
    start.disabled = !n;
  };
  draw();
  const close = modal(title, box);
  cancel.addEventListener("click", () => close());
  start.addEventListener("click", () => {
    const picked = choose();
    if (!picked.length) return;
    Store.set("bees-practice-setup", {count: state.count, pick: state.pick, spread: state.spread}, true);
    close();
    startRunner({title, questions: state.pick === "random" ? picked : groupTexts(picked), shuffle: state.pick === "random", kind: "practice"});
  });
  setTimeout(() => start.focus(), 0);
}

// What a format sets, in a few words (for its card).
function formatSummary(f) {
  const parts = [(TYPES[f.type] || {name: f.type}).name];
  if (f.type === "choice") parts.push((f.fixed && (f.labels || []).length ? `${L("fixed options", "opciones fijas")}: ${f.labels.map(label => plain(label)).join(" · ")}`
                                                                          : `${f.options || 4} ${L("options", "opciones")}`) +
                                      (f.layout === "grid" ? L(", grid", ", cuadrícula") : "") + (f.shuffle === false ? L(", in order", ", sin barajar") : ""));
  if (f.plays) parts.push(f.plays === 1 ? L("audio once", "audio una vez") : L(`audio ${f.plays} times`, `audio ${f.plays} veces`));
  if (f.autoplay) parts.push(L("plays on its own", "suena solo"));
  if (f.seconds) parts.push(f.seconds < 60 ? `${f.seconds} s` : `${f.seconds / 60} min`);
  if ((f.points ?? 1) !== 1) parts.push(L(`${f.points} points`, `${f.points} puntos`));
  if (f.tolerance && f.tolerance !== "normal") parts.push((TOLERANCES[f.tolerance] || f.tolerance).split(/[(:]/)[0].trim().toLowerCase());
  return parts.join(" · ");
}

// Creating or changing a format. Its questions change with it when it is saved.
function formatEditor(format, {onSave = () => {}, asNew = false} = {}) {
  const fresh = !format || asNew;
  const f = JSON.parse(JSON.stringify(format || {id: Formats.newId(), name: "", group: L("My formats", "Mis formatos"), type: "choice", instruction: "",
                                                 tags: [], options: 4, labels: [], prompt: "", passage: "", text: "", shuffle: true}));
  const users = fresh ? 0 : Formats.questions(f.id).length;
  const form = element("form", "qe fe");
  form.noValidate = true;
  const field = (label, control, help) => {
    const box = element("div", "qe-field");
    const name = element("label", "qe-label", label);
    control.id ||= "fe-" + Math.random().toString(36).slice(2, 8);
    name.htmlFor = control.id;
    box.append(name, control);
    if (control.tools) box.append(control.tools);
    if (help) box.append(element("p", "qe-help", help));
    return box;
  };
  const text = (value, onInput, placeholder = "") => {
    const node = element("input", "qe-input");
    node.type = "text";
    node.value = value || "";
    node.placeholder = placeholder;
    node.addEventListener("input", () => onInput(node.value));
    return node;
  };
  const area = (value, rows, onInput, lang = "") => {
    const node = element("textarea", "qe-text");
    node.rows = rows;
    node.value = value || "";
    if (lang) node.lang = lang;
    node.addEventListener("input", () => onInput(node.value));
    node.tools = mediaButtons(node);
    return node;
  };
  const choose = (value, options, onChange) => {
    const node = element("select", "qe-input");
    for (const [v, label] of options) node.append(Object.assign(element("option", "", label), {value: String(v)}));
    node.value = String(value);
    node.addEventListener("change", () => onChange(node.value));
    return node;
  };
  const check = (value, label, onChange) => {
    const box = element("label", "qe-check");
    const node = element("input");
    node.type = "checkbox";
    node.checked = !!value;
    node.addEventListener("change", () => onChange(node.checked));
    box.append(node, element("span", "", label));
    return box;
  };
  // Name, group, type
  const top = element("div", "qe-grid fe-top");
  const name = text(f.name, value => { f.name = value; }, L("e.g. Listening with a picture", "p. ej. Escucha con imagen"));
  name.required = true;
  top.append(field(L("Name", "Nombre"), name));
  const group = text(f.group, value => { f.group = value; }, L("My formats", "Mis formatos"));
  const groups = element("datalist");
  groups.id = "fe-groups-" + Math.random().toString(36).slice(2, 8);
  for (const g of Formats.groups()) groups.append(Object.assign(element("option"), {value: g}));
  group.setAttribute("list", groups.id);
  top.append(field(L("Group", "Grupo"), group), groups);
  const type = choose(f.type, Object.entries(TYPES).map(([id, info]) => [id, `${info.icon} ${info.name}`]), value => { f.type = value; drawSettings(); });
  type.disabled = users > 0;
  top.append(field(L("Question type", "Tipo de pregunta"), type,
                   users ? L(`Used by ${users} questions: to change the type, make a new format.`, `Lo usan ${users} preguntas: para cambiar el tipo, crea otro formato.`) : ""));
  form.append(top);
  // Instruction
  const instruction = area(f.instruction, 3, value => { f.instruction = value; });
  form.append(field(L("Instruction · Markdown (optional)", "Instrucción · Markdown (opcional)"), instruction,
                    L("Shown above every question with this format, as on an exam paper. It can hold a picture or a recording (🔗).",
                      "Se muestra encima de cada pregunta con este formato, como en un examen. Puede llevar una imagen o un audio (🔗).")));
  // Settings shared by its questions
  const settings = element("div", "fe-settings");
  form.append(element("h3", "fe-head", L("Settings of its questions", "Ajustes de sus preguntas")), settings);
  const tags = text((f.tags || []).join(", "), value => { f.tags = value.split(/[,，、]/).map(t => t.trim().replace(/^#/, "")).filter(Boolean); },
                    L("e.g. JLPT, listening", "p. ej. JLPT, escucha"));
  // For new questions only
  const template = element("details", "qe-more fe-template");
  template.append(element("summary", "", "✎ " + L("Starting text for new questions (optional)", "Texto inicial de las preguntas nuevas (opcional)")));
  const templateBody = element("div");
  template.append(templateBody);
  form.append(field(L("Tags of its questions", "Etiquetas de sus preguntas"), tags), template);
  function drawSettings() {
    settings.replaceChildren();
    const grid = element("div", "qe-grid");
    if (f.type === "choice") {
      // The answer options: each question writes its own, or the format fixes them for all.
      const fixedBox = element("div", "fe-fixed");
      const modes = element("div", "fe-fixed-modes");
      modes.setAttribute("role", "radiogroup");
      modes.setAttribute("aria-label", L("Answer options", "Opciones de respuesta"));
      for (const [value, label, help] of [[false, L("Each question writes its own", "Cada pregunta escribe las suyas"), L("The usual: different options in each question.", "Lo normal: opciones distintas en cada pregunta.")],
                                          [true, L("Fixed: the same in all its questions", "Fijas: las mismas en todas sus preguntas"), L("Each question only marks the right one(s). Changing them here changes them in every question.", "Cada pregunta solo marca la(s) correcta(s). Si las cambias aquí, cambian en todas sus preguntas.")]]) {
        const pill = btn("pd-pill", label, help);
        pill.setAttribute("role", "radio");
        pill.setAttribute("aria-checked", String(!!f.fixed === value));
        pill.addEventListener("click", () => {
          f.fixed = value;
          if (value) { f.labels = (f.labels || []).filter(t => String(t).trim()); while (f.labels.length < 2) f.labels.push(""); f.options = f.labels.length; }
          else delete f.fixed;
          drawSettings();
        });
        modes.append(pill);
      }
      fixedBox.append(element("span", "qe-label", L("Answer options", "Opciones de respuesta")), modes);
      if (f.fixed) {
        const rows = element("div", "qe-options");
        const drawRows = focus => {
          rows.replaceChildren();
          f.labels.forEach((value, i) => {
            const row = element("div", "qe-option");
            const input = text(value, typed => { f.labels[i] = typed; f.options = f.labels.length; preview.replaceChildren(...f.labels.map(t => renderMarkdown(t || "…"))); }, L(`Option ${i + 1}`, `Opción ${i + 1}`));
            const up = btn("qe-icon", "↑", L("Move up", "Subir"), true);
            up.disabled = i === 0;
            up.addEventListener("click", () => { f.labels.splice(i - 1, 0, f.labels.splice(i, 1)[0]); drawRows(i - 1); });
            const remove = btn("qe-icon", "×", L("Remove option", "Quitar opción"), true);
            remove.disabled = f.labels.length <= 2;
            remove.addEventListener("click", () => { f.labels.splice(i, 1); f.options = f.labels.length; drawRows(); });
            row.append(element("span", "fe-fixed-number", String(i + 1)), input, up, remove);
            rows.append(row);
          });
          preview.replaceChildren(...f.labels.map(t => renderMarkdown(t || "…")));
          if (focus !== undefined) rows.children[focus]?.querySelector("input")?.focus();
        };
        const preview = element("div", "fe-fixed-preview");
        const add = btn("qe-add", "＋ " + L("Add option", "Añadir opción"));
        add.addEventListener("click", () => { if (f.labels.length < 8) { f.labels.push(""); f.options = f.labels.length; drawRows(f.labels.length - 1); } });
        drawRows();
        fixedBox.append(rows, add, element("p", "qe-help", L("Furigana {漢字|かんじ} and pitch accent {はし:2} work here too. As they look:", "Aquí también valen el furigana {漢字|かんじ} y el acento {はし:2}. Así se ven:")), preview);
      }
      settings.append(fixedBox);
      settings.append(check(f.shuffle !== false, L("Shuffle the options", "Barajar las opciones"), value => { f.shuffle = value; }));
      grid.append(field(L("Layout of the options", "Disposición de las opciones"),
        choose(f.layout || "list", [["list", L("In a list", "En lista")], ["grid", L("In a grid", "En cuadrícula")]], value => { f.layout = value; })));
    }
    if (f.type === "cloze" || f.type === "short") {
      grid.append(field(L("How typed answers are compared", "Cómo se comparan las respuestas escritas"),
        choose(f.tolerance || "normal", Object.entries(TOLERANCES), value => { f.tolerance = value; })));
    }
    grid.append(field(L("Audio and video plays", "Reproducciones de audio y vídeo"),
      choose(f.plays || 0, [[0, L("Unlimited", "Sin límite")], [1, L("Once", "Una vez")], [2, L("Twice", "Dos veces")], [3, L("Three times", "Tres veces")]], value => { f.plays = Number(value); })));
    grid.append(field(L("Time to answer", "Tiempo para responder"),
      choose(f.seconds || 0, [[0, L("No limit", "Sin límite")], ...[10, 15, 20, 30, 45, 60, 90, 120, 180, 300].map(n => [n, n < 60 ? `${n} s` : `${n / 60} min`])], value => { f.seconds = Number(value); })));
    const points = element("input", "qe-input qe-number");
    points.type = "number";
    points.min = "0.5";
    points.max = "100";
    points.step = "0.5";
    points.value = String(f.points ?? 1);
    points.addEventListener("input", () => { const n = Number(points.value); f.points = Number.isFinite(n) && n > 0 ? Math.min(100, n) : 1; });
    grid.append(field(L("Points in an exam", "Puntos en un examen"), points));
    grid.append(field(L("Text size", "Tamaño del texto"),
      choose(f.size || "", [["s", L("Small", "Pequeño")], ["", L("Normal", "Normal")], ["l", L("Large", "Grande")], ["xl", L("Very large", "Muy grande")]], value => { f.size = value; })));
    grid.append(field(L("Furigana", "Furigana"),
      choose(f.furigana || "", [["", L("Show", "Mostrar")], ["hover", L("On hover or tap", "Al pasar el ratón o tocar")], ["hide", L("Hide", "Ocultar")]], value => { f.furigana = value; })));
    settings.append(grid, check(f.autoplay, L("Start the first audio or video on its own", "Empezar solo el primer audio o vídeo"), value => { f.autoplay = value; }));
    // Starting text of a new question
    templateBody.replaceChildren();
    if (f.type === "choice" && !f.fixed) {
      const row = element("div", "qe-grid");
      row.append(field(L("Number of options", "Número de opciones"), choose(f.options || 4, [2, 3, 4, 5, 6].map(n => [n, String(n)]), value => { f.options = Number(value); })));
      row.append(field(L("Fixed option texts (optional)", "Textos fijos de las opciones (opcional)"),
                       text((f.labels || []).join(", "), value => { f.labels = value.split(/[,，、]/).map(t => t.trim()).filter(Boolean); }, "1, 2, 3, 4"),
                       L("For listening tasks whose options are only numbers.", "Para escuchas cuyas opciones son solo números.")));
      templateBody.append(row);
    }
    if (f.type === "cloze") templateBody.append(field(L("Text with blanks", "Texto con huecos"), area(f.text, 2, value => { f.text = value; }, "ja")));
    else templateBody.append(field(L("Question text", "Texto de la pregunta"), area(f.prompt, 2, value => { f.prompt = value; })));
    templateBody.append(field(L("Reading text, picture or recording", "Texto de lectura, imagen o audio"), area(f.passage, 2, value => { f.passage = value; })));
  }
  drawSettings();
  const errors = element("ul", "qe-errors");
  const foot = element("div", "qe-foot");
  const cancel = btn("qe-secondary", L("Cancel", "Cancelar"));
  const save = element("button", "qe-primary", users ? L(`Save · changes ${users} questions`, `Guardar · cambia ${users} preguntas`) : L("Save", "Guardar"));
  save.type = "submit";
  foot.append(element("span", "qe-spacer"), cancel, save);
  form.append(errors, foot);
  const initial = JSON.stringify(f);
  const close = modal(fresh ? L("New format", "Nuevo formato") : L("Edit format", "Editar formato"), form,
                      {wide: true, canClose: () => JSON.stringify(f) === initial || confirm(L("Discard the changes?", "¿Descartar los cambios?"))});
  cancel.addEventListener("click", () => { if (JSON.stringify(f) === initial || confirm(L("Discard the changes?", "¿Descartar los cambios?"))) close(); });
  form.addEventListener("submit", event => {
    event.preventDefault();
    f.name = (f.name || "").trim();
    f.group = (f.group || "").trim() || L("My formats", "Mis formatos");
    if (!f.name) { errors.replaceChildren(element("li", "", L("Give it a name.", "Ponle un nombre."))); name.focus(); return; }
    if (f.type === "choice" && f.fixed) {
      f.labels = (f.labels || []).map(t => String(t).trim()).filter(Boolean);
      if (f.labels.length < 2) { errors.replaceChildren(element("li", "", L("Fixed options: write at least two.", "Opciones fijas: escribe al menos dos."))); while (f.labels.length < 2) f.labels.push(""); drawSettings(); return; }
      if (new Set(f.labels).size < f.labels.length) { errors.replaceChildren(element("li", "", L("Two fixed options are the same.", "Hay dos opciones fijas iguales."))); return; }
      f.options = f.labels.length;
    }
    if (f.type !== "choice") delete f.fixed;
    if (Formats.all().some(other => other.id !== f.id && other.name.toLowerCase() === f.name.toLowerCase())) {
      errors.replaceChildren(element("li", "", L("Another format already has that name.", "Ya hay otro formato con ese nombre."))); name.focus(); return;
    }
    for (const key of Object.keys(f)) if (f[key] === undefined) delete f[key];
    if (!Formats.isDefault(f.id)) delete f.builtin;
    Formats.put(f);
    close();
    toast("✓ " + (users ? L(`Saved. Its ${users} questions were updated.`, `Guardado. Sus ${users} preguntas se han actualizado.`) : L("Format saved.", "Formato guardado.")), [], 3500);
    onSave(f);
  });
  setTimeout(() => name.focus(), 0);
}

function problems(q) {
  const out = [];
  const need = text => out.push(text);
  switch (q.type) {
    case "choice":
      if (!plain(q.prompt)) need(L("Write the question.", "Escribe la pregunta."));
      if ((q.options || []).length < 2) need(L("Add at least two options.", "Añade al menos dos opciones."));
      if (!(q.options || []).some(o => o.correct)) need(L("Mark at least one option as correct.", "Marca al menos una opción como correcta."));
      break;
    case "truefalse": if (!plain(q.prompt)) need(L("Write the statement.", "Escribe la afirmación.")); break;
    case "cloze": if (!parseCloze(q.text).some(p => p.blank !== undefined)) need(L("Put at least one answer between [brackets].", "Pon al menos una respuesta entre [corchetes].")); break;
    case "short":
      if (!plain(q.prompt)) need(L("Write the question.", "Escribe la pregunta."));
      if (!(q.answers || []).length) need(L("Write at least one accepted answer.", "Escribe al menos una respuesta aceptada."));
      break;
    case "order": if ((q.chunks || []).length < 2) need(L("Split the sentence into at least two pieces with /.", "Divide la frase en al menos dos fragmentos con /.")); break;
    case "match": if ((q.pairs || []).length < 2) need(L("Fill in at least two pairs.", "Completa al menos dos parejas.")); break;
    case "star":
      if ((q.pieces || []).length < 3) need(L("Write at least three pieces (the JLPT uses four), separated by /.", "Escribe al menos tres fragmentos (el JLPT usa cuatro), separados por /."));
      break;
    case "card":
      if (!plain(q.prompt)) need(L("Write the front.", "Escribe el anverso."));
      if (!plain(q.back)) need(L("Write the back.", "Escribe el reverso."));
      break;
  }
  return out;
}
// Deletes questions at once and offers to undo it for a few seconds (they go back into
// their banks, in their places). `after` redraws whatever shows them.
function deleteQuestions(ids, after = () => {}) {
  ids = [].concat(ids);
  const gone = ids.map(id => Questions.get(id)).filter(Boolean);
  if (!gone.length) return;
  const banks = JSON.parse(JSON.stringify(Banks.data.banks));
  Questions.remove(ids);
  after();
  toast(gone.length === 1 ? L("Question deleted.", "Pregunta eliminada.") : L(`${gone.length} questions deleted.`, `${gone.length} preguntas eliminadas.`),
        [[L("Undo", "Deshacer"), () => {
          for (const q of gone) Questions.data.questions[q.id] = q;
          for (const [id, bank] of Object.entries(banks)) { const now = Banks.get(id); if (now) now.items = bank.items.filter(item => Questions.get(item)); }
          Questions.save(); Banks.save();
          after();
        }]], 9000);
}
// A menu that puts questions into a bank (or a new one): `run(bank)`.
function bankMenu(label, run) {
  const select = element("select", "bank-select");
  select.setAttribute("aria-label", label);
  select.append(Object.assign(element("option", "", label), {value: ""}));
  for (const bank of Banks.all()) select.append(Object.assign(element("option", "", bank.name), {value: bank.id}));
  select.append(Object.assign(element("option", "", "＋ " + L("New bank…", "Nuevo banco…")), {value: "new"}));
  select.addEventListener("change", () => {
    let id = select.value;
    select.value = "";
    if (!id) return;
    if (id === "new") {
      const name = prompt(L("Name of the new bank", "Nombre del nuevo banco"));
      if (!name || !name.trim()) return;
      id = Banks.create(name.trim()).id;
    }
    run(Banks.get(id));
  });
  return select;
}
// A coloured dot and name for a bank.
function bankChip(bank, className = "bank-chip") {
  const chip = element("span", className);
  chip.style.setProperty("--bank", bank.color || "#888");
  chip.append(element("span", "bank-dot"), element("span", "", bank.name || L("Untitled bank", "Banco sin nombre")));
  return chip;
}
// The banks a question is in, as toggles, and a way to make a new bank on the spot.
function bankPicker(chosen, onChange = () => {}) {
  const box = element("div", "bank-picker");
  // Many banks: the chosen ones and a dozen more, and a search for the rest.
  const state = {query: "", all: false};
  const draw = () => {
    box.replaceChildren();
    const banks = Banks.all();
    const many = banks.length > 12;
    const needle = fold(state.query.trim());
    let left = 0;
    if (many) {
      const search = element("input", "qe-input bank-picker-search");
      search.type = "search";
      search.placeholder = L(`Search ${banks.length} banks…`, `Buscar en ${banks.length} bancos…`);
      search.value = state.query;
      search.addEventListener("input", () => { state.query = search.value; draw(); box.querySelector(".bank-picker-search").focus(); });
      search.addEventListener("keydown", event => { if (event.key === "Enter") event.preventDefault(); });
      box.append(search);
    }
    const ordered = many ? [...banks.filter(bank => chosen.has(bank.id)), ...banks.filter(bank => !chosen.has(bank.id))] : banks;
    ordered.forEach((bank, k) => {
      if (many && !chosen.has(bank.id) && (needle ? !fold(bank.name || "").includes(needle) : !state.all && k >= 12)) { left++; return; }
      const node = btn("bank-toggle", "");
      node.style.setProperty("--bank", bank.color);
      node.append(element("span", "bank-dot"), element("span", "", bank.name || L("Untitled bank", "Banco sin nombre")));
      node.setAttribute("aria-pressed", String(chosen.has(bank.id)));
      node.addEventListener("click", () => { chosen.has(bank.id) ? chosen.delete(bank.id) : chosen.add(bank.id); onChange(); draw(); });
      box.append(node);
    });
    if (many && !needle && (left || state.all)) {
      const more = btn("bank-toggle bank-more", state.all ? L("Show fewer", "Mostrar menos") : L(`＋${left} more`, `＋${left} más`));
      more.addEventListener("click", () => { state.all = !state.all; draw(); });
      box.append(more);
    }
    const add = btn("bank-toggle bank-new", "＋ " + L("New bank", "Nuevo banco"));
    add.addEventListener("click", () => {
      const input = element("input", "qe-input bank-new-name");
      input.placeholder = L("Name of the new bank", "Nombre del nuevo banco");
      const ok = btn("qe-secondary", L("Create", "Crear"));
      const make = () => {
        const name = input.value.trim();
        if (!name) { draw(); return; }
        chosen.add(Banks.create(name).id);
        onChange();
        draw();
      };
      ok.addEventListener("click", make);
      input.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); event.stopPropagation(); make(); }
        if (event.key === "Escape") { event.stopPropagation(); draw(); }
      });
      add.replaceWith(input, ok);
      input.focus();
    });
    box.append(add);
  };
  draw();
  return box;
}

// `grammar` is {key, expression, levels} (null: pick one, on the Practice page). `sources` are
// the grammar page's sources; `banks` the banks a new question goes into.
// `onDone(question|null, again)` is called on save or cancel.
function questionEditor(container, {question = null, grammar = null, sources = [], prefill = null, banks = null, onDone}) {
  const draft = Object.assign(blankQuestion(), question ? JSON.parse(JSON.stringify(question)) : {}, prefill || {});
  if (question && question.type === "order") draft.chunks = [...question.chunks];
  if (draft.format && !Formats.get(draft.format)) Formats.unlink(draft);
  const linked = () => Formats.get(draft.format);
  // A setting the linked format decides is shown but cannot be changed here.
  const lockNode = (node, key) => {
    if (!node || !linked() || !formatKeys(draft.type).includes(key)) return node;
    node.disabled = true;
    node.title = L("Set by the format (unlink the question to change it)", "Lo define el formato (desliga la pregunta para cambiarlo)");
    const box = node.closest && node.closest(".qe-field, .qe-check");
    if (box) box.classList.add("qe-locked");
    return node;
  };
  let chosen = grammar || (question && question.grammar !== undefined ? {key: question.grammar, expression: question.expression, levels: question.levels || []} : null) ||
    (prefill && prefill.grammar ? {key: prefill.grammar, expression: prefill.expression || "", levels: prefill.levels || []} : null);
  let onGrammarChange = () => {};
  // A new question from a source with a single entry here belongs to that entry.
  if (!question && draft.source && !draft.entry) {
    const source = sources.find(s => s.name === draft.source);
    if (source && source.entries && source.entries.length === 1) draft.entry = source.entries[0].id;
  }
  const inBanks = new Set(question && question.id ? Banks.of(question.id).map(b => b.id) : (banks || []).filter(id => Banks.get(id)));
  const snapshot = () => JSON.stringify([cleanQuestion(draft), [...inBanks].sort()]);
  const initial = snapshot();
  const form = element("form", "qe");
  form.noValidate = true;
  const field = (label, control, help) => {
    const box = element("div", "qe-field");
    const name = element("label", "qe-label", label);
    if (control.id === "") control.id = "qe-" + Math.random().toString(36).slice(2, 8);
    name.htmlFor = control.id;
    box.append(name, control);
    if (control.tools) box.append(control.tools);
    if (help) box.append(element("p", "qe-help", help));
    return box;
  };
  const area = (value, rows, lang, onInput, images = false) => {
    const node = element("textarea", "qe-text");
    node.rows = rows;
    node.value = value || "";
    if (lang) node.lang = lang;
    node.addEventListener("input", () => onInput(node.value));
    if (images) node.tools = mediaButtons(node);
    return node;
  };
  // A one-line text that can hold a picture or a sound too (options, pairs).
  const richInput = (value, onInput, placeholder) => {
    const node = input(value, onInput, placeholder);
    const wrap = element("span", "qe-rich-input");
    wrap.append(node, mediaButtons(node, {compact: true}));
    wrap.input = node;
    return wrap;
  };
  const input = (value, onInput, placeholder = "") => {
    const node = element("input", "qe-input");
    node.type = "text";
    node.value = value || "";
    node.placeholder = placeholder;
    node.addEventListener("input", () => onInput(node.value));
    return node;
  };
  // Type
  const types = element("div", "qe-types");
  types.setAttribute("role", "radiogroup");
  types.setAttribute("aria-label", L("Question type", "Tipo de pregunta"));
  const typeButtons = Object.entries(TYPES).map(([type, info]) => {
    const node = btn("qe-type", "", info.help);
    node.setAttribute("role", "radio");
    node.append(element("span", "qe-type-icon", info.icon), element("span", "", info.name));
    node.addEventListener("click", () => { draft.type = type; drawType(); });
    node.dataset.type = type;
    types.append(node);
    return node;
  });
  form.append(types);
  if (linked()) for (const node of typeButtons) if (node.dataset.type !== draft.type) { node.disabled = true; node.title = L("The format sets the type", "El tipo lo define el formato"); }
  // Format: linked, the question takes the format's type, instruction and settings, and changes
  // when the format changes. Unlinking keeps all of it and makes everything editable again.
  let replaced = null;
  const rebuild = (next, message) => {
    if (!grammar && chosen && chosen.key) Object.assign(next, {grammar: chosen.key, expression: chosen.expression, levels: chosen.levels || []});
    next.format ||= "";
    next.instruction ||= "";
    container.replaceChildren();
    replaced = questionEditor(container, {question, grammar, sources, prefill: next, banks: [...inBanks], onDone});
    if (message) toast(message, [], 4500);
  };
  const formatBox = element("div", "qe-field qe-formatbox");
  const formats = element("select", "qe-input qe-format");
  formats.id = "qe-format-" + Math.random().toString(36).slice(2, 8);
  formats.append(Object.assign(element("option", "", L("No format", "Sin formato")), {value: ""}));
  for (const name of Formats.groups()) {
    const group = element("optgroup");
    group.label = name;
    for (const f of Formats.all().filter(f => (f.group || L("My formats", "Mis formatos")) === name)) {
      group.append(Object.assign(element("option", "", `${(TYPES[f.type] || {}).icon || ""} ${f.name}`), {value: f.id}));
    }
    formats.append(group);
  }
  formats.value = linked() ? draft.format : "";
  formats.addEventListener("change", () => {
    const f = Formats.get(formats.value);
    const next = JSON.parse(JSON.stringify(draft));
    if (draft.format) Formats.unlink(next);
    if (!f) { rebuild(next, "✓ " + L("Unlinked: now every part of it can be edited.", "Desligada: ahora puedes editarla entera.")); return; }
    Formats.apply(next, f, {fresh: true});
    rebuild(next, "✓ " + L(`Linked to “${f.name}”: it takes its type, instruction and settings.`, `Vinculada a «${f.name}»: toma su tipo, su instrucción y sus ajustes.`));
  });
  const formatLabel = element("label", "qe-label", L("Format", "Formato"));
  formatLabel.htmlFor = formats.id;
  formatBox.append(formatLabel, formats);
  if (linked()) {
    const f = linked();
    const others = Formats.questions(f.id).filter(q => !question || q.id !== question.id).length;
    const note = element("p", "qe-linked");
    note.append(element("span", "", L(`Its type, instruction and settings come from “${f.name}”`, `Su tipo, su instrucción y sus ajustes vienen de «${f.name}»`) +
                                    (others ? L(` (as for ${others} more)`, ` (igual que en ${others} más)`) : "") + ". "));
    const unlink = btn("qe-linkbtn", L("Unlink", "Desligar"), L("Keep everything as it is and edit it freely", "Conservarlo todo tal cual y poder editarlo libremente"));
    unlink.addEventListener("click", () => { formats.value = ""; formats.dispatchEvent(new Event("change")); });
    note.append(unlink);
    formatBox.append(note);
    if ((f.instruction || "").trim()) {
      const instruction = renderMarkdown(f.instruction);
      instruction.classList.add("qe-instruction");
      formatBox.append(instruction);
    }
  } else {
    formatBox.append(element("p", "qe-help", L("Optional. A format gives the question its type, an instruction and settings, shared with every question that uses it (Practice › Formats).",
                                                 "Opcional. Un formato le da a la pregunta su tipo, una instrucción y unos ajustes, compartidos con todas las preguntas que lo usan (Práctica › Formatos).")));
  }
  form.append(formatBox);
  // Grammar (on the Practice page) and source
  if (!grammar) {
    const box = element("div", "qe-field");
    box.append(element("span", "qe-label", L("Grammar", "Gramática")));
    const picked = element("div", "qe-grammar");
    const search = element("input", "qe-input");
    search.type = "search";
    search.placeholder = L("Search a grammar (optional)…", "Busca una gramática (opcional)…");
    const list = element("div", "qe-suggest");
    const drawPicked = () => {
      picked.replaceChildren();
      if (chosen && chosen.key) {
        const chip = element("span", "qe-chip");
        const word = element("span", "", chosen.expression);
        word.lang = "ja";
        const x = btn("qe-chip-x", "×", L("Remove", "Quitar"), true);
        x.addEventListener("click", () => { chosen = null; drawPicked(); onGrammarChange(); });
        chip.append(word, x);
        picked.append(chip);
        search.hidden = true;
      } else {
        picked.append(element("span", "qe-help", L("No grammar: a general question.", "Sin gramática: una pregunta general.")));
        search.hidden = false;
      }
    };
    search.addEventListener("input", async () => {
      list.replaceChildren();
      const words = fold(search.value).split(" ").filter(Boolean);
      if (!words.length) return;
      let records;
      try { records = (await loadRecords()).list; } catch { return; }
      for (const record of records.filter(r => words.every(w => fold(`${r.terms} ${r.title || ""}`).includes(w))).slice(0, 8)) {
        const option = btn("qe-suggest-item", "");
        const word = element("strong", "", record.expression);
        word.lang = "ja";
        option.append(word, element("span", "", " " + (record.title || record.summary || "").slice(0, 60)));
        option.addEventListener("click", () => {
          chosen = {key: record.key, expression: record.expression, levels: record.levels};
          search.value = "";
          list.replaceChildren();
          drawPicked();
          onGrammarChange();
        });
        list.append(option);
      }
    });
    box.append(picked, search, list);
    form.append(box);
    drawPicked();
  }
  // Source, and one entry of it (both optional)
  const sourceSelect = element("select", "qe-input");
  const entrySelect = element("select", "qe-input");
  const sourceBox = field(L("Source", "Fuente"), sourceSelect);
  const entryBox = field(L("Entry of the source", "Entrada de la fuente"), entrySelect,
                         L("Optional. The question is then listed under that entry, here and in the source's list of entries.",
                           "Opcional. La pregunta aparece entonces junto a esa entrada, aquí y en la lista de entradas de la fuente."));
  form.append(sourceBox, entryBox);
  let knownSources = [];
  const option = (value, text) => Object.assign(element("option", "", text), {value});
  const currentSource = () => knownSources.find(s => s.name === sourceSelect.value) || null;
  // A question's source or entry that is not on the page any more is kept (and shown as it was saved).
  const setSources = list => {
    knownSources = list.map(s => ({...s, entries: [...(s.entries || [])]}));
    if (draft.source && !knownSources.some(s => s.name === draft.source)) knownSources.push({name: draft.source, label: draft.sourceLabel || draft.source, entries: []});
    const mine = knownSources.find(s => s.name === draft.source);
    if (draft.entry && mine && !mine.entries.some(e => e.id === draft.entry)) mine.entries.push({id: draft.entry, label: draft.entryLabel || draft.entry});
    sourceSelect.replaceChildren(option("", L("General (the whole grammar)", "General (toda la gramática)")), ...knownSources.map(s => option(s.name, s.label)));
    sourceSelect.value = draft.source || "";
    sourceBox.hidden = !knownSources.length;
    drawEntries();
  };
  const drawEntries = () => {
    const source = currentSource();
    entrySelect.replaceChildren(option("", L("The whole source (no particular entry)", "Toda la fuente (sin una entrada concreta)")),
                                ...(source ? source.entries.map(e => option(e.id, entryName(source, e))) : []));
    entrySelect.value = source && source.entries.some(e => e.id === draft.entry) ? draft.entry : "";
    entryBox.hidden = !source || !source.entries.length;
  };
  sourceSelect.addEventListener("change", () => {
    draft.source = sourceSelect.value;
    const source = currentSource();
    // A source with a single entry here: that entry is the natural choice.
    draft.entry = source && source.entries.length === 1 ? source.entries[0].id : "";
    drawEntries();
  });
  entrySelect.addEventListener("change", () => { draft.entry = entrySelect.value; });
  // On the Practice page the sources are those of the grammar you pick.
  let sourcesFor = null;
  const loadSources = (changed = false) => {
    if (grammar) return;
    const key = chosen && chosen.key || "";
    sourcesFor = key;
    if (changed) { draft.source = ""; draft.entry = ""; }
    setSources([]);
    if (key) grammarSources(key).then(list => { if (sourcesFor === key) setSources(list); });
  };
  if (grammar) setSources(sources); else { onGrammarChange = () => loadSources(true); loadSources(); }
  // A shared material (a text, picture or recording several questions depend on, with its own
  // rules), or as before a text written in the question itself.
  const passageBox = element("details", "qe-more qe-passage");
  passageBox.open = !!(Materials.get(draft.material) || (draft.passage || "").trim());
  passageBox.append(element("summary", "", "📄 " + L("Shared material: a text, picture or recording for several questions (optional)", "Material compartido: texto, imagen o audio para varias preguntas (opcional)")));
  const materialBody = element("div", "qe-material");
  passageBox.append(materialBody);
  const drawMaterialPick = () => {
    materialBody.replaceChildren();
    const m = Materials.get(draft.material);
    if (!m) draft.material = "";
    const pick = element("select", "qe-input qe-material-select");
    pick.setAttribute("aria-label", L("Shared material", "Material compartido"));
    pick.append(new Option(L("None", "Ninguno"), ""));
    for (const x of Materials.all()) pick.append(new Option(`${Materials.name(x)} · ${questionCount(Materials.questions(x.id).length)}`, x.id));
    pick.append(new Option("＋ " + L("New material…", "Nuevo material…"), "+new"));
    pick.value = m ? m.id : "";
    pick.addEventListener("change", () => {
      if (pick.value === "+new") { pick.value = m ? m.id : ""; materialEditor({material: (draft.passage || "").trim() ? {body: draft.passage} : null, onSave: saved => { draft.material = saved.id; drawMaterialPick(); }}); return; }
      if (pick.value && (draft.passage || "").trim() && !confirm(L("The text written in this question is replaced by the material. Go on?", "El texto escrito en esta pregunta se sustituye por el material. ¿Seguir?"))) { pick.value = m ? m.id : ""; return; }
      draft.material = pick.value;
      drawMaterialPick();
    });
    const line = element("div", "qe-material-row");
    line.append(pick);
    if (m) {
      const edit = btn("quiz-secondary", "✎ " + L("Edit the material", "Editar el material"));
      edit.addEventListener("click", () => materialEditor({material: m, onSave: () => drawMaterialPick()}));
      line.append(edit);
    }
    materialBody.append(line);
    if (m) {
      materialBody.append(element("p", "qe-help", materialRules(m) + ". " + L("Its questions always go together, in their order. “Save and add another” keeps it.", "Sus preguntas van siempre juntas y en orden. «Guardar y crear otra» lo conserva.")));
      const shown = renderMarkdown(m.body || "");
      shown.classList.add("qv-passage", "qe-material-preview");
      materialBody.append(shown);
      return;
    }
    // A text of its own, as before: questions with the same text go together too.
    const passage = area(draft.passage, 4, "", value => { draft.passage = value; convert.hidden = !value.trim(); }, true);
    passage.setAttribute("aria-label", L("Text of this question", "Texto de esta pregunta"));
    const convert = btn("quiz-secondary qe-material-convert", "📄 " + L("Turn it into a shared material", "Convertirlo en material compartido"),
                        L("Questions with this same text are linked to it too", "Las preguntas con este mismo texto también quedan ligadas a él"));
    convert.hidden = !(draft.passage || "").trim();
    convert.addEventListener("click", () => {
      const text = (draft.passage || "").trim();
      materialEditor({material: {body: draft.passage}, onSave: saved => {
        let linked = 0;
        for (const q of Questions.all()) if (q.id !== draft.id && (q.passage || "").trim() === text) { q.material = saved.id; delete q.passage; q.updated = Date.now(); linked++; }
        if (linked) Questions.save();
        draft.material = saved.id;
        draft.passage = "";
        drawMaterialPick();
        if (linked) toast("✓ " + L(`${questionCount(linked)} with the same text linked too.`, `También quedan ligadas ${questionCount(linked)} con el mismo texto.`), [], 4000);
      }});
    });
    materialBody.append(element("p", "qe-label-small", L("…or a text only in this question (questions with the same text go together):", "…o un texto solo en esta pregunta (las que tengan el mismo texto van juntas):")),
                        passage, passage.tools, convert);
  };
  drawMaterialPick();
  form.append(passageBox);
  // Prompt
  const promptLabel = element("label", "qe-label");
  const prompt = area(draft.prompt, 3, "", value => { draft.prompt = value; }, true);
  prompt.id = "qe-prompt";
  promptLabel.htmlFor = prompt.id;
  const promptBox = element("div", "qe-field");
  promptBox.append(promptLabel, prompt, prompt.tools);
  form.append(promptBox);
  const specific = element("div", "qe-specific");
  form.append(specific);
  // Explanation and banks
  const explanation = area(draft.explanation, 2, "", value => { draft.explanation = value; }, true);
  form.append(field(L("Explanation (shown after answering, optional)", "Explicación (se muestra al corregir, opcional)"), explanation));
  form.append(moreOptions());
  const bankBox = element("div", "qe-field");
  bankBox.append(element("span", "qe-label", L("Banks", "Bancos")), bankPicker(inBanks),
                 element("p", "qe-help", L("Optional. A question can be in several banks, or in none.", "Opcional. Una pregunta puede estar en varios bancos, o en ninguno.")));
  form.append(bankBox);
  const errors = element("ul", "qe-errors");
  errors.setAttribute("aria-live", "polite");
  form.append(errors);
  const foot = element("div", "qe-foot");
  const tryIt = btn("qe-secondary", "▶ " + L("Try it", "Probar"), L("Answer it as in a practice (nothing is recorded)", "Respóndela como en una práctica (no se registra nada)"));
  const cancel = btn("qe-secondary", L("Cancel", "Cancelar"));
  const again = btn("qe-secondary", L("Save and add another", "Guardar y crear otra"));
  const save = element("button", "qe-primary", L("Save", "Guardar"));
  save.type = "submit";
  save.title = "Ctrl+Enter";
  foot.append(tryIt, element("span", "qe-spacer"), cancel, again, save);
  form.append(foot);
  container.replaceChildren(form);

  function choose(value, options, onChange) {
    const node = element("select", "qe-input");
    for (const [v, label] of options) node.append(Object.assign(element("option", "", label), {value: String(v)}));
    node.value = String(value);
    node.addEventListener("change", () => onChange(node.value));
    return node;
  }
  function toleranceField() {
    const node = choose(draft.tolerance || "normal", Object.entries(TOLERANCES), value => { draft.tolerance = value; });
    const box = field(L("How typed answers are compared", "Cómo se comparan las respuestas escritas"), node);
    lockNode(node, "tolerance");
    return box;
  }
  // Hint, tags, points, time, look and sound: folded away until wanted.
  function moreOptions() {
    const box = element("details", "qe-more");
    box.open = Object.keys(EXTRAS).some(key => !["layout", "tolerance", "material", "passage"].includes(key) && JSON.stringify(draft[key] ?? EXTRAS[key]) !== JSON.stringify(EXTRAS[key]));
    box.append(element("summary", "", "⚙ " + L("More options: hint, tags, points, time, size, furigana, audio", "Más opciones: pista, etiquetas, puntos, tiempo, tamaño, furigana, audio")));
    const hint = area(draft.hint, 2, "", value => { draft.hint = value; }, true);
    box.append(field(L("Hint (shown only if asked for, with 💡 or H)", "Pista (solo se muestra si la pides, con 💡 o H)"), hint));
    const tags = input((draft.tags || []).join(", "), value => { draft.tags = value.split(/[,，、]/); }, L("e.g. listening, Thursday exam", "p. ej. escucha, examen jueves"));
    const known = allTags();
    if (known.length) {
      const list = element("datalist");
      list.id = "qe-tags-" + Math.random().toString(36).slice(2, 8);
      for (const tag of known) list.append(Object.assign(element("option"), {value: tag}));
      tags.setAttribute("list", list.id);
      box.append(list);
    }
    box.append(field(L("Tags (separated by commas)", "Etiquetas (separadas por comas)"), tags,
                     known.length ? L("Yours: ", "Las tuyas: ") + known.join(", ") : L("To find the question and build exams with them.", "Para encontrar la pregunta y crear exámenes con ellas.")));
    const grid = element("div", "qe-grid");
    const points = element("input", "qe-input qe-number");
    points.type = "number";
    points.min = "0.5";
    points.max = "100";
    points.step = "0.5";
    points.value = String(draft.points ?? 1);
    points.addEventListener("input", () => { const n = Number(points.value); draft.points = Number.isFinite(n) && n > 0 ? Math.min(100, n) : 1; });
    grid.append(field(L("Points in an exam", "Puntos en un examen"), points));
    grid.append(field(L("Time to answer", "Tiempo para responder"),
      choose(draft.seconds || 0, [[0, L("No limit", "Sin límite")], ...[10, 15, 20, 30, 45, 60, 90, 120, 180, 300].map(n => [n, n < 60 ? `${n} s` : `${n / 60} min`])],
             value => { draft.seconds = Number(value); })));
    grid.append(field(L("Text size", "Tamaño del texto"),
      choose(draft.size || "", [["s", L("Small", "Pequeño")], ["", L("Normal", "Normal")], ["l", L("Large", "Grande")], ["xl", L("Very large", "Muy grande")]], value => { draft.size = value; })));
    grid.append(field(L("Furigana", "Furigana"),
      choose(draft.furigana || "", [["", L("Show", "Mostrar")], ["hover", L("On hover or tap", "Al pasar el ratón o tocar")], ["hide", L("Hide", "Ocultar")]], value => { draft.furigana = value; })));
    grid.append(field(L("Audio and video plays", "Reproducciones de audio y vídeo"),
      choose(draft.plays || 0, [[0, L("Unlimited", "Sin límite")], [1, L("Once", "Una vez")], [2, L("Twice", "Dos veces")], [3, L("Three times", "Tres veces")]],
             value => { draft.plays = Number(value); })));
    box.append(grid);
    grid.querySelectorAll("input, select").forEach((node, i) => lockNode(node, ["points", "seconds", "size", "furigana", "plays"][i]));
    const auto = element("label", "qe-check");
    const autoBox = element("input");
    autoBox.type = "checkbox";
    autoBox.checked = !!draft.autoplay;
    autoBox.addEventListener("change", () => { draft.autoplay = autoBox.checked; });
    auto.append(autoBox, element("span", "", L("Start the first audio or video on its own when the question appears", "Empezar solo el primer audio o vídeo al mostrar la pregunta")));
    lockNode(autoBox, "autoplay");
    box.append(auto, element("p", "qe-help", L("Furigana: write the reading as {漢字|かんじ} in any text of the question; pitch accent as {はし:2} (kana and accent number: 0 heiban, 1 atamadaka…). Pictures, audio and video: 🔗 with a link. The plays limit does not apply to YouTube.",
                                               "Furigana: escribe la lectura así: {漢字|かんじ}, en cualquier texto de la pregunta; el acento tonal, así: {はし:2} (kana y número de acento: 0 平板, 1 頭高…). Imágenes, audio y vídeo: 🔗 con un enlace. El límite de reproducciones no se aplica a YouTube.")));
    return box;
  }
  function drawType() {
    for (const node of typeButtons) node.setAttribute("aria-checked", String(node.dataset.type === draft.type));
    const labels = {choice: L("Question", "Pregunta"), truefalse: L("Statement", "Afirmación"), cloze: L("Instruction or hint (optional)", "Instrucción o pista (opcional)"),
                    short: L("Question", "Pregunta"), order: L("Instruction or translation (optional)", "Instrucción o traducción (opcional)"),
                    match: L("Instruction (optional)", "Instrucción (opcional)"), card: L("Front", "Anverso"), star: L("Instruction (optional)", "Instrucción (opcional)")};
    promptLabel.textContent = labels[draft.type] + " · Markdown";
    specific.replaceChildren();
    const type = draft.type;
    if (type === "choice") {
      const list = element("div", "qe-options");
      // A format with fixed options: they are shown as they look; only the right one is chosen here.
      const fixed = linked() && linked().type === "choice" && linked().fixed;
      const drawOptions = () => {
        list.replaceChildren();
        draft.options.forEach((option, i) => {
          const row = element(fixed ? "label" : "div", "qe-option" + (fixed ? " is-fixed" : ""));
          const right = element("input");
          right.type = "checkbox";
          right.checked = !!option.correct;
          right.title = L("Correct", "Correcta");
          right.setAttribute("aria-label", L(`Option ${i + 1} is correct`, `La opción ${i + 1} es correcta`));
          right.addEventListener("change", () => { option.correct = right.checked; });
          if (fixed) {
            const shown = renderMarkdown(option.text);
            shown.classList.add("qe-fixed-option");
            row.append(right, shown);
            list.append(row);
            return;
          }
          const text = richInput(option.text, value => { option.text = value; }, L(`Option ${i + 1}`, `Opción ${i + 1}`));
          const remove = btn("qe-icon", "×", L("Remove option", "Quitar opción"), true);
          remove.disabled = draft.options.length <= 2;
          remove.addEventListener("click", () => { draft.options.splice(i, 1); drawOptions(); });
          row.append(right, text, remove);
          list.append(row);
        });
      };
      drawOptions();
      const add = btn("qe-add", "＋ " + L("Add option", "Añadir opción"));
      add.hidden = !!fixed;
      add.addEventListener("click", () => { if (draft.options.length < 8) { draft.options.push({text: "", correct: false}); drawOptions(); list.lastChild.querySelector("input[type=text]").focus(); } });
      const mix = element("label", "qe-check");
      const box = element("input");
      box.type = "checkbox";
      box.checked = draft.shuffle !== false;
      box.addEventListener("change", () => { draft.shuffle = box.checked; });
      mix.append(box, element("span", "", L("Shuffle the options", "Barajar las opciones")));
      lockNode(box, "shuffle");
      const layout = choose(draft.layout || "list", [["list", L("In a list", "En lista")], ["grid", L("In a grid (two columns, good for pictures)", "En cuadrícula (dos columnas, útil para imágenes)")]],
                            value => { draft.layout = value; });
      specific.append(element("span", "qe-label", fixed ? L("Options (the format sets them): tick the correct one(s)", "Opciones (las fija el formato): marca la(s) correcta(s)")
                                                       : L("Options: tick the correct one(s)", "Opciones: marca la(s) correcta(s)")), list, add, mix,
                      field(L("Layout of the options", "Disposición de las opciones"), layout,
                            L("An option can be a picture or a sound too: 🔗 next to it.", "Una opción también puede ser una imagen o un sonido: 🔗 a su lado.")));
      lockNode(layout, "layout");
    } else if (type === "truefalse") {
      const row = element("div", "qe-tf");
      const draw = () => row.querySelectorAll("button").forEach(node => node.setAttribute("aria-pressed", String((node.dataset.value === "1") === draft.answer)));
      for (const [value, label] of [[true, L("True", "Verdadero")], [false, L("False", "Falso")]]) {
        const node = btn("qe-toggle", label);
        node.dataset.value = value ? "1" : "0";
        node.addEventListener("click", () => { draft.answer = value; draw(); });
        row.append(node);
      }
      draw();
      specific.append(element("span", "qe-label", L("The statement is…", "La afirmación es…")), row);
    } else if (type === "cloze") {
      const preview = element("p", "qe-preview");
      preview.lang = "ja";
      const drawPreview = () => {
        preview.replaceChildren();
        for (const part of parseCloze(draft.text)) {
          if (part.blank === undefined) preview.append(rubyText(part.text));
          else preview.append(element("span", "qe-blank", part.answers.join(" | ")));
        }
      };
      const text = area(draft.text, 3, "ja", value => { draft.text = value; drawPreview(); });
      const box = field(L("Text with blanks", "Texto con huecos"), text,
        L("Put what must be filled in between [brackets]; other valid answers with |, as in 雨が降った[とたん|途端]、…",
          "Pon entre [corchetes] lo que hay que completar; otras respuestas válidas con |, como en 雨が降った[とたん|途端]、…"));
      const forms = grammarForms();
      const tools = element("div", "qe-tools");
      if (forms.length) {
        const hide = btn("qe-add", "[ ] " + L("Blank out the grammar", "Ocultar la gramática"));
        hide.addEventListener("click", () => {
          const form_ = forms.find(f => draft.text.includes(f) && !draft.text.includes(`[${f}`));
          if (!form_) { toast(L("The grammar's spelling is not in the text: put the brackets by hand.", "La forma de la gramática no aparece en el texto: pon los corchetes a mano."), [], 4000); return; }
          draft.text = draft.text.replace(form_, `[${form_}]`);
          text.value = draft.text;
          drawPreview();
        });
        tools.append(hide);
      }
      const bankRow = element("label", "qe-check");
      const bank = element("input");
      bank.type = "checkbox";
      bank.checked = !!draft.bank;
      bankRow.append(bank, element("span", "", L("Show a word bank to choose from", "Mostrar un banco de palabras para elegir")));
      const distract = input(draft.distractors, value => { draft.distractors = value; }, L("Extra wrong words, separated by commas", "Palabras incorrectas extra, separadas por comas"));
      distract.lang = "ja";
      distract.hidden = !draft.bank;
      bank.addEventListener("change", () => { draft.bank = bank.checked; distract.hidden = !bank.checked; });
      specific.append(box, tools, element("span", "qe-label", L("Preview", "Vista previa")), preview, bankRow, distract, toleranceField());
      drawPreview();
    } else if (type === "short") {
      const answers = area((draft.answers || []).join("\n"), 3, "", value => { draft.answers = value.split("\n"); });
      specific.append(field(L("Accepted answers (one per line)", "Respuestas aceptadas (una por línea)"), answers,
        L("Any of them counts.", "Vale cualquiera.")), toleranceField());
    } else if (type === "order") {
      const preview = element("div", "qe-chips");
      preview.lang = "ja";
      const drawChips = () => { preview.replaceChildren(...draft.chunks.filter(c => c.trim()).map(c => element("span", "qv-chip", c.trim()))); };
      const text = area(draft.chunks.join(" / "), 2, "ja", value => { draft.chunks = value.split(/[/／]/); drawChips(); });
      const split = btn("qe-add", "✂ " + L("Split automatically", "Dividir automáticamente"), L("A first split, to check and fix by hand", "Una primera división, para revisar y corregir a mano"));
      split.addEventListener("click", () => {
        const forms = grammarForms();
        const sentence = draft.chunks.join("");
        draft.chunks = chunk(sentence, forms.find(f => sentence.includes(f)));
        text.value = draft.chunks.join(" / ");
        drawChips();
      });
      specific.append(field(L("Pieces in the right order, separated by /", "Fragmentos en el orden correcto, separados por /"), text,
        L("They are shuffled for the answer.", "Se barajan al responder.")), split, preview);
      drawChips();
    } else if (type === "star") {
      const before = input(draft.before, value => { draft.before = value; }, L("e.g. あそこで", "p. ej. あそこで"));
      before.lang = "ja";
      const pieces = area((draft.pieces || []).join(" / "), 2, "ja", value => { draft.pieces = value.split(/[/／]/); drawStar(); });
      const starAt = element("select", "qe-input qe-number");
      starAt.addEventListener("change", () => { draft.star = Number(starAt.value); drawStar(); });
      const after = input(draft.after, value => { draft.after = value; drawStar(); }, L("e.g. 田中さんです。", "p. ej. 田中さんです。"));
      after.lang = "ja";
      before.addEventListener("input", () => drawStar());
      const preview = element("p", "qv-star-sentence qe-star-preview");
      preview.lang = "ja";
      const drawStar = () => {
        const list = (draft.pieces || []).map(c => c.trim()).filter(Boolean);
        const at = Math.min(Number(draft.star) || 0, Math.max(0, list.length - 1));
        starAt.replaceChildren(...list.map((piece, i) => Object.assign(element("option", "", `${i + 1} · ${piece}`), {value: i})));
        starAt.value = String(at);
        preview.replaceChildren(L("Shown as: ", "Se verá así: "), [draft.before, list.map((_, i) => (i === at ? "＿★＿" : "＿＿")).join(" "), draft.after].filter(Boolean).join(" "));
      };
      specific.append(field(L("Before the blanks", "Antes de los huecos"), before),
        field(L("Pieces in the right order, separated by /", "Fragmentos en el orden correcto, separados por /"), pieces, L("The JLPT uses four. They are shuffled as the options.", "El JLPT usa cuatro. Se barajan como opciones.")),
        field(L("The piece that goes in ★", "El fragmento que va en ★"), starAt),
        field(L("After the blanks", "Después de los huecos"), after), preview);
      drawStar();
    } else if (type === "match") {
      const list = element("div", "qe-pairs");
      const drawPairs = () => {
        list.replaceChildren();
        draft.pairs.forEach((pair, i) => {
          const row = element("div", "qe-pair");
          const left = richInput(pair.left, value => { pair.left = value; }, L(`Item ${i + 1}`, `Elemento ${i + 1}`));
          const right = richInput(pair.right, value => { pair.right = value; }, L("Its partner", "Su pareja"));
          const remove = btn("qe-icon", "×", L("Remove pair", "Quitar pareja"), true);
          remove.disabled = draft.pairs.length <= 2;
          remove.addEventListener("click", () => { draft.pairs.splice(i, 1); drawPairs(); });
          row.append(left, element("span", "qv-arrow", "→"), right, remove);
          list.append(row);
        });
      };
      drawPairs();
      const add = btn("qe-add", "＋ " + L("Add pair", "Añadir pareja"));
      add.addEventListener("click", () => { if (draft.pairs.length < 10) { draft.pairs.push({left: "", right: ""}); drawPairs(); list.lastChild.querySelector("input[type=text]").focus(); } });
      specific.append(element("span", "qe-label", L("Pairs", "Parejas")), list, add);
    } else if (type === "card") {
      const back = area(draft.back, 4, "", value => { draft.back = value; }, true);
      specific.append(field(L("Back · Markdown", "Reverso · Markdown"), back));
    }
  }
  drawType();

  const build = () => {
    const q = cleanQuestion(draft);
    if (linked()) Formats.apply(q, linked()); else { delete q.format; delete q.instruction; }
    q.grammar = chosen ? chosen.key || "" : "";
    q.expression = chosen ? chosen.expression || "" : "";
    q.levels = chosen ? chosen.levels || [] : [];
    const source = q.source ? knownSources.find(s => s.name === q.source) : null;
    q.sourceLabel = q.source ? (source && source.label) || q.source : "";
    const entry = q.source && q.entry && source ? source.entries.find(e => e.id === q.entry) : null;
    if (entry) { q.entry = entry.id; q.entryLabel = entry.label; } else { delete q.entry; delete q.entryLabel; }
    if (!q.source) delete q.source;
    return q;
  };
  const store = keepGoing => {
    const q = build();
    const found = problems(q);
    errors.replaceChildren(...found.map(text => element("li", "", text)));
    if (found.length) return;
    if (question && question.id) { q.id = question.id; q.created = question.created; }
    Questions.put(q);
    Banks.set(q.id, [...inBanks]);
    const prefs = Store.get("bees-practice-prefs", {}) || {};
    prefs.lastType = q.type;
    Store.set("bees-practice-prefs", prefs, true);
    onDone(q, keepGoing);
  };
  form.addEventListener("submit", event => { event.preventDefault(); store(false); });
  again.addEventListener("click", () => store(true));
  cancel.addEventListener("click", () => { if (!isDirty() || confirm(L("Discard the changes?", "¿Descartar los cambios?"))) onDone(null, false); });
  tryIt.addEventListener("click", () => {
    const q = build();
    const found = problems(q);
    errors.replaceChildren(...found.map(text => element("li", "", text)));
    if (found.length) return;
    startRunner({title: L("Preview", "Vista previa"), questions: [{...q, id: "preview"}], kind: "preview"});
  });
  form.addEventListener("keydown", event => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); store(false); } });
  const isDirty = () => (replaced ? true : snapshot() !== initial);
  setTimeout(() => prompt.focus({preventScroll: true}), 0);
  return {isDirty: () => (replaced ? replaced.isDirty() || true : isDirty())};
}

// A small list of questions (the grammar page's panel).
// `bank`: shown inside that bank (its chip is left out; ↑↓ and "take out of the bank" appear).
// list: the questions shown with it, in order, for 👁 (look through them one by one).
function questionRow(q, {onEdit, onChanged, compact = false, bank = null, list = null}) {
  const row = element("div", "q-row");
  const type = TYPES[q.type] || {icon: "?", name: q.type};
  const icon = element("span", "q-type", type.icon);
  icon.title = type.name;
  const body = element("div", "q-main");
  const see = () => { const all = typeof list === "function" ? list() : list || [q]; browseQuestions(all, Math.max(0, all.findIndex(x => x.id === q.id)), {onEdit}); };
  const prompt = btn("q-prompt", promptText(q), L("See it with its answer (← → for the others)", "Verla con su respuesta (← → para las demás)"));
  prompt.addEventListener("click", see);
  body.append(prompt);
  const info = element("p", "q-info");
  if (!compact && q.expression) { const word = element("a", "q-grammar", q.expression); word.lang = "ja"; word.href = grammarUrl(q.grammar); info.append(word); }
  if (q.sourceLabel) info.append(whereNode(q));
  const format = Formats.get(q.format);
  if (format) { const chip = element("span", "q-format", "◇ " + format.name); chip.title = L("Linked to this format", "Vinculada a este formato"); info.append(chip); }
  if (Answers.state(q.id) === "missed") { const miss = element("span", "q-missed", "✗"); miss.title = L("You missed it last time", "La fallaste la última vez"); info.append(miss); }
  const rate = rateNode(q);
  if (rate) info.append(rate);
  // Two banks and two tags at most; the rest as "+N" (all of them in its tooltip).
  const others = Banks.of(q.id).filter(b => !bank || b.id !== bank.id);
  for (const b of others.slice(0, 2)) info.append(bankChip(b, "bank-chip small"));
  if (others.length > 2) { const more = element("span", "q-more", `+${others.length - 2}`); more.title = others.slice(2).map(b => b.name).join("\n"); info.append(more); }
  const tags = q.tags || [];
  for (const tag of tags.slice(0, 3)) info.append(element("span", "q-tag", "#" + tag));
  if (tags.length > 3) { const more = element("span", "q-more", `+${tags.length - 3} #`); more.title = tags.slice(3).map(tag => "#" + tag).join(" "); info.append(more); }
  body.append(info);
  const tools = element("div", "q-tools");
  const look = btn("q-tool", "👁", L("See it with its answer (← → for the others)", "Verla con su respuesta (← → para las demás)"), true);
  look.addEventListener("click", see);
  const play = btn("q-tool", "▶", L("Try it", "Probar"), true);
  play.addEventListener("click", () => startRunner({title: L("One question", "Una pregunta"), questions: [q], kind: "practice"}));
  const edit = btn("q-tool", "✎", L("Edit", "Editar"), true);
  edit.addEventListener("click", () => onEdit(q));
  const copy = btn("q-tool", "⧉", L("Duplicate", "Duplicar"), true);
  copy.addEventListener("click", () => {
    const twin = JSON.parse(JSON.stringify(q));
    delete twin.id; delete twin.created;
    Questions.put(twin);
    for (const b of Banks.of(q.id)) {
      // The copy goes right after the original in each of its banks.
      Banks.add(b.id, twin.id);
      const items = Banks.get(b.id).items;
      if (items.includes(q.id)) { items.splice(items.indexOf(twin.id), 1); items.splice(items.indexOf(q.id) + 1, 0, twin.id); }
    }
    Banks.save();
    onChanged();
  });
  const remove = btn("q-tool danger", "🗑", L("Delete", "Eliminar"), true);
  remove.addEventListener("click", () => deleteQuestions(q.id, onChanged));
  tools.append(look, play, edit, copy);
  if (bank && bank.items.includes(q.id)) {
    const at = bank.items.indexOf(q.id);
    const up = btn("q-tool", "↑", L("Move up", "Subir"), true);
    up.disabled = at <= 0;
    up.addEventListener("click", () => { Banks.move(bank.id, q.id, -1); onChanged(); });
    const down = btn("q-tool", "↓", L("Move down", "Bajar"), true);
    down.disabled = at >= bank.items.length - 1;
    down.addEventListener("click", () => { Banks.move(bank.id, q.id, 1); onChanged(); });
    tools.prepend(up, down);
  }
  if (bank) {
    const out = btn("q-tool", "⊖", L("Take out of this bank (the question is kept)", "Sacar de este banco (la pregunta se conserva)"), true);
    out.addEventListener("click", () => { Banks.take(bank.id, q.id); onChanged(); });
    tools.append(out);
  }
  tools.append(remove);
  row.append(icon, body, tools);
  return row;
}

// --- a grammar page: questions mode (Q) ---------------------------------------------------------
const quizPage = document.querySelector(".entry-wrap[data-study-key]");
if (quizPage) {
  const key = quizPage.dataset.studyKey;
  const expression = quizPage.dataset.studyExpression;
  const levels = [...document.querySelectorAll(".entry-meta .level")].map(node => node.textContent.trim());
  const grammar = {key, expression, levels};
  const sections = [...document.querySelectorAll(".source-section[data-source]")].map(section => ({
    section, name: section.dataset.source,
    label: (section.querySelector(".source-heading h2") || {}).textContent || section.dataset.source,
  }));
  const content = quizPage.querySelector(".entry-content") || document;
  // The page's sources and entries now (edit mode can add, take out or reorder entries).
  const pageSources = () => sourcesIn(content);
  const sourceOf = node => { const section = node.closest(".source-section[data-source]"); return section ? section.dataset.source : ""; };
  const entryOf = node => { const sense = node.closest(".sense[data-source-row]"); return sense ? sense.dataset.sourceRow : ""; };
  // The panel shows all questions, the general ones, one source's or one entry's ("entry:<id>").
  const inFilter = (q, value = filter) => !value || (value === "general" ? !q.source : value.startsWith("entry:") ? q.entry === value.slice(6) : q.source === value);
  // What a new question starts with, given the filter.
  const filterPrefill = () => {
    if (!filter || filter === "general") return null;
    if (!filter.startsWith("entry:")) return {source: filter};
    const id = filter.slice(6);
    const source = pageSources().find(s => s.entries.some(e => e.id === id));
    const known = Questions.of(key).find(q => q.entry === id);
    return {source: source ? source.name : known ? known.source : "", entry: id};
  };

  // The button beside "Study mode".
  const opener = btn("study-toggle quiz-toggle", "? " + L("Questions", "Preguntas"), L("Questions mode: create questions and practise this grammar — Shortcut: Q", "Modo preguntas: crea preguntas y practica esta gramática — Atajo: tecla Q"));
  const placeBar = () => { const bar = document.querySelector(".study-bar"); if (bar) bar.append(opener); else (document.querySelector(".entry-meta") || quizPage).after(opener); };
  placeBar();
  // The bar (Study mode, Questions, Edit) follows you down the page, with the grammar's name
  // (back to the top) and the previous and next grammar points.
  const studyBar = document.querySelector(".study-bar");
  if (studyBar && "IntersectionObserver" in window) {
    // The spot says when the bar goes off the screen; the room keeps its place while it floats. They are two
    // elements because the room must not move or resize what is measured: the bar would dock and undock forever.
    const spot = element("div", "study-bar-spot");
    const room = element("div", "study-bar-room");
    room.hidden = true;
    studyBar.before(spot, room);
    const extra = element("span", "study-bar-extra");
    const previous = btn("study-bar-step", "←", L("Previous grammar (Shift+K)", "Gramática anterior (Mayús+K)"), true);
    const next = btn("study-bar-step", "→", L("Next grammar (Shift+J)", "Gramática siguiente (Mayús+J)"), true);
    const top = btn("study-bar-name", expression, L("Back to the top", "Volver arriba"));
    top.lang = "ja";
    previous.addEventListener("click", () => goToGrammar(-1));
    next.addEventListener("click", () => goToGrammar(1));
    top.addEventListener("click", () => scrollTo({top: 0, behavior: "smooth"}));
    extra.append(previous, top, next);
    studyBar.prepend(extra);
    new IntersectionObserver(([entry]) => {
      const floating = !entry.isIntersecting && entry.boundingClientRect.top < 0;
      if (floating === studyBar.classList.contains("floating")) return;
      if (floating) {
        room.style.height = studyBar.offsetHeight + "px";
        room.style.marginTop = getComputedStyle(studyBar).marginTop;
      }
      room.hidden = !floating;
      studyBar.classList.toggle("floating", floating);
    }).observe(spot);
  }

  const panel = element("aside", "notes-panel quiz-panel");
  panel.hidden = true;
  panel.setAttribute("aria-label", L("Questions", "Preguntas"));
  const head = element("div", "notes-head");
  const title = element("div", "notes-title");
  const word = element("span", "", expression);
  word.lang = "ja";
  title.append(element("span", "notes-kicker", L("Questions mode", "Modo preguntas")), word);
  const tools = element("div", "notes-head-tools");
  const practiseIcon = btn("notes-icon", "▶", L("Practise this grammar", "Practicar esta gramática"), true);
  const close = btn("notes-close", "×", L("Close questions mode (Q)", "Cerrar el modo preguntas (Q)"), true);
  tools.append(practiseIcon, close);
  head.append(title, tools);
  const body = element("div", "quiz-body");
  panel.append(head, body);
  document.body.append(panel);
  let editor = null;
  let filter = "";
  try { filter = sessionStorage.getItem("bees-quiz-filter") || ""; } catch { /* ignore */ }
  // Choosing several questions at once (to put them in a bank, practise or delete them).
  let picking = false;
  const picked = new Set();
  // The last grammar point you opened, for "Continue where you left off" on the home page.
  Store.set("bees-last-visit", {key, expression, at: Date.now()}, true);

  const mine = () => Questions.of(key).filter(q => inFilter(q));
  const practise = () => practiseDialog(mine(), {title: L(`Practice · ${expression}`, `Práctica · ${expression}`)});
  practiseIcon.addEventListener("click", practise);

  function drawList() {
    editor = null;
    body.replaceChildren();
    const all = Questions.of(key);
    const stats = element("p", "quiz-stats");
    const inBanks = new Set(all.flatMap(q => Banks.of(q.id).map(b => b.id))).size;
    stats.textContent = all.length
      ? L(`${all.length} question${all.length === 1 ? "" : "s"}`, `${all.length} pregunta${all.length === 1 ? "" : "s"}`) +
        (inBanks ? " · " + L(`in ${inBanks} bank${inBanks === 1 ? "" : "s"}`, `en ${inBanks} banco${inBanks === 1 ? "" : "s"}`) : "")
      : L("No questions on this grammar yet.", "Aún no hay preguntas sobre esta gramática.");
    const actions = element("div", "quiz-actions");
    const create = btn("quiz-primary", "＋ " + L("New question", "Nueva pregunta"));
    create.addEventListener("click", () => openEditor(null, filterPrefill()));
    const go = btn("quiz-secondary", "▶ " + L("Practise", "Practicar") + (mine().length ? ` (${mine().length})` : ""));
    go.disabled = !mine().length;
    go.addEventListener("click", practise);
    actions.append(create, go);
    if (all.length) {
      const pick = btn("notes-link quiz-pick-toggle", picking ? L("Cancel", "Cancelar") : "☑ " + L("Select", "Seleccionar"),
                       L("Choose several questions: put them in a bank, practise or delete them", "Elegir varias preguntas: meterlas en un banco, practicarlas o eliminarlas"));
      pick.addEventListener("click", () => { picking = !picking; picked.clear(); drawList(); });
      actions.append(pick);
    }
    const filterRow = element("label", "quiz-filter");
    filterRow.append(element("span", "", L("Source", "Fuente")));
    const select = element("select");
    const add = (parent, value, label) => {
      const n = all.filter(q => inFilter(q, value)).length;
      if (value && !n && value !== filter) return;
      parent.append(Object.assign(element("option", "", `${label} (${n})`), {value}));
    };
    add(select, "", L("All", "Todas"));
    add(select, "general", L("General", "General"));
    // A source with questions on some of its entries opens into those entries.
    const wanted = filter.startsWith("entry:") ? filter.slice(6) : "";
    for (const s of pageSources()) {
      const ofSource = all.filter(q => q.source === s.name);
      const here = wanted && s.entries.some(e => e.id === wanted);
      if (!ofSource.length && !here && filter !== s.name) continue;
      const entries = [...new Set([...ofSource.map(q => q.entry).filter(Boolean), ...(here ? [wanted] : [])])];
      if (!entries.length) { add(select, s.name, s.label); continue; }
      const group = element("optgroup");
      group.label = s.label;
      add(group, s.name, L("The whole source", "Toda la fuente"));
      const order = id => { const at = s.entries.findIndex(e => e.id === id); return at < 0 ? 999 : at; };
      for (const id of entries.sort((a, b) => order(a) - order(b))) {
        const entry = s.entries.find(e => e.id === id);
        add(group, "entry:" + id, "◇ " + (entry ? entryName(s, entry) : (ofSource.find(q => q.entry === id) || {}).entryLabel || id));
      }
      select.append(group);
    }
    select.value = [...select.options].some(o => o.value === filter) ? filter : "";
    filter = select.value;
    select.addEventListener("change", () => { setFilter(select.value); drawList(); });
    filterRow.append(select);
    const list = element("div", "quiz-list");
    const shown = mine();
    for (const id of [...picked]) if (!shown.some(q => q.id === id)) picked.delete(id);
    for (const q of shown) {
      const row = questionRow(q, {compact: true, onEdit: q2 => openEditor(q2), onChanged: refresh, list: shown});
      if (picking) {
        const box = element("input", "q-pick");
        box.type = "checkbox";
        box.checked = picked.has(q.id);
        box.setAttribute("aria-label", L("Choose this question", "Elegir esta pregunta"));
        box.addEventListener("change", () => { box.checked ? picked.add(q.id) : picked.delete(q.id); drawList(); });
        row.prepend(box);
        row.classList.toggle("picked", box.checked);
      }
      list.append(row);
    }
    const bulk = element("div", "quiz-bulk");
    if (picking) {
      const every = btn("notes-link", picked.size === shown.length ? L("None", "Ninguna") : L("All", "Todas"));
      every.addEventListener("click", () => { if (picked.size === shown.length) picked.clear(); else for (const q of shown) picked.add(q.id); drawList(); });
      bulk.append(element("span", "quiz-bulk-count", L(`${picked.size} chosen`, `${picked.size} elegida${picked.size === 1 ? "" : "s"}`)), every);
      if (picked.size) {
        const chosen = () => shown.filter(q => picked.has(q.id));
        bulk.append(bankMenu(L("Add to bank…", "Añadir a banco…"), bank => {
          const n = picked.size;
          Banks.add(bank.id, [...picked]);
          toast("✓ " + L(`${n} added to “${bank.name}”.`, `${n} añadida${n === 1 ? "" : "s"} a «${bank.name}».`), [], 3000);
          picking = false; picked.clear(); drawList();
        }));
        const play = btn("quiz-secondary", "▶ " + L("Practise", "Practicar"));
        play.addEventListener("click", () => startRunner({title: L(`Practice · ${expression}`, `Práctica · ${expression}`), questions: chosen(), kind: "practice"}));
        const drop = btn("quiz-secondary danger", "🗑 " + L("Delete", "Eliminar"));
        drop.addEventListener("click", () => { const ids = [...picked]; picking = false; picked.clear(); deleteQuestions(ids, refresh); });
        bulk.append(play, drop);
      }
    }
    const tip = element("div", "quiz-tip");
    tip.append(element("strong", "", L("Tips", "Consejos")));
    const tipList = element("ul", "");
    for (const text of [
      L("Each example in the page now has a ＋? button: it makes a fill-in-the-blank, an ordering exercise or a flashcard from it.",
        "Cada ejemplo de la página tiene ahora un botón ＋?: crea con él un ejercicio de completar, de ordenar o una tarjeta."),
      L("Select any text of a source to make a question with it.", "Selecciona cualquier texto de una fuente para crear una pregunta con él."),
      L("Put questions into your own banks (in the editor); on the Practice page you organise them and build exams.", "Mete las preguntas en tus propios bancos (en el editor); en Práctica los organizas y preparas exámenes."),
    ]) tipList.append(element("li", "", text));
    tip.append(tipList);
    const more = element("a", "quiz-more", L("Open Practice →", "Ir a Práctica →"));
    more.href = `${root}${edition}practice/`;
    tip.append(more);
    body.append(stats, actions);
    if (all.length || filter) body.append(filterRow);
    if (filter.startsWith("entry:")) body.append(entryNote(filter.slice(6)));
    if (picking) body.append(bulk);
    body.append(list, tip);
    opener.classList.toggle("has-questions", all.length > 0);
    opener.textContent = "? " + L("Questions", "Preguntas") + (all.length ? ` (${all.length})` : "");
    badges();
  }
  function openEditor(question, prefill, banks = null) {
    if (panel.hidden) openPanel();
    body.replaceChildren();
    const top = element("div", "quiz-editor-head");
    const back = btn("notes-link", "← " + L("Questions", "Preguntas"));
    top.append(back, element("strong", "", question ? L("Edit question", "Editar pregunta") : L("New question", "Nueva pregunta")));
    const holder = element("div", "");
    body.append(top, holder);
    editor = questionEditor(holder, {question, grammar, sources: pageSources(), prefill, banks, onDone: (q, again) => {
      if (q) toast("✓ " + L("Question saved", "Pregunta guardada"), [], 2000);
      if (again) openEditor(null, {type: q.type, source: q.source || "", entry: q.entry || "", passage: q.passage || "", material: q.material || "", tags: q.tags || []}, Banks.of(q.id).map(b => b.id));
      else drawList();
    }});
    back.addEventListener("click", () => { if (!editor.isDirty() || confirm(L("Discard the changes?", "¿Descartar los cambios?"))) drawList(); });
    body.scrollTop = 0;
  }
  // The panel showing one entry's questions: which entry, a link to it and a way back.
  function entryNote(id) {
    const sense = content.querySelector(`.sense[data-source-row="${CSS.escape(id)}"]`);
    const source = pageSources().find(s => s.entries.some(e => e.id === id));
    const entry = source && source.entries.find(e => e.id === id);
    const note = element("div", "quiz-entry-note");
    note.append(element("span", "", "◇ " + (entry ? `${source.label} · ${entryName(source, entry)}` : (Questions.of(key).find(q => q.entry === id) || {}).entryLabel || id)));
    if (sense && !sense.hidden) {
      const show = btn("notes-link", L("Show it", "Verla"), L("Scroll to this entry", "Ir a esta entrada"));
      show.addEventListener("click", () => { sense.scrollIntoView({block: "start", behavior: "smooth"}); sense.classList.add("row-flash"); setTimeout(() => sense.classList.remove("row-flash"), 2600); });
      note.append(show);
    }
    const all = btn("notes-link", L("All questions", "Todas las preguntas"));
    all.addEventListener("click", () => { setFilter(""); drawList(); });
    note.append(all);
    return note;
  }
  const setFilter = value => { filter = value; try { sessionStorage.setItem("bees-quiz-filter", filter); } catch { /* ignore */ } };
  // A count of questions in every source heading and every entry, while the mode is open.
  function badges() {
    const all = Questions.of(key);
    for (const sense of content.querySelectorAll(".sense[data-source-row]")) {
      const id = sense.dataset.sourceRow;
      let badge = [...sense.children].find(node => node.classList.contains("sense-ask"));
      if (!badge) {
        badge = btn("quiz-badge sense-ask", "", L("This entry's questions", "Preguntas de esta entrada"));
        badge.addEventListener("click", () => { setFilter("entry:" + id); if (panel.hidden) openPanel(); else drawList(); });
        sense.prepend(badge);
      }
      const n = all.filter(q => q.entry === id).length;
      badge.textContent = `◇ ${n}`;
      badge.classList.toggle("empty", !n);
      badge.classList.toggle("on", filter === "entry:" + id && !panel.hidden);
    }
    for (const s of sections) {
      let badge = s.section.querySelector(".source-heading > .quiz-badge");
      if (!badge) {
        badge = btn("quiz-badge", "", L("This source's questions", "Preguntas de esta fuente"));
        badge.addEventListener("click", () => { setFilter(s.name); if (panel.hidden) openPanel(); else drawList(); });
        s.section.querySelector(".source-heading").append(badge);
      }
      const n = all.filter(q => q.source === s.name).length;
      badge.textContent = `? ${n}`;
      badge.classList.toggle("empty", !n);
    }
  }
  // Examples: ＋? makes a question from them.
  function exampleButtons() {
    for (const li of document.querySelectorAll(".entry-content .examples li, .entry-content .inline-examples li")) {
      if (li.querySelector(".example-ask")) continue;
      const ja = li.querySelector(".example-japanese");
      if (!ja) continue;
      const ask = btn("example-ask", "＋?", L("Make a question from this example", "Crear una pregunta con este ejemplo"));
      ask.addEventListener("click", event => { event.stopPropagation(); exampleMenu(ask, li); });
      li.append(ask);
    }
  }
  function exampleMenu(anchor, li) {
    document.querySelector(".ask-menu")?.remove();
    const sentence = japaneseText(li.querySelector(".example-japanese"));
    const english = li.querySelector(".example-english");
    const translation = english ? english.textContent.trim() : "";
    const source = sourceOf(li), entry = entryOf(li);
    const form = grammarForms().find(f => sentence.includes(f));
    const menu = element("div", "ask-menu");
    menu.setAttribute("role", "menu");
    const choices = [
      ["cloze", "▭ " + TYPES.cloze.name, () => ({type: "cloze", text: form ? sentence.replace(form, `[${form}]`) : sentence, prompt: translation, source, entry})],
      ["order", "⇅ " + TYPES.order.name, () => ({type: "order", chunks: chunk(sentence, form), prompt: translation, source, entry})],
      ["card", "▣ " + L("Flashcard (translate)", "Tarjeta (traducir)"), () => ({type: "card", prompt: sentence, back: translation || "", source, entry})],
    ];
    for (const [, label, make] of choices) {
      const item = btn("ask-item", label);
      item.setAttribute("role", "menuitem");
      item.addEventListener("click", () => {
        menu.remove();
        openEditor(null, make());
        if (!form) setTimeout(() => toast(L("The grammar's spelling was not found in this example: adjust the question by hand.", "No se encontró la forma de la gramática en este ejemplo: ajusta la pregunta a mano."), [], 5000), 300);
      });
      menu.append(item);
    }
    document.body.append(menu);
    const box = anchor.getBoundingClientRect();
    menu.style.top = `${scrollY + box.bottom + 4}px`;
    menu.style.left = `${Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, scrollX + box.right - menu.offsetWidth))}px`;
    menu.querySelector("button").focus();
    const away = event => { if (!menu.contains(event.target)) { menu.remove(); removeEventListener("mousedown", away, true); } };
    addEventListener("mousedown", away, true);
    menu.addEventListener("keydown", event => { if (event.key === "Escape") { event.stopPropagation(); menu.remove(); anchor.focus(); } });
  }
  // Select text in a source: a button makes a question with it.
  const selectionButton = btn("selection-ask", "＋? " + L("Question", "Pregunta"));
  selectionButton.hidden = true;
  document.body.append(selectionButton);
  let selectionText = "", selectionSource = "", selectionEntry = "";
  document.addEventListener("selectionchange", () => {
    if (panel.hidden || document.body.classList.contains("edit-mode")) { selectionButton.hidden = true; return; }
    const selection = getSelection();
    if (!selection.rangeCount || selection.isCollapsed) { selectionButton.hidden = true; return; }
    const range = selection.getRangeAt(0);
    const host = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
    if (!host || !host.closest(".entry-content")) { selectionButton.hidden = true; return; }
    const holder = element("div");
    holder.append(range.cloneContents());
    selectionText = japaneseText(holder).slice(0, 600);
    if (!selectionText) { selectionButton.hidden = true; return; }
    selectionSource = sourceOf(host);
    selectionEntry = entryOf(host);
    const box = range.getBoundingClientRect();
    selectionButton.hidden = false;
    selectionButton.style.top = `${scrollY + box.bottom + 6}px`;
    selectionButton.style.left = `${Math.max(8, scrollX + box.left)}px`;
  });
  selectionButton.addEventListener("mousedown", event => event.preventDefault());
  selectionButton.addEventListener("click", () => {
    selectionButton.hidden = true;
    openEditor(null, {type: "cloze", text: selectionText, source: selectionSource, entry: selectionEntry});
    toast(L("Put the part to hide between [brackets], or choose another type.", "Pon entre [corchetes] la parte que quieras ocultar, o elige otro tipo."), [], 5000);
  });

  function openPanel() {
    document.dispatchEvent(new CustomEvent("bees:panel", {detail: "quiz"}));
    panel.hidden = false;
    document.body.classList.add("quiz-open");
    opener.setAttribute("aria-pressed", "true");
    Store.set("bees-quiz-open", "1", true);
    exampleButtons();
    drawList();
  }
  function closePanel(force = false) {
    if (!force && editor && editor.isDirty() && !confirm(L("Discard the question you are writing?", "¿Descartar la pregunta que estás escribiendo?"))) return false;
    panel.hidden = true;
    editor = null;
    document.body.classList.remove("quiz-open");
    opener.setAttribute("aria-pressed", "false");
    selectionButton.hidden = true;
    Store.remove("bees-quiz-open");
    return true;
  }
  function refresh() { if (!panel.hidden && !editor) drawList(); else { badges(); } }
  opener.addEventListener("click", () => (panel.hidden ? openPanel() : closePanel()));
  close.addEventListener("click", () => closePanel());
  document.addEventListener("bees:panel", event => { if (event.detail !== "quiz" && !panel.hidden) closePanel(true); });
  document.addEventListener("bees:data-changed", refresh);
  // Edit mode rewrites explanations: their examples get their ＋? buttons again.
  document.addEventListener("bees:content-changed", () => { if (!panel.hidden) exampleButtons(); badges(); });
  document.addEventListener("keydown", event => {
    if (runnerOpen || document.querySelector(".modal-shade")) return;
    if (event.key === "Escape" && !panel.hidden && !document.querySelector(".ask-menu")) { closePanel(); return; }
    if (event.key.toLowerCase() !== "q" || event.ctrlKey || event.metaKey || event.altKey || event.repeat || typing()) return;
    event.preventDefault();
    panel.hidden ? openPanel() : closePanel();
  });
  opener.setAttribute("aria-pressed", "false");
  badges();
  if (Store.get("bees-quiz-open")) openPanel();
}

// --- the Practice page --------------------------------------------------------------------------
const EXAMS_KEY = "bees-exams";
// Exams once chose levels, types and tags of their own; those become one of "My filters" (the
// same one for the same choice), so an exam is banks, groups and filters only.
function examOldToFilter(config) {
  if (!config) return false;
  const rule = {};
  for (const field of ["levels", "types", "tags"]) { const list = (config[field] || []).filter(Boolean); if (list.length) rule[field] = list; }
  config.levels = []; config.types = []; config.tags = [];
  if (!Object.keys(rule).length) return false;
  const same = SavedFilters.all("questions").find(f => JSON.stringify(f.rule) === JSON.stringify(rule));
  const f = same || SavedFilters.put({kind: "questions", name: ruleText(rule), rule});
  config.saved = [...new Set([...filterIds(config.saved), f.id])];
  return true;
}
const Exams = {
  data: {v: 1, exams: {}},
  load() {
    const data = Store.get(EXAMS_KEY);
    this.data = data && data.exams ? data : {v: 1, exams: {}};
    if (Object.values(this.data.exams).map(exam => examOldToFilter(exam.config)).some(Boolean)) this.save();
  },
  save() { for (const exam of Object.values(this.data.exams)) examOldToFilter(exam.config); return Store.set(EXAMS_KEY, this.data); },
};
Exams.load();
// The exam history is gone. What it held that is still useful moves elsewhere, once: how you
// answered each question goes to Answers, each template's last score to its card. Also run on
// results that come in with an old copy.
function retireResults() {
  const sessions = (Results.data.sessions || []).filter(s => s && Array.isArray(s.items));
  if (!sessions.length && !Store.get(RESULTS_KEY)) return 0;
  let used = 0;
  sessions.sort((a, b) => (a.finished || 0) - (b.finished || 0));
  for (const session of sessions) {
    const at = session.finished || 0;
    let changed = false;
    for (const item of session.items) {
      if (!item.q || !Questions.get(item.q)) continue;
      const a = Answers.data.q[item.q];
      if (a && (a.last || 0) >= at) continue;  // already counted, or newer
      changed = true;
      const next = a || {n: 0, wrong: 0, last: 0, ok: true};
      next.n++;
      if (!item.correct) next.wrong++;
      next.last = at;
      next.ok = !!item.correct;
      Answers.data.q[item.q] = next;
    }
    // Oldest first, so each one counts once; one already counted is no newer than lastAt.
    const exam = session.template && Exams.data.exams[session.template];
    if (exam && (exam.lastAt || 0) < at) {
      Object.assign(exam, {lastScore: session.score, lastAt: at, taken: (exam.taken || 0) + 1,
                           lastPassed: session.passing ? session.score >= session.passing : null});
      changed = true;
    }
    if (changed) used++;
  }
  Answers.save();
  Exams.save();
  Results.data.sessions = [];
  Store.remove(RESULTS_KEY);
  return used;  // the sessions that added something
}
retireResults();

// --- import, export and delete, the same on every page -----------------------------------------
// Every export is a Shiori copy (the full copy's format, with only some of its parts), so any
// file can be imported on any page. Deleting asks nothing: the toast offers to undo it.
const Transfer = {
  KEYS: [STUDY_KEY, QUESTIONS_KEY, BANKS_KEY, RESULTS_KEY, EDITS_KEY, EXAMS_KEY, PREFS_KEY, HIDDEN_KEY, DROPPED_KEY, FORMATS_KEY, ANSWERS_KEY, MATERIALS_KEY, FILTERS_KEY_SAVED],
  // parts: {grammars (with the notes of their entries), entryNotes, questions, banks, pages, exams, mine, formats}: true for all, or a list of ids;
  // `edits` instead of `pages`: edits already cut down to what is exported.
  async pack(parts) {
    const pick = (all, ids) => ids === true ? {...all} : Object.fromEntries([...(ids || [])].filter(id => all[id]).map(id => [id, all[id]]));
    const data = {app: "shiori", v: 3, partial: true, exported: new Date().toISOString(),
      grammars: pick(Study.data.grammars, parts.grammars),
      entryNotes: pick(Study.data.entries, parts.entryNotes || (parts.grammars === true ? true : (parts.grammars || []).flatMap(key => Study.notesOn(key).map(([id]) => id)))),
      questions: pick(Questions.data.questions, parts.questions),
      banks: pick(Banks.data.banks, parts.banks === true ? true : Banks.closure(parts.banks || [])), edits: parts.edits || pick(Edits.data.pages, parts.pages), exams: pick(Exams.data.exams, parts.exams),
      mine: pick(Edits.mine(), parts.mine),
      results: []};
    if (parts.settings) data.settings = {prefs: Prefs.all(), hiddenSources: [...HiddenSources.all()], droppedSources: [...Dropped.all()]};
    // The formats of the questions going out (ready-made ones only if you changed them), or all yours.
    const usedFormats = new Set(Object.values(data.questions).map(q => q.format).filter(Boolean));
    data.formats = pick(Formats.data.formats, parts.formats === true ? true : [...usedFormats]);
    // The shared materials of those questions (or all of them).
    data.materials = pick(Materials.data.materials, parts.materials === true ? true : [...new Set(Object.values(data.questions).map(q => q.material).filter(Boolean))]);
    // "My filters" the banks going out use (or all of them).
    data.filters = pick(SavedFilters.map(), parts.filters === true ? true : [...new Set(Object.values(data.banks).flatMap(b => (b.include || []).map(ref => ref.saved)).filter(Boolean))]);
    const images = {};
    for (const {ref} of Images.refs(JSON.stringify(data).replace(/\\"/g, '"'))) {
      const id = ref.startsWith("img:") ? ref.slice(4) : "";
      if (!id || images[id]) continue;
      try { const url = await Images.dataUrl(ref); if (url) images[id] = url; } catch { /* ignore */ }
    }
    data.images = images;
    return data;
  },
  size(data) {
    return Object.keys(data.grammars).length + Object.keys(data.entryNotes || {}).length + Object.keys(data.questions).length + Object.keys(data.banks).length + Object.keys(data.edits).length +
           Object.keys(data.exams).length + Object.keys(data.mine).length + data.results.length + (data.settings ? 1 : 0) + Object.keys(data.formats || {}).length +
           Object.keys(data.materials || {}).length + Object.keys(data.filters || {}).length;
  },
  async download(name, parts) {
    const data = await this.pack(typeof parts === "function" ? parts() : parts);
    if (!this.size(data)) return toast(L("Nothing to export.", "No hay nada que exportar."), [], 2500);
    const file = String(name).normalize("NFC").replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "copia";
    saveFile(`shiori-${file}-${today()}.json`, "application/json", JSON.stringify(data, null, 1));
    toast("✓ " + L("Exported. Import the file on any page of Shiori, in any browser.", "Exportado. El archivo se importa en cualquier página de Shiori, en cualquier navegador."), [], 3500);
  },
  // A file from any export: a copy (full or partial), questions or a bank from Practice.
  async importData(data) {
    if (data && data.app === "shiori-questions") {
      const list = Array.isArray(data.questions) ? data.questions : Object.values(data.questions || {});
      const copy = {app: "shiori", v: 3, questions: Object.fromEntries(list.filter(q => q && q.id).map(q => [q.id, q])), images: data.images || {},
                    materials: data.materials && typeof data.materials === "object" ? data.materials : {}};
      if (data.bank) {
        const id = newId();
        copy.banks = {[id]: {id, name: String(data.bank.name || L("Imported bank", "Banco importado")), description: String(data.bank.description || ""), color: data.bank.color || "",
                             items: (data.bank.items || list.map(q => q.id)).filter(item => copy.questions[item]), created: Date.now(), updated: Date.now(), pos: Banks.all().length}};
      }
      data = copy;
    }
    if (!data || data.app !== "shiori") throw new Error("format");
    // Own sources and exam templates: only those new or changed count in the message.
    const snapshot = () => [Edits.mine(), (Store.get(EXAMS_KEY) || {exams: {}}).exams || {}].map(all => Object.fromEntries(Object.entries(all).map(([id, x]) => [id, JSON.stringify(x)])));
    const [mineBefore, examsBefore] = snapshot();
    const counts = await Backup.restore(data);
    Exams.load();
    const [mineAfter, examsAfter] = snapshot();
    const changed = (before, after, ids) => ids.filter(id => after[id] !== undefined && after[id] !== before[id]).length;
    const parts = [];
    // [singular, plural] in each language
    const add = (n, en, es) => { if (n) parts.push(`${n} ${L(en[n === 1 ? 0 : 1], es[n === 1 ? 0 : 1])}`); };
    add(counts.grammars[0] + counts.grammars[1], ["grammar point with notes or marks", "grammar points with notes or marks"], ["gramática con notas o marcas", "gramáticas con notas o marcas"]);
    add([].concat(counts.notes || 0).reduce((a, b) => a + b, 0), ["note on an entry", "notes on entries"], ["nota de una entrada", "notas de entradas"]);
    add(counts.questions[0] + counts.questions[1], ["question", "questions"], ["pregunta", "preguntas"]);
    add(counts.banks[0] + counts.banks[1], ["bank", "banks"], ["banco", "bancos"]);
    add(counts.results, ["old exam result (now in its questions)", "old exam results (now in their questions)"], ["resultado de examen antiguo (pasado a sus preguntas)", "resultados de examen antiguos (pasados a sus preguntas)"]);
    add(counts.edits, ["edit", "edits"], ["edición", "ediciones"]);
    add(changed(mineBefore, mineAfter, Object.keys(data.mine || {})), ["source of yours", "sources of yours"], ["fuente propia", "fuentes propias"]);
    add(changed(examsBefore, examsAfter, Object.keys(data.exams || {})), ["exam template", "exam templates"], ["plantilla de examen", "plantillas de examen"]);
    add(counts.formats || 0, ["format", "formats"], ["formato", "formatos"]);
    add([].concat(counts.materials || 0).reduce((a, b) => a + b, 0), ["shared material", "shared materials"], ["material compartido", "materiales compartidos"]);
    add([].concat(counts.filters || 0).reduce((a, b) => a + b, 0), ["saved filter", "saved filters"], ["filtro guardado", "filtros guardados"]);
    toast("✓ " + (parts.length ? L("Imported: ", "Importado: ") + parts.join(" · ") : L("Imported: nothing new.", "Importado: nada nuevo.")), [], 5000);
    document.dispatchEvent(new Event("bees:data-changed"));
    return counts;
  },
  // Runs `change` (which deletes and saves) and offers to undo it. With done === "reload" the
  // page is drawn again from scratch and the offer to undo waits for it.
  remove(message, change, done = () => {}) {
    const before = Object.fromEntries(this.KEYS.map(key => [key, localStorage.getItem(key)]));
    change();
    if (done === "reload") {
      try { sessionStorage.setItem("bees-undo", JSON.stringify({message, before})); } catch { /* too big: no undo */ }
      location.reload();
      return;
    }
    const reload = () => { Study.load(); Questions.load(); Banks.load(); Results.load(); Edits.load(); Exams.load(); Formats.load(); Answers.load(); Materials.load(); SavedFilters.load(); document.dispatchEvent(new Event("bees:data-changed")); done(); };
    reload();
    toast(message, [[L("Undo", "Deshacer"), () => {
      for (const [key, value] of Object.entries(before)) { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* ignore */ } }
      reload();
    }]], 10000);
  },
  // A menu (a <details>) whose items are worked out when it opens: [[text, run, {danger, disabled, title, help}]];
  // a string among them is a heading, null a separator. A leading symbol ("🗑 Delete") goes in its own column.
  menu(label, items, className = "") {
    const menu = element("details", "bank-export data-menu " + className);
    menu.append(element("summary", "quiz-secondary", label + " ▾"));
    const box = element("div", "bank-export-menu");
    box.setAttribute("role", "menu");
    menu.append(box);
    const fill = () => {
      box.replaceChildren();
      for (const entry of items()) {
        if (entry === null) { box.append(element("div", "ask-menu-sep")); continue; }
        if (typeof entry === "string") { box.append(element("div", "ask-menu-head", entry)); continue; }
        const [text, run, options = {}] = entry;
        const node = btn("ask-item" + (options.danger ? " danger" : ""), "");
        node.setAttribute("role", "menuitem");
        const parts = /^(\S{1,3})\s+(.+)$/su.exec(text);
        const icon = parts && !/[\p{L}\p{N}]/u.test(parts[1]) ? parts[1] : "";
        const words = element("span", "ai-text");
        words.append(element("span", "ai-label", icon ? parts[2] : text));
        if (options.help) words.append(element("span", "ai-help", options.help));
        node.append(element("span", "ai-icon", icon), words);
        if (options.title) node.title = options.title;
        node.disabled = !!options.disabled;
        // `keep`: a choice among several (ticked or not), the menu stays open.
        node.addEventListener("click", () => { if (options.keep) { run(); fill(); return; } menu.open = false; run(); });
        box.append(node);
      }
    };
    menu.addEventListener("toggle", () => { if (menu.open) fill(); });
    // composedPath: an item redrawn by its own click (`keep`) is no longer inside, but was.
    document.addEventListener("click", event => { if (menu.open && !event.composedPath().includes(menu)) menu.open = false; });
    return menu;
  },
  // Import · Export ▾ · Delete ▾, for one part of the site.
  // exports(): [[text, parts|() => parts, file name, {run: true} when `parts` is the export itself]];
  // deletes(): [[text, count (null: none shown), change, message]].
  bar({exports = () => [], deletes = () => [], importer = null, done = () => {}, className = ""} = {}) {
    const box = element("div", "data-bar " + className);
    const label = element("label", "data-import", "⤒ " + L("Import", "Importar"));
    label.hidden = true;
    label.title = L("Any file exported from Shiori (from any page), or a full copy", "Cualquier archivo exportado desde Shiori (desde cualquier página) o una copia completa");
    const input = element("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.hidden = true;
    label.append(input);
    input.addEventListener("change", async () => {
      const file = input.files[0];
      input.value = "";
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (importer) await importer(data); else await this.importData(data);
        done();
      } catch { toast(L("This file is not something exported from Shiori.", "Este archivo no es algo exportado desde Shiori."), [], 5000); }
    });
    box.append(label);
    // One menu: import, export and delete, each under its heading.
    const menu = this.menu("⇅ " + L("Data", "Datos"), () => {
      const items = [L("Import", "Importar"), ["⤒ " + L("Import a file…", "Importar un archivo…"), () => input.click(), {help: L("Anything exported from Shiori, from any page, or a full copy", "Cualquier cosa exportada desde Shiori, desde cualquier página, o una copia completa")}]];
      const out = exports();
      if (out.length) items.push(null, L("Export", "Exportar"), ...out.map(([text, parts, name, options]) =>
        ["⤓ " + text, options && options.run ? parts : () => this.download(name, parts), options || {}]));
      const drop = deletes();
      if (drop.length) items.push(null, L("Delete", "Eliminar"), ...drop.map(([text, n, change, message]) =>
        ["🗑 " + `${text}${n === null ? "" : ` (${n})`}`, () => this.remove(message || L("Deleted.", "Eliminado."), change, done), {danger: true, disabled: n === 0}]));
      return items;
    }, "data-all");
    menu.querySelector("summary").title = L("Import, export or delete", "Importar, exportar o eliminar");
    box.append(menu);
    return box;
  },
};
// The offer to undo a deletion that reloaded the page.
(function pendingUndo() {
  let pending = null;
  try { pending = JSON.parse(sessionStorage.getItem("bees-undo") || "null"); sessionStorage.removeItem("bees-undo"); } catch { return; }
  if (!pending) return;
  toast(pending.message, [[L("Undo", "Deshacer"), () => {
    for (const [key, value] of Object.entries(pending.before)) { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* ignore */ } }
    location.reload();
  }]], 10000);
})();
const defaultExam = () => ({name: "", banks: [], groups: [], levels: [], types: [], tags: [], count: 20, minutes: 15, mode: "exam", shuffle: true, passing: 70});
// The questions an exam draws from: those of the chosen banks (all of them when none is chosen).
function examPool(config) {
  const banks = [...new Set([...(config.banks || []).map(id => Banks.get(id)), ...(config.groups || []).flatMap(id => Banks.groupBanks(Banks.group(id)))])].filter(Boolean);
  const seen = new Set();
  const base = banks.length ? banks.flatMap(bank => Banks.questions(bank)).filter(q => !seen.has(q.id) && seen.add(q.id)) : Questions.all();
  const saved = filterIds(config.saved).map(id => SavedFilters.get(id));
  return base.filter(q => {
    if (saved.length && !passesFilters(saved, rule => ruleMatches(q, rule))) return false;
    if ((config.levels || []).length && !(q.levels || []).some(level => config.levels.includes(level))) return false;
    if ((config.types || []).length && !config.types.includes(q.type)) return false;
    if ((config.tags || []).length && !(q.tags || []).some(tag => config.tags.includes(tag))) return false;
    return true;
  });
}
function startExam(config, template = null) {
  const pool = examPool(config);
  const chosen = takeKeepingTexts(config.shuffle ? shuffleKeepingTexts(pool) : groupTexts(pool), Math.max(1, config.count));
  const banks = (config.banks || []).map(id => Banks.get(id)).filter(Boolean).map(b => b.name);
  startRunner({title: config.name || L("Exam", "Examen"), questions: chosen, mode: config.mode, limit: config.mode === "exam" ? config.minutes * 60 : 0,
               kind: config.mode === "exam" ? "exam" : "practice", passing: config.mode === "exam" ? config.passing : 0, template, banks});
  if (template && Exams.data.exams[template]) { Exams.data.exams[template].last = Date.now(); Exams.save(); }
}
const plural = (n, en, es) => L(`${n} ${en}${n === 1 ? "" : "s"}`, `${n} ${es}${n === 1 ? "" : "s"}`);
const questionCount = n => plural(n, "question", "pregunta");
const searchText = q => fold(JSON.stringify([q.prompt, q.text, q.options, q.answers, q.chunks, q.pairs, q.back, q.explanation, q.hint, q.tags, q.expression, q.sourceLabel, q.entryLabel]));

// A bank's name, description and colour.
function bankForm(bank, onSave) {
  const box = element("form", "bank-form");
  box.noValidate = true;
  const name = element("input", "qe-input");
  name.value = bank ? bank.name : "";
  name.placeholder = L("e.g. Particles, N3 conditionals, mistakes to fix…", "p. ej. Partículas, Condicionales N3, Errores que corregir…");
  name.maxLength = 80;
  const description = element("textarea", "qe-text");
  description.rows = 2;
  description.value = bank ? bank.description || "" : "";
  description.placeholder = L("What is in it, what it is for (optional)", "Qué contiene, para qué es (opcional)");
  let color = bank ? bank.color : BANK_COLORS[Banks.all().length % BANK_COLORS.length];
  const colors = element("div", "bank-colors");
  colors.setAttribute("role", "radiogroup");
  colors.setAttribute("aria-label", L("Colour", "Color"));
  for (const value of BANK_COLORS) {
    const swatch = btn("bank-swatch", "", value, true);
    swatch.style.setProperty("--bank", value);
    swatch.setAttribute("role", "radio");
    swatch.setAttribute("aria-checked", String(value === color));
    swatch.addEventListener("click", () => { color = value; colors.querySelectorAll("button").forEach(node => node.setAttribute("aria-checked", String(node === swatch))); });
    colors.append(swatch);
  }
  const label = (text, control) => { const row = element("label", "qe-field"); row.append(element("span", "qe-label", text), control); return row; };
  const colorRow = element("div", "qe-field");
  colorRow.append(element("span", "qe-label", L("Colour", "Color")), colors);
  const error = element("p", "qe-errors");
  const foot = element("div", "qe-foot");
  const save = element("button", "qe-primary", bank ? L("Save", "Guardar") : L("Create bank", "Crear banco"));
  save.type = "submit";
  foot.append(element("span", "qe-spacer"), save);
  box.append(label(L("Name", "Nombre"), name), label(L("Description", "Descripción"), description), colorRow, error, foot);
  box.addEventListener("submit", event => {
    event.preventDefault();
    if (!name.value.trim()) { error.textContent = L("Give the bank a name.", "Ponle un nombre al banco."); name.focus(); return; }
    onSave({name: name.value.trim(), description: description.value.trim(), color});
  });
  return box;
}

// The Filters page: the three kinds, one under the other (#questions, #grammars, #sources).
const filtersPage = document.querySelector("#filters-page");
if (filtersPage) {
  const holder = element("div", "fm fm-page");
  filtersPage.append(holder);
  const jump = element("nav", "fm-jump");
  jump.setAttribute("aria-label", L("Kinds of filter", "Clases de filtro"));
  const draw = () => {
    holder.replaceChildren();
    jump.replaceChildren();
    for (const kind of FILTER_KINDS) {
      const link = element("a", "pd-pill", `${FILTER_HEADS()[kind]} (${SavedFilters.all(kind).length})`);
      link.href = "#" + kind;
      jump.append(link);
    }
    holder.append(jump);
    for (const kind of FILTER_KINDS) {
      const part = element("section", "p-section fm-section");
      part.id = kind;
      part.append(element("h2", "", FILTER_HEADS()[kind]), element("p", "qe-help fm-where", FILTER_WHERE()[kind]));
      const rows = element("div", "fm-body");
      filterRows(kind, rows, changed, true);
      part.append(rows);
      holder.append(part);
    }
  };
  const changed = () => { const at = scrollY; draw(); scrollTo(0, at); document.dispatchEvent(new Event("bees:data-changed")); };
  draw();
  addEventListener("storage", event => { if (event.key === FILTERS_KEY_SAVED) { SavedFilters.load(); draw(); } });
  if (location.hash) requestAnimationFrame(() => { const part = document.getElementById(location.hash.slice(1)); if (part) part.scrollIntoView(); });
}

const practicePage = document.querySelector("#practice");
if (practicePage) {
  // What you come for first (banks, questions, exams); materials and formats are tools, to the right.
  const TABS = [["banks", L("Banks", "Bancos")], ["questions", L("All questions", "Todas las preguntas")], ["exams", L("Exams", "Exámenes")],
                ["materials", "📄 " + L("Materials", "Materiales")], ["formats", "◇ " + L("Formats", "Formatos")]];
  const TOOL_TABS = ["materials", "formats"];
  const banner = element("div", "p-banner-holder");
  const quick = element("div", "p-quick");
  const nav = element("div", "practice-tabs");
  nav.setAttribute("role", "tablist");
  const view = element("div", "practice-view");
  practicePage.append(banner, quick, nav, view);
  const tabButtons = TABS.map(([id, label]) => {
    if (id === TOOL_TABS[0]) nav.append(element("span", "practice-tabs-gap"));
    const node = btn("practice-tab" + (TOOL_TABS.includes(id) ? " is-tool" : ""), label);
    node.setAttribute("role", "tab");
    node.dataset.tab = id;
    node.addEventListener("click", () => { location.hash = id; });
    nav.append(node);
    return node;
  });
  nav.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    const at = tabButtons.indexOf(document.activeElement);
    if (at < 0) return;
    const next = tabButtons[(at + (event.key === "ArrowRight" ? 1 : -1) + tabButtons.length) % tabButtons.length];
    next.focus();
    next.click();
  });
  // #banks, #bank/<id>, #questions, #formats, #exams (an old #history link lands on #exams)
  const route = () => {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (hash.startsWith("bank/")) return Banks.get(hash.slice(5)) ? {tab: "banks", bank: hash.slice(5)} : {tab: "banks"};
    if (hash === "history") return {tab: "exams"};
    return {tab: TABS.some(([id]) => id === hash) ? hash : "banks"};
  };
  const section = (title, ...children) => { const box = element("section", "p-section"); if (title) box.append(element("h2", "", title)); box.append(...children); return box; };

  function render() {
    const {tab, bank} = route();
    for (const node of tabButtons) {
      node.setAttribute("aria-selected", String(node.dataset.tab === tab));
      node.tabIndex = node.dataset.tab === tab ? 0 : -1;
    }
    const key = location.hash;
    const scroll = scrollY;
    drawBanner();
    drawQuick();
    view.replaceChildren();
    if (bank) drawBank(Banks.get(bank));
    else ({banks: drawBanks, questions: drawQuestions, materials: drawMaterials, formats: drawFormats, exams: drawExams})[tab]();
    if (render.same === key) scrollTo(0, scroll);
    render.same = key;
  }
  addEventListener("hashchange", () => { if (location.hash.startsWith("#exam=")) { openSharedLink(); return; } render.same = null; render(); scrollTo(0, 0); });
  document.addEventListener("bees:data-changed", () => { if (!runnerOpen && !document.querySelector(".modal-shade")) render(); });

  // Straight to it: practise everything (narrowed with ★ in the dialog) or take a recent exam.
  function drawQuick() {
    quick.replaceChildren();
    const all = Questions.all();
    if (!all.length) return;
    const play = btn("quiz-primary p-quick-play", "▶ " + L(`Practise · ${questionCount(all.length)}`, `Practicar · ${questionCount(all.length)}`), L("Choose how many and which (★ My filters)", "Elige cuántas y cuáles (★ Mis filtros)"));
    play.addEventListener("click", () => practiseDialog(all, {title: L("All questions", "Todas las preguntas")}));
    quick.append(play);
    const recent = Object.values(Exams.data.exams).sort((a, b) => (b.last || b.created || 0) - (a.last || a.created || 0)).slice(0, 3);
    if (recent.length) quick.append(element("span", "qe-help p-quick-label", L("Your exams:", "Tus exámenes:")));
    for (const exam of recent) {
      const c = Object.assign(defaultExam(), exam.config);
      const go = btn("quiz-secondary p-quick-exam", "⏱ " + exam.name, L("Start this exam", "Empezar este examen") + (exam.lastAt ? ` · ${L("last", "último")}: ${exam.lastScore} %` : ""));
      go.disabled = !examPool(c).length;
      go.addEventListener("click", () => startExam(c, exam.id));
      quick.append(go);
    }
  }
  // An exam left half-way, on every tab.
  function drawBanner() {
    banner.replaceChildren();
    const progress = Store.get(PROGRESS_KEY);
    if (!progress || !progress.items) return;
    const box = element("div", "p-banner");
    const left = progress.deadline ? progress.deadline - Date.now() : 0;
    box.append(element("span", "", `⏱ ${L("Exam in progress", "Examen en curso")}: ${progress.title}` +
      (progress.deadline ? ` · ${left > 0 ? duration(left) + " " + L("left", "restantes") : L("time is up", "sin tiempo")}` : "")));
    const resume = btn("quiz-primary", L("Continue", "Continuar"));
    resume.addEventListener("click", () => startRunner({title: progress.title, mode: "exam", resume: progress, limit: progress.limit, passing: progress.passing,
                                                        template: progress.template, banks: progress.banks || [], kind: "exam"}));
    const drop = btn("quiz-secondary", L("Discard", "Descartar"));
    drop.addEventListener("click", () => { if (confirm(L("Discard the exam in progress?", "¿Descartar el examen en curso?"))) { Store.remove(PROGRESS_KEY); render(); } });
    box.append(resume, drop);
    banner.append(box);
  }

  function editBank(bank) {
    let closeModal = null;
    const form = bankForm(bank, values => {
      if (bank) { Object.assign(bank, values); Banks.touch(bank); Banks.save(); closeModal(); render(); return; }
      const made = Banks.create(values.name, values.description, values.color);
      closeModal();
      location.hash = "bank/" + made.id;
    });
    closeModal = modal(bank ? L("Edit bank", "Editar banco") : L("New bank", "Nuevo banco"), form);
  }

  // Banks: your own collections of questions, in your order.
  // The Import · Export · Delete bar of each tab; imports here also take exams shared with you.
  const dataBar = options => Transfer.bar({importer: data => importQuestions(data), done: () => render(), ...options});

  // Materials: a text, picture, audio or video several questions depend on, with its own rules.
  const materialState = {q: ""};
  const MEDIA_LINK = /\.(mp3|m4a|wav|ogg|oga|opus|aac|flac|mp4|webm|mov)(\?|#|\)|$)|youtube\.com|youtu\.be|vimeo\.com/i;
  function drawMaterials() {
    const all = Materials.all();
    const bar = element("div", "p-toolbar");
    const create = btn("quiz-primary", "＋ " + L("New material", "Nuevo material"));
    create.addEventListener("click", () => materialEditor({onSave: () => render()}));
    bar.append(create, searchBox(materialState, L("Search materials…", "Buscar materiales…")));
    view.append(bar);
    const intro = element("div", "p-formats-intro");
    intro.append(element("p", "", L("A material is a text, picture, audio or video that several questions depend on, as in JLPT reading and listening. Its questions always go together, and you choose whether it shows with each question or only before them (with or without going back), and how many times it can play in the whole set.",
                                    "Un material es un texto, una imagen, un audio o un vídeo del que dependen varias preguntas, como en la comprensión lectora y auditiva del JLPT. Sus preguntas van siempre juntas, y tú eliges si se ve con cada pregunta o solo antes de ellas (pudiendo volver o no) y cuántas veces se puede reproducir en todo el conjunto.")));
    view.append(intro);
    const words = fold(materialState.q).split(" ").filter(Boolean);
    const shown = all.filter(m => words.every(w => fold(`${m.title} ${plain(m.body)}`).includes(w)));
    if (!all.length) { view.append(element("p", "p-empty", L("No materials yet. Make one here, or from a question (📄 Shared material).", "Aún no hay materiales. Crea uno aquí o desde una pregunta (📄 Material compartido)."))); return; }
    if (!shown.length) { view.append(element("p", "p-empty", L("No material matches.", "Ningún material coincide."))); return; }
    const grid = element("div", "format-grid");
    for (const m of shown) grid.append(materialCard(m));
    view.append(grid);
  }
  function materialCard(m) {
    const list = Materials.questions(m.id);
    const card = element("article", "format-card material-card");
    const head = element("div", "format-head");
    head.append(element("span", "q-type", MEDIA_LINK.test(m.body || "") ? "🎧" : "📄"), element("h3", "", Materials.name(m)));
    card.append(head);
    if ((m.title || "").trim() && plain(m.body).trim()) {
      const excerpt = element("p", "format-instruction", plain(m.body));
      excerpt.lang = "ja";
      card.append(excerpt);
    }
    card.append(element("p", "bank-card-meta", materialRules(m) + ` · ${questionCount(list.length)}`));
    if (list.length) {
      const fold_ = element("details", "material-questions");
      fold_.append(element("summary", "", L(`Its questions (${list.length})`, `Sus preguntas (${list.length})`)));
      const ol = element("ol", "");
      for (const q of list) {
        const li = element("li", "");
        const open = btn("quiz-link", promptText(q).slice(0, 80), L("Edit this question", "Editar esta pregunta"));
        open.addEventListener("click", () => editInModal(q));
        li.append(open);
        ol.append(li);
      }
      fold_.append(ol);
      card.append(fold_);
    }
    const tools = element("div", "bank-card-tools");
    const make = btn("quiz-primary", "＋ " + L("Question", "Pregunta"), L("A new question on this material", "Una pregunta nueva sobre este material"));
    make.addEventListener("click", () => editInModal(null, null, {...blankQuestion(), material: m.id}));
    const play = btn("quiz-secondary", "▶ " + L("Practise", "Practicar"));
    play.disabled = !list.length;
    play.addEventListener("click", () => startRunner({title: Materials.name(m), questions: list, kind: "practice"}));
    const edit = btn("quiz-secondary", "✎ " + L("Edit", "Editar"));
    edit.addEventListener("click", () => materialEditor({material: m, onSave: () => render()}));
    const drop = btn("quiz-secondary bank-delete", "🗑", L("Delete the material (its questions keep the text, written in each one)", "Eliminar el material (sus preguntas conservan el texto, escrito en cada una)"), true);
    drop.addEventListener("click", () => Transfer.remove(
      list.length ? L(`Material deleted; its ${list.length} questions keep the text.`, `Material eliminado; sus ${list.length} preguntas conservan el texto.`) : L("Material deleted.", "Material eliminado."),
      () => {
        // Banks that included it keep its questions, chosen one by one.
        for (const bank of Banks.all()) {
          if (!(bank.include || []).some(ref => ref.kind === "material" && ref.id === m.id)) continue;
          bank.include = bank.include.filter(ref => !(ref.kind === "material" && ref.id === m.id));
          bank.items = [...new Set([...(bank.items || []), ...list.map(q => q.id)])];
          Banks.touch(bank);
        }
        Banks.save();
        for (const q of list) { q.passage = m.body; delete q.material; q.updated = Date.now(); } if (list.length) Questions.save(); Materials.remove(m.id);
      }, () => render()));
    tools.append(make, play, edit, drop);
    card.append(tools);
    return card;
  }

  // Formats: ready-made ones (JLPT and more) and yours; each can be edited, copied or deleted.
  // A question made with one stays linked to it and changes with it.
  const formatState = {q: "", used: false};
  function drawFormats() {
    const all = Formats.all();
    const questions = Questions.all();
    const usedBy = new Map();
    for (const q of questions) if (q.format) usedBy.set(q.format, (usedBy.get(q.format) || 0) + 1);
    const bar = element("div", "p-toolbar");
    const create = btn("quiz-primary", "＋ " + L("New format", "Nuevo formato"));
    create.addEventListener("click", () => formatEditor(null, {onSave: () => render()}));
    const used = element("select", "bank-select");
    used.setAttribute("aria-label", L("Show", "Mostrar"));
    used.append(Object.assign(element("option", "", L(`All formats (${all.length})`, `Todos los formatos (${all.length})`)), {value: ""}),
                Object.assign(element("option", "", L(`The ones you use (${usedBy.size})`, `Los que usas (${usedBy.size})`)), {value: "used"}));
    used.value = formatState.used ? "used" : "";
    used.addEventListener("change", () => { formatState.used = !!used.value; render(); });
    const mine = all.filter(f => !Formats.isDefault(f.id));
    const changed = Formats.defaults().filter(f => Formats.edited(f.id) || Formats.data.hidden.includes(f.id));
    bar.append(create, searchBox(formatState, L("Search formats…", "Buscar formatos…")), used, element("span", "qe-spacer"), dataBar({
      exports: () => [[L("Your formats and changes", "Tus formatos y cambios") + ` (${Object.keys(Formats.data.formats).length})`, () => ({formats: true}), L("formats", "formatos")],
                      [L("Every format with its questions", "Todos los formatos con sus preguntas"), () => ({formats: true, questions: questions.filter(q => q.format).map(q => q.id)}), L("formats", "formatos")]],
      deletes: () => [[L("The formats you made", "Los formatos que creaste"), mine.length, () => { for (const f of mine) Formats.remove(f.id); },
                       L("Your formats deleted; their questions were unlinked.", "Formatos eliminados; sus preguntas quedan desligadas.")],
                      [L("Your changes to the ready-made ones (restore them)", "Tus cambios en los predeterminados (restaurarlos)"), changed.length, () => Formats.restoreDefaults(),
                       L("Ready-made formats restored.", "Formatos predeterminados restaurados.")]],
    }));
    view.append(bar);
    const intro = element("div", "p-formats-intro");
    intro.append(element("p", "", L("A format is a question setup you reuse: its type, an instruction above the question and settings such as plays, time or points. Questions made with a format stay linked: change the format and they all change; unlink one to edit it freely.",
                                    "Un formato es una configuración de pregunta que reutilizas: su tipo, una instrucción encima de la pregunta y ajustes como reproducciones, tiempo o puntos. Las preguntas hechas con un formato quedan vinculadas: si cambias el formato, cambian todas; si desligas una, la editas libremente.")));
    view.append(intro);
    const words = fold(formatState.q).split(" ").filter(Boolean);
    const shown = all.filter(f => (!formatState.used || usedBy.has(f.id)) && words.every(w => fold(`${f.name} ${f.group} ${f.instruction} ${(TYPES[f.type] || {}).name || ""}`).includes(w)));
    if (!shown.length) view.append(element("p", "p-empty", L("No format matches.", "Ningún formato coincide.")));
    for (const group of Formats.groups()) {
      const list = shown.filter(f => (f.group || L("My formats", "Mis formatos")) === group);
      if (!list.length) continue;
      const grid = element("div", "format-grid");
      for (const f of list) grid.append(formatCard(f, usedBy.get(f.id) || 0));
      view.append(section(group, grid));
    }
    const hidden = Formats.data.hidden.length;
    if (hidden) {
      const note = element("p", "p-formats-hidden", L(`${hidden} ready-made format${hidden === 1 ? "" : "s"} deleted. `, `${hidden} formato${hidden === 1 ? "" : "s"} predeterminado${hidden === 1 ? "" : "s"} eliminado${hidden === 1 ? "" : "s"}. `));
      const back = btn("quiz-link", L("Bring them back", "Recuperarlos"));
      back.addEventListener("click", () => { Formats.data.hidden = []; Formats.save(); render(); });
      note.append(back);
      view.append(note);
    }
  }
  function formatCard(f, n) {
    const card = element("article", "format-card");
    const type = TYPES[f.type] || {icon: "?", name: f.type};
    const head = element("div", "format-head");
    head.append(element("span", "q-type", type.icon), element("h3", "", f.name));
    if (!Formats.isDefault(f.id)) head.append(element("span", "format-badge", L("yours", "tuyo")));
    else if (Formats.edited(f.id)) head.append(element("span", "format-badge", L("edited", "editado")));
    card.append(head);
    if ((f.instruction || "").trim()) {
      const instruction = element("p", "format-instruction", plain(f.instruction));
      instruction.title = plain(f.instruction);
      card.append(instruction);
    }
    card.append(element("p", "bank-card-meta", formatSummary(f) + ` · ${questionCount(n)}`));
    const tools = element("div", "bank-card-tools");
    const make = btn("quiz-primary", "＋ " + L("Question", "Pregunta"), L("A new question with this format", "Una pregunta nueva con este formato"));
    make.addEventListener("click", () => editInModal(null, null, Formats.apply(blankQuestion(), f, {fresh: true})));
    const play = btn("quiz-secondary", "▶ " + L("Practise", "Practicar"));
    play.disabled = !n;
    play.addEventListener("click", () => practiseDialog(Formats.questions(f.id), {title: f.name}));
    const more = Transfer.menu("⋯", () => [
      ["✎ " + L("Edit", "Editar"), () => formatEditor(f, {onSave: () => render()})],
      ["⧉ " + L("Duplicate", "Duplicar"), () => {
        const copy = {...JSON.parse(JSON.stringify(f)), id: Formats.newId(), name: L(`${f.name} (copy)`, `${f.name} (copia)`)};
        delete copy.builtin;
        delete copy.updated;
        formatEditor(copy, {asNew: true, onSave: () => render()});
      }],
      ["☰ " + L("See its questions", "Ver sus preguntas") + ` (${n})`, () => { listState.format = f.id; location.hash = "questions"; }, {disabled: !n}],
      ["⛓ " + L("Unlink its questions", "Desligar sus preguntas") + ` (${n})`, () => Transfer.remove(L(`${questionCount(n)} unlinked from “${f.name}”.`, `${questionCount(n)} desligadas de «${f.name}».`),
        () => { for (const q of Formats.questions(f.id)) { Formats.unlink(q); q.updated = Date.now(); } Questions.save(); }, () => render()), {disabled: !n}],
      ["🗑 " + L("Delete", "Eliminar"), () => Transfer.remove(n ? L(`Format deleted; its ${n} questions keep their setup, unlinked.`, `Formato eliminado; sus ${n} preguntas conservan su configuración, desligadas.`)
                                                              : L("Format deleted.", "Formato eliminado."), () => Formats.remove(f.id), () => render()), {danger: true}],
    ], "format-more");
    more.querySelector("summary").textContent = "⋯";
    more.querySelector("summary").title = L("Edit, duplicate, see its questions, unlink or delete", "Editar, duplicar, ver sus preguntas, desligar o eliminar");
    tools.append(make, play, more);
    card.append(tools);
    return card;
  }

  // What a bank brings in besides the questions chosen one by one, as short labels.
  const grammarName = key => (Questions.all().find(q => q.grammar === key) || {}).expression || key;
  function refLabel(ref) {
    switch (ref.kind) {
      case "bank": { const b = Banks.get(ref.id); return "🗂 " + (b ? b.name || L("Untitled bank", "Banco sin nombre") : L("deleted bank", "banco eliminado")); }
      case "group": { const g = Banks.group(ref.id); return "▣ " + (g ? g.name || L("Untitled group", "Grupo sin nombre") : L("deleted group", "grupo eliminado")); }
      case "grammar": return "📖 " + grammarName(ref.id);
      case "format": { const f = Formats.get(ref.id); return "◇ " + (f ? f.name : L("deleted format", "formato eliminado")); }
      case "tag": return "#" + ref.id;
      case "level": return ref.id;
      case "material": return "📄 " + Materials.name(Materials.get(ref.id));
      case "filter": { const saved = ref.saved && SavedFilters.get(ref.saved); return saved ? "★ " + saved.name : "🔎 " + (ref.name || ruleText(ref.rule)); }
      default: return "?";
    }
  }
  const KIND_NAMES = {bank: [L("bank", "banco"), L("banks", "bancos")], group: [L("group of banks", "grupo de bancos"), L("groups of banks", "grupos de bancos")], grammar: [L("grammar point", "gramática"), L("grammar points", "gramáticas")],
                      format: [L("format", "formato"), L("formats", "formatos")], tag: [L("tag", "etiqueta"), L("tags", "etiquetas")], level: [L("level", "nivel"), L("levels", "niveles")],
                      material: [L("material", "material"), L("materials", "materiales")], filter: [L("filter", "filtro"), L("filters", "filtros")]};
  // A filter for a bank: new, or changing one it has.
  function editFilter(bank, ref = null) {
    // One of "My filters": changing it changes it everywhere it is used.
    const saved = ref && ref.saved && SavedFilters.get(ref.saved);
    if (saved) {
      const uses = filterUses(saved).length;
      return filterEditor({title: L(`Change “${saved.name}” (My filters)`, `Cambiar «${saved.name}» (Mis filtros)`) + (uses > 1 ? L(` · used by ${uses} banks`, ` · lo usan ${uses} bancos`) : ""),
                           name: saved.name, rule: saved.rule, onSave: ({name, rule}) => { SavedFilters.put({...saved, name: name || saved.name, rule}); render(); }});
    }
    filterEditor({title: (ref ? L("Change the filter", "Cambiar el filtro") : L("A filter that keeps up to date", "Un filtro que se mantiene al día")) + " · " + (bank.name || ""),
                  name: ref ? ref.name || "" : "", rule: ref ? ref.rule || {} : {}, mine: true,
                  saveLabel: ref ? L("Save", "Guardar") : L("Include it", "Incluirlo"),
                  onSave: ({name, rule, saved: savedId}) => {
                    if (ref) { Banks.setFilter(bank.id, ref.id, {name, rule}); if (savedId) { ref.saved = savedId; Banks.save(); } }
                    else Banks.include(bank.id, [{kind: "filter", name, rule, saved: savedId}]);
                    render();
                  }});
  }
  // One of "My filters" in a bank, linked: the bank follows its changes.
  function includeSaved(bank) {
    const box = element("div", "fm");
    const list = SavedFilters.all("questions");
    let close = null;
    if (!list.length) box.append(element("p", "p-empty", L("You have no question filters saved yet.", "Aún no tienes filtros de preguntas guardados.")));
    for (const f of list) {
      const row = element("div", "fm-row");
      const text = element("div", "fm-text");
      text.append(element("strong", "", f.name), element("span", "fm-rule", ruleText(f.rule) + " · " + questionCount(Questions.all().filter(q => ruleMatches(q, f.rule)).length)));
      const use = btn("quiz-secondary", L("Include", "Incluir"));
      const already = (bank.include || []).some(ref => ref.kind === "filter" && ref.saved === f.id);
      use.disabled = already;
      if (already) use.textContent = "✓ " + L("Included", "Incluido");
      use.addEventListener("click", () => { Banks.include(bank.id, [{kind: "filter", name: f.name, rule: f.rule, saved: f.id}]); close(); render(); });
      row.append(text, use);
      box.append(row);
    }
    const make = btn("quiz-primary", "＋ " + L("New filter in My filters…", "Nuevo filtro en Mis filtros…"));
    make.addEventListener("click", () => { close(); editSavedFilter({kind: "questions"}, () => { const f = SavedFilters.all("questions").sort((a, b) => b.created - a.created)[0]; if (f) Banks.include(bank.id, [{kind: "filter", name: f.name, rule: f.rule, saved: f.id}]); render(); }); });
    box.append(make);
    close = modal(L("One of my filters", "Uno de mis filtros") + " · " + (bank.name || ""), box, {wide: true});
  }
  function makeup(bank) {
    const groups = BANK_KINDS.map(kind => [kind, (bank.include || []).filter(r => r.kind === kind).length]).filter(([, n]) => n)
      .map(([kind, n]) => `${n} ${KIND_NAMES[kind][n === 1 ? 0 : 1]}`);
    if (!groups.length) return "";
    const loose = (bank.items || []).filter(id => Questions.get(id)).length;
    return L("with ", "con ") + [loose ? L(`${loose} chosen one by one`, `${loose} elegida${loose === 1 ? "" : "s"} una a una`) : "", ...groups].filter(Boolean).join(", ");
  }

  var bankList = {q: "", sort: "own", saved: [], group: ""};
  // A group of banks: a name, a colour, banks chosen one by one and/or bank filters.
  function editGroup(group = null) {
    const draft = {name: group ? group.name : "", color: group ? group.color : BANK_COLORS[Banks.groups().length % BANK_COLORS.length],
                   banks: group ? [...group.banks] : [], filters: group ? filterIds(group.filters) : []};
    const box = element("div", "fe-filter pd bank-group-form");
    const row = (label, content, help) => {
      const node = element("div", "pd-row");
      const body = element("div", "fe-body");
      body.append(content);
      if (help) body.append(element("p", "qe-help", help));
      node.append(element("span", "pd-label", label), body);
      return node;
    };
    const name = element("input", "qe-input");
    name.value = draft.name;
    name.placeholder = L("e.g. JLPT N3, Listening, This term", "p. ej. JLPT N3, Escucha, Este trimestre");
    name.setAttribute("aria-label", L("Name", "Nombre"));
    box.append(row(L("Name", "Nombre"), name));
    const colors = element("div", "pd-pills");
    for (const color of BANK_COLORS) {
      const pill = btn("pd-pill fe-color", "●");
      pill.style.color = color;
      pill.setAttribute("aria-pressed", String(draft.color === color));
      pill.addEventListener("click", () => { draft.color = color; colors.querySelectorAll(".pd-pill").forEach(node => node.setAttribute("aria-pressed", String(node === pill))); });
      colors.append(pill);
    }
    box.append(row(L("Colour", "Color"), colors));
    // Bank filters: banks that pass them join (and leave) by themselves.
    const filterBox = element("div", "pd-pills");
    const drawFilters = () => {
      filterBox.replaceChildren();
      for (const f of SavedFilters.all("banks")) {
        const pill = btn("pd-pill pd-saved", "★ " + f.name, describeFilter(f));
        pill.setAttribute("aria-pressed", String(draft.filters.includes(f.id)));
        pill.addEventListener("click", () => { const at = draft.filters.indexOf(f.id); at < 0 ? draft.filters.push(f.id) : draft.filters.splice(at, 1); drawFilters(); preview(); });
        filterBox.append(pill);
      }
      const make = btn("pd-pill", "＋ " + L("New bank filter…", "Nuevo filtro de bancos…"));
      make.addEventListener("click", () => editSavedFilter({kind: "banks"}, () => {
        const f = SavedFilters.all("banks").filter(x => !x.base).sort((a, b) => b.created - a.created)[0];
        if (f && !draft.filters.includes(f.id)) draft.filters.push(f.id);
        drawFilters(); preview();
      }));
      filterBox.append(make);
    };
    drawFilters();
    box.append(row("★ " + L("Bank filters", "Filtros de bancos"), filterBox, L("Optional: banks that pass them are in the group, now and later. Several: as everywhere (same thing: any; different things: all).",
                                                                               "Opcional: los bancos que los cumplen están en el grupo, ahora y después. Varios: como en todo el sitio (lo mismo: cualquiera; cosas distintas: todos).")));
    // Banks chosen one by one.
    const search = element("input", "qe-input");
    search.type = "search";
    search.placeholder = L("Search banks…", "Buscar bancos…");
    const list = element("div", "pick-list bank-group-pick");
    const drawList = () => {
      list.replaceChildren();
      const needle = fold(search.value.trim());
      for (const bank of Banks.all().filter(b => !needle || fold(b.name || "").includes(needle))) {
        const line = element("label", "pick-row");
        const check = element("input");
        check.type = "checkbox";
        check.checked = draft.banks.includes(bank.id);
        check.addEventListener("change", () => { check.checked ? draft.banks.push(bank.id) : draft.banks.splice(draft.banks.indexOf(bank.id), 1); preview(); });
        const text = element("span", "pick-text");
        const dot = element("span", "bank-dot");
        dot.style.setProperty("--bank", bank.color);
        text.append(dot, element("span", "", " " + (bank.name || L("Untitled bank", "Banco sin nombre"))), element("small", "", " · " + questionCount(Banks.ids(bank).length)));
        line.append(check, text);
        list.append(line);
      }
      if (!list.children.length) list.append(element("p", "notes-none", L("No bank matches.", "Ningún banco coincide.")));
    };
    search.addEventListener("input", drawList);
    drawList();
    const chosenBox = element("div");
    chosenBox.append(search, list);
    box.append(row("☐ " + L("Chosen banks", "Bancos elegidos"), chosenBox));
    const foot = element("div", "pd-foot fe-foot");
    const now = element("p", "fe-found-head");
    const cancel = btn("quiz-secondary", L("Cancel", "Cancelar"));
    const save = btn("quiz-primary", group ? L("Save", "Guardar") : L("Create the group", "Crear el grupo"));
    foot.append(now, cancel, save);
    box.append(foot);
    function preview() {
      const members = Banks.groupBanks({banks: draft.banks, filters: draft.filters});
      const n = new Set(members.flatMap(b => Banks.ids(b))).size;
      now.replaceChildren(element("strong", "", L(`${members.length} banks`, `${members.length} banco${members.length === 1 ? "" : "s"}`)), ` · ${questionCount(n)}` +
        (members.length ? ": " + members.slice(0, 5).map(b => b.name).join(", ") + (members.length > 5 ? "…" : "") : ""));
      save.disabled = !members.length && !draft.filters.length;
    }
    preview();
    const close = modal(group ? L(`Edit “${group.name}”`, `Editar «${group.name}»`) : L("New group of banks", "Nuevo grupo de bancos"), box, {wide: true});
    cancel.addEventListener("click", () => close());
    save.addEventListener("click", () => {
      const made = Banks.putGroup({id: group ? group.id : null, name: name.value.trim() || L("Untitled group", "Grupo sin nombre"), color: draft.color, banks: draft.banks, filters: draft.filters});
      close();
      bankList.group = made.id;
      render();
    });
    setTimeout(() => name.focus(), 0);
  }
  function deleteGroup(group) {
    const before = JSON.stringify(Banks.data);
    Banks.removeGroup(group.id);
    if (bankList.group === group.id) bankList.group = "";
    render();
    toast(L(`Group “${group.name}” deleted; its banks are still here.`, `Grupo «${group.name}» eliminado; sus bancos siguen aquí.`), [[L("Undo", "Deshacer"), () => { Banks.data = JSON.parse(before); Banks.save(); render(); }]], 8000);
  }
  function drawBanks() {
    const banks = Banks.all();
    const all = Questions.all();
    const banked = new Set(banks.flatMap(b => Banks.ids(b)));
    const loose = all.filter(q => !banked.has(q.id)).length;
    if (bankList.group && !Banks.group(bankList.group)) bankList.group = "";
    bankList.saved = filterIds(bankList.saved).filter(id => SavedFilters.get(id).kind === "banks");
    const bar = element("div", "p-toolbar");
    const create = btn("quiz-primary", "＋ " + L("New bank", "Nuevo banco"));
    create.addEventListener("click", () => editBank(null));
    const newGroup = btn("quiz-secondary", "▣ " + L("New group", "Nuevo grupo"), L("A group of banks: chosen by you or found by bank filters", "Un grupo de bancos: elegidos por ti o encontrados por filtros de bancos"));
    newGroup.addEventListener("click", () => editGroup(null));
    newGroup.disabled = !banks.length;
    const search = element("input", "qe-input p-bank-search");
    search.type = "search";
    search.placeholder = L("Search banks…", "Buscar bancos…");
    search.value = bankList.q;
    const sort = element("select", "bank-select");
    sort.setAttribute("aria-label", L("Order", "Orden"));
    for (const [value, label] of [["own", L("Your order", "Tu orden")], ["name", L("By name", "Por nombre")], ["size", L("Most questions", "Más preguntas")], ["recent", L("Changed lately", "Cambiados hace poco")]]) {
      sort.append(Object.assign(element("option", "", label), {value}));
    }
    sort.value = bankList.sort;
    const mine = savedFilterMenu("banks", {active: () => bankList.saved, apply: list => { bankList.saved = list.map(f => f.id); render(); },
                                           current: () => (search.value.trim() ? {text: search.value.trim()} : {})});
    bar.append(create, newGroup, search, sort, mine, element("span", "qe-spacer"), dataBar({
      exports: () => [[L("All banks, with their questions", "Todos los bancos, con sus preguntas") + ` (${Banks.all().length})`,
                       () => ({banks: true, questions: [...new Set(Banks.all().flatMap(bank => Banks.ids(bank)))]}), L("banks", "bancos")]],
      deletes: () => [
        [L("All banks, keeping their questions", "Todos los bancos, sin borrar sus preguntas"), Banks.all().length, () => { Banks.remove(Banks.all().map(b => b.id)); },
         L("Banks deleted; their questions are still in “All questions”.", "Bancos eliminados; sus preguntas siguen en «Todas las preguntas».")],
        [L("All banks and their questions", "Todos los bancos y sus preguntas"), Banks.all().length,
         () => { const ids = [...new Set(Banks.all().flatMap(bank => Banks.ids(bank)))]; Banks.remove(Banks.all().map(b => b.id)); Questions.remove(ids); },
         L("Banks and their questions deleted.", "Bancos y sus preguntas eliminados.")],
      ],
    }));
    view.append(bar);
    // Groups of banks: pick one to see only its banks.
    const groups = Banks.groups();
    if (groups.length) {
      const strip = element("div", "bank-groups");
      strip.append(element("span", "pd-label", L("Groups", "Grupos")));
      for (const group of groups) {
        const members = Banks.groupBanks(group);
        const chip = btn("exam-chip bank-tinted bank-group-chip", `▣ ${group.name || L("Untitled group", "Grupo sin nombre")} (${members.length})`, L(`Banks: ${members.map(b => b.name).join(", ")}`, `Bancos: ${members.map(b => b.name).join(", ")}`));
        chip.style.setProperty("--bank", group.color);
        chip.setAttribute("aria-pressed", String(bankList.group === group.id));
        chip.addEventListener("click", () => { bankList.group = bankList.group === group.id ? "" : group.id; render(); });
        strip.append(chip);
      }
      view.append(strip);
    }
    const group = bankList.group && Banks.group(bankList.group);
    const members = group ? Banks.groupBanks(group) : null;
    if (group) {
      const head = element("div", "bank-group-head");
      head.style.setProperty("--bank", group.color);
      const ids = Banks.groupIds(group);
      const how = [group.banks.length ? L(`${group.banks.length} chosen`, `${group.banks.length} elegido${group.banks.length === 1 ? "" : "s"}`) : "",
                   ...filterIds(group.filters).map(id => "★ " + SavedFilters.get(id).name)].filter(Boolean).join(" + ");
      const title = element("div", "bank-group-title");
      title.append(element("strong", "", "▣ " + (group.name || L("Untitled group", "Grupo sin nombre"))),
                   element("span", "qe-help", ` ${L(`${members.length} banks`, `${members.length} banco${members.length === 1 ? "" : "s"}`)} · ${questionCount(ids.length)}` + (how ? ` · ${how}` : "")));
      const play = btn("quiz-primary", "▶ " + L("Practise", "Practicar"));
      play.disabled = !ids.length;
      play.addEventListener("click", () => practiseDialog(ids.map(id => Questions.get(id)).filter(Boolean), {title: group.name}));
      const exam = btn("quiz-secondary", "⏱ " + L("Exam", "Examen"), L("Build an exam from this group", "Preparar un examen con este grupo"));
      exam.disabled = !ids.length;
      exam.addEventListener("click", () => { examDraft = Object.assign(defaultExam(), {name: group.name, groups: [group.id], count: Math.min(20, ids.length) || 20}); Store.set("bees-exam-draft", examDraft, true); examBuildOpen = true; location.hash = "exams"; });
      const edit = btn("quiz-secondary", "✎", L("Edit the group", "Editar el grupo"), true);
      edit.addEventListener("click", () => editGroup(group));
      const drop = btn("quiz-secondary danger", "🗑", L("Delete the group (its banks stay)", "Eliminar el grupo (sus bancos se quedan)"), true);
      drop.addEventListener("click", () => deleteGroup(group));
      const out = btn("notes-link", "✕ " + L("See all banks", "Ver todos los bancos"));
      out.addEventListener("click", () => { bankList.group = ""; render(); });
      head.append(title, play, exam, edit, drop, out);
      view.append(head);
    }
    const rows = element("div", "bank-lines");
    const count = element("p", "qe-help bank-lines-count");
    const special = (group, title, text, n) => {
      const line = element("a", "bank-line bank-line-special");
      line.href = "#questions";
      // "Not in any bank" is the ready-made filter of that name (if you still have it).
      line.addEventListener("click", () => { listState.saved = group === "loose" && SavedFilters.get("base-q-nobank") ? ["base-q-nobank"] : []; listState.selected.clear(); });
      const main = element("span", "bank-line-main");
      main.append(element("strong", "bank-line-name", title), element("span", "bank-line-text", text));
      line.append(main, element("span", "bank-line-meta", questionCount(n)));
      return line;
    };
    const draw = () => {
      bankList.q = search.value;
      bankList.sort = sort.value;
      const words = fold(bankList.q).split(" ").filter(Boolean);
      const savedList = bankList.saved.map(id => SavedFilters.get(id));
      let shown = banks.filter(bank => (!members || members.includes(bank)) && (!savedList.length || passesFilters(savedList, rule => bankRuleMatches(rule, bank))) &&
        words.every(w => fold(`${bank.name || ""} ${bank.description || ""} ${(bank.include || []).map(refLabel).join(" ")}`).includes(w)));
      if (bankList.sort === "name") shown = [...shown].sort((a, b) => (a.name || "").localeCompare(b.name || "", spanish ? "es" : "en"));
      if (bankList.sort === "size") shown = [...shown].sort((a, b) => Banks.ids(b).length - Banks.ids(a).length);
      if (bankList.sort === "recent") shown = [...shown].sort((a, b) => (b.updated || 0) - (a.updated || 0));
      const narrowed = words.length || members || savedList.length;
      const movable = bankList.sort === "own" && !narrowed;
      rows.replaceChildren();
      if (!narrowed && all.length) {
        rows.append(special("all", L("All questions", "Todas las preguntas"), L("Every question you wrote, in a bank or not", "Todas las que escribiste, estén o no en un banco"), all.length));
        if (loose) rows.append(special("loose", L("Not in any bank", "Sin banco"), L("Questions you have not put in a bank yet", "Las que aún no están en ningún banco"), loose));
      }
      shown.forEach(bank => {
        const at = banks.indexOf(bank);
        const line = element("div", "bank-line");
        line.style.setProperty("--bank", bank.color);
        const open = element("a", "bank-line-main");
        open.href = "#bank/" + encodeURIComponent(bank.id);
        open.append(element("strong", "bank-line-name", bank.name || L("Untitled bank", "Banco sin nombre")));
        const detail = [bank.description, makeup(bank)].filter(Boolean).join(" · ");
        if (detail) open.append(element("span", "bank-line-text", detail));
        const n = Banks.ids(bank).length;
        const meta = element("span", "bank-line-meta", questionCount(n));
        if (bank.updated) meta.title = L("Changed ", "Cambiado ") + when(bank.updated);
        const tools = element("span", "bank-line-tools");
        const play = btn("q-tool", "▶", L("Practise", "Practicar"), true);
        play.disabled = !n;
        play.addEventListener("click", () => practiseDialog(Banks.questions(bank), {title: bank.name}));
        tools.append(play);
        if (movable) {
          const up = btn("q-tool", "↑", L("Move up", "Subir"), true);
          up.disabled = at === 0;
          up.addEventListener("click", () => { Banks.shift(bank.id, -1); render(); });
          const down = btn("q-tool", "↓", L("Move down", "Bajar"), true);
          down.disabled = at === banks.length - 1;
          down.addEventListener("click", () => { Banks.shift(bank.id, 1); render(); });
          tools.append(up, down);
        }
        const edit = btn("q-tool", "✎", L("Rename, describe, recolour", "Renombrar, describir, cambiar color"), true);
        edit.addEventListener("click", () => editBank(bank));
        tools.append(edit);
        line.append(open, meta, tools);
        rows.append(line);
      });
      if (banks.length && !shown.length) rows.append(element("p", "notes-none", L("No bank matches.", "Ningún banco coincide.")));
      count.textContent = narrowed ? L(`${shown.length} of ${banks.length} banks`, `${shown.length} de ${banks.length} bancos`) : "";
    };
    search.addEventListener("input", draw);
    sort.addEventListener("change", draw);
    draw();
    view.append(count, rows);
    if (!banks.length) {
      const steps = element("ol", "p-steps");
      for (const text of [
        L("Create a bank and give it a name: a topic, a level, a textbook lesson, your mistakes… whatever suits you.", "Crea un banco y ponle nombre: un tema, un nivel, una lección del libro, tus errores… lo que te sirva."),
        L("Fill it with questions chosen one by one, or with whole groups that keep up to date: other banks, groups of banks, grammar points, formats, materials or a filter (by level, tag, success rate, the ones you missed…).", "Llénalo con preguntas elegidas una a una, o con grupos enteros que se mantienen al día: otros bancos, grupos de bancos, gramáticas, formatos, materiales o un filtro (por nivel, etiqueta, acierto, las que fallaste…)."),
        L("Write questions here, or in a grammar point: press Q there; the ＋? beside each example makes one in a click.", "Escribe preguntas aquí, o en una gramática: pulsa Q allí; el ＋? junto a cada ejemplo crea una con un clic."),
        L("Practise a bank, or build a timed exam from one or several banks.", "Practica un banco o prepara un examen con tiempo a partir de uno o varios bancos."),
      ]) steps.append(element("li", "", text));
      view.append(section(L("How banks work", "Cómo funcionan los bancos"), steps));
    }
  }

  // What a bank is made of: questions one by one, and groups that keep up to date.
  function bankMakeup(bank) {
    const box = element("div", "bank-makeup");
    const head = element("div", "bank-makeup-head");
    head.append(element("strong", "", L("Contents", "Contenido")));
    // ＋ Add: a roomy panel of choices, not a cramped list.
    const addChoices = () => [
      L("Chosen by you", "Elegidas por ti"),
      ["☐ " + L("Questions, one by one…", "Preguntas, una a una…"), () => pickQuestions(bank), {help: L("Search and tick the ones you want.", "Busca y marca las que quieras.")}],
      L("Groups that keep up to date", "Grupos que se mantienen al día"),
      ["🗂 " + L("A whole bank…", "Un banco entero…"), () => pickRefs(bank, "bank"), {help: L("Everything in another bank, now and later.", "Todo lo de otro banco, ahora y lo que añadas después.")}],
      ["▣ " + L("A group of banks…", "Un grupo de bancos…"), () => pickRefs(bank, "group"), {help: L("Every bank of one of your groups, also those that join it later.", "Todos los bancos de uno de tus grupos, también los que entren después."), disabled: !Banks.groups().length}],
      ["📖 " + L("A grammar point's questions…", "Las preguntas de una gramática…"), () => pickRefs(bank, "grammar"), {help: L("All the questions on one grammar point.", "Todas las preguntas de un punto de gramática.")}],
      ["◇ " + L("A format's questions…", "Las preguntas de un formato…"), () => pickRefs(bank, "format"), {help: L("Those made with a format, e.g. 文法形式の判断.", "Las hechas con un formato, p. ej. 文法形式の判断.")}],
      ["📄 " + L("A shared material's questions…", "Las preguntas de un material…"), () => pickRefs(bank, "material"), {help: L("A text, audio or video with its questions, together and in order.", "Un texto, audio o vídeo con sus preguntas, juntas y en orden."), disabled: !Materials.all().length}],
      ["🔎 " + L("A filter…", "Un filtro…"), () => editFilter(bank), {help: L("Mix conditions: level, tags, source, success rate, missed last time…", "Combina condiciones: nivel, etiquetas, fuente, acierto, falladas la última vez…")}],
      ["★ " + L("One of my filters…", "Uno de mis filtros…"), () => includeSaved(bank), {help: L("A filter from My filters, linked: change it and the bank follows.", "Un filtro de Mis filtros, ligado: si lo cambias, el banco lo sigue.")}],
    ];
    const add = btn("quiz-primary bank-makeup-add", "＋ " + L("Add", "Añadir"));
    add.addEventListener("click", () => {
      const panel = element("div", "add-panel");
      let close = null;
      let grid = null;
      for (const entry of addChoices()) {
        if (typeof entry === "string") { panel.append(element("h3", "add-head", entry)); grid = element("div", "add-grid"); panel.append(grid); continue; }
        const [text, run, options = {}] = entry;
        const [icon, ...rest] = text.split(" ");
        const card = btn("add-card", "");
        card.disabled = !!options.disabled;
        const body = element("span", "add-card-body");
        body.append(element("strong", "", rest.join(" ").replace(/…$/, "")), element("small", "", options.help || ""));
        card.append(element("span", "add-card-icon", icon), body);
        card.addEventListener("click", () => { close(); run(); });
        grid.append(card);
      }
      close = modal(L(`Add to “${bank.name || ""}”`, `Añadir a «${bank.name || ""}»`), panel, {wide: true});
    });
    head.append(add);
    box.append(head);
    const chips = element("div", "bank-makeup-chips");
    const loose = (bank.items || []).filter(id => Questions.get(id)).length;
    chips.append(element("span", "bank-part loose", "☐ " + L(`${loose} chosen one by one`, `${loose} elegida${loose === 1 ? "" : "s"} una a una`)));
    for (const ref of bank.include || []) {
      const chip = element("span", "bank-part");
      const n = Banks.refIds(ref, new Set([bank.id])).length;
      const label = element("span", "", `${refLabel(ref)} · ${n}`);
      if (ref.kind === "bank" && Banks.get(ref.id)) {
        const link = element("a", "", "");
        link.href = "#bank/" + encodeURIComponent(ref.id);
        link.append(label);
        chip.append(link);
      } else if (ref.kind === "filter") {
        const change = btn("bank-part-edit", "", L("Change the filter", "Cambiar el filtro") + (ref.name ? ` · ${ruleText(ref.rule)}` : ""));
        change.append(label);
        change.addEventListener("click", () => editFilter(bank, ref));
        chip.classList.add("is-filter");
        chip.append(change);
      } else chip.append(label);
      const x = btn("bank-part-x", "×", L("Stop including it (questions chosen one by one stay)", "Dejar de incluirlo (las elegidas una a una se quedan)"), true);
      x.addEventListener("click", () => {
        const before = JSON.parse(JSON.stringify(bank.include));
        Banks.uninclude(bank.id, ref);
        render();
        toast(L(`${refLabel(ref)} no longer included.`, `${refLabel(ref)} ya no se incluye.`), [[L("Undo", "Deshacer"), () => { Banks.get(bank.id).include = before; Banks.save(); render(); }]], 7000);
      });
      chip.append(x);
      chips.append(chip);
    }
    box.append(chips);
    const out = (bank.exclude || []).filter(id => Questions.get(id));
    if (out.length) {
      const line = element("p", "qe-help bank-makeup-out");
      line.append(L(`${out.length} taken out by hand, though a group brings them. `, `${out.length} sacada${out.length === 1 ? "" : "s"} a mano aunque un grupo la${out.length === 1 ? "" : "s"} trae. `));
      const back = btn("quiz-link", L("Put them back", "Devolverlas"));
      back.addEventListener("click", () => { Banks.restore(bank.id, out); render(); });
      line.append(back);
      box.append(line);
    }
    if ((bank.include || []).length) box.append(element("p", "qe-help", L("Groups keep up to date: when they gain or lose questions, so does this bank. Each question counts once.",
                                                                          "Los grupos se mantienen al día: si ganan o pierden preguntas, este banco también. Cada pregunta cuenta una vez.")));
    return box;
  }
  // Choosing groups to include: banks, grammar points, formats, tags or levels.
  function pickRefs(bank, kind) {
    const all = Questions.all();
    const has = new Set((bank.include || []).filter(r => r.kind === kind).map(r => r.id));
    let options = [];
    if (kind === "bank") options = Banks.all().filter(b => b.id !== bank.id).map(b => ({id: b.id, label: b.name || L("Untitled bank", "Banco sin nombre"), n: Banks.ids(b).length,
      blocked: !Banks.canInclude(bank.id, {kind, id: b.id})}));
    if (kind === "grammar") {
      const counts = new Map();
      for (const q of all) if (q.grammar) counts.set(q.grammar, (counts.get(q.grammar) || 0) + 1);
      options = [...counts].map(([id, n]) => ({id, label: grammarName(id), n, ja: true})).sort((a, b) => a.label.localeCompare(b.label, "ja"));
    }
    if (kind === "format") options = Formats.all().map(f => ({id: f.id, label: f.name, n: all.filter(q => q.format === f.id).length, group: f.group})).filter(o => o.n);
    if (kind === "tag") {
      const counts = new Map();
      for (const q of all) for (const tag of q.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
      options = [...counts].map(([id, n]) => ({id, label: "#" + id, n})).sort((a, b) => b.n - a.n);
    }
    if (kind === "group") options = Banks.groups().map(g => ({id: g.id, label: "▣ " + (g.name || L("Untitled group", "Grupo sin nombre")), n: Banks.groupIds(g).length,
      blocked: !Banks.canInclude(bank.id, {kind, id: g.id})}));
    if (kind === "level") options = LEVELS.map(id => ({id, label: id, n: all.filter(q => (q.levels || []).includes(id)).length})).filter(o => o.n);
    if (kind === "material") options = Materials.all().map(m => ({id: m.id, label: "📄 " + Materials.name(m), n: Materials.questions(m.id).length}));
    const box = element("div", "pick");
    const search = element("input", "notes-search");
    search.type = "search";
    search.placeholder = L("Search…", "Buscar…");
    const list = element("div", "pick-list");
    const foot = element("div", "qe-foot");
    const add = btn("qe-primary", "");
    foot.append(element("span", "qe-help", L("Included groups keep up to date.", "Los grupos incluidos se mantienen al día.")), element("span", "qe-spacer"), add);
    box.append(search, list, foot);
    const chosen = new Set();
    const count = () => { add.textContent = L(`Include ${chosen.size}`, `Incluir ${chosen.size}`); add.disabled = !chosen.size; };
    const draw = () => {
      list.replaceChildren();
      const needle = fold(search.value.trim());
      const shown = options.filter(o => !needle || fold(`${o.label} ${o.group || ""}`).includes(needle));
      for (const o of shown) {
        const row = element("label", "pick-row" + (has.has(o.id) || o.blocked ? " is-off" : ""));
        const check = element("input");
        check.type = "checkbox";
        check.checked = has.has(o.id) || chosen.has(o.id);
        check.disabled = has.has(o.id) || !!o.blocked;
        check.addEventListener("change", () => { check.checked ? chosen.add(o.id) : chosen.delete(o.id); count(); });
        const text = element("span", "pick-text");
        const name = element("span", "", o.label);
        if (o.ja) name.lang = "ja";
        text.append(name, element("small", "", ` · ${questionCount(o.n)}` + (has.has(o.id) ? " · " + L("already included", "ya incluido") : "") +
          (o.blocked ? " · " + (kind === "group" ? L("this bank is in it", "este banco está en él") : L("it includes this bank", "incluye este banco")) : "")));
        row.append(check, text);
        list.append(row);
      }
      if (!shown.length) list.append(element("p", "notes-none", options.length ? L("Nothing matches.", "Nada coincide.") : L("Nothing to include yet.", "Aún no hay nada que incluir.")));
    };
    search.addEventListener("input", draw);
    draw();
    count();
    const titles = {bank: L("Include banks", "Incluir bancos"), group: L("Include groups of banks", "Incluir grupos de bancos"), grammar: L("Include grammar points", "Incluir gramáticas"), format: L("Include formats", "Incluir formatos"),
                    tag: L("Include tags", "Incluir etiquetas"), level: L("Include levels", "Incluir niveles"), material: L("Include shared materials", "Incluir materiales compartidos")};
    const closeModal = modal(`${titles[kind]} · ${bank.name}`, box, {wide: true});
    add.addEventListener("click", () => { Banks.include(bank.id, [...chosen].map(id => ({kind, id}))); closeModal(); render(); });
  }

  // One bank: its questions in your order.
  const bankState = {id: null, q: "", type: "", tag: "", selected: new Set()};
  function drawBank(bank) {
    if (bankState.id !== bank.id) Object.assign(bankState, {id: bank.id, q: "", saved: "", selected: new Set()});
    const questions = Banks.questions(bank);
    const head = element("div", "bank-head");
    head.style.setProperty("--bank", bank.color);
    const back = element("a", "notes-link", "← " + L("Banks", "Bancos"));
    back.href = "#banks";
    const title = element("h2", "bank-title");
    title.append(element("span", "bank-dot"), document.createTextNode(bank.name || L("Untitled bank", "Banco sin nombre")));
    head.append(back, title);
    if (bank.description) head.append(element("p", "bank-description", bank.description));
    head.append(element("p", "bank-card-meta", questionCount(questions.length) + ` · ${L("created", "creado")} ${new Date(bank.created).toLocaleDateString(spanish ? "es" : "en")}`));
    const actions = element("div", "bank-actions");
    const action = (className, text, title, run, disabled = false) => { const node = btn(className, text, title); node.disabled = disabled; node.addEventListener("click", run); actions.append(node); return node; };
    action("quiz-primary", "▶ " + L("Practise in order", "Practicar en orden"), "", () => startRunner({title: bank.name, questions, kind: "practice"}), !questions.length);
    action("quiz-secondary", "🔀 " + L("Shuffled", "Barajadas"), L("Practise in random order", "Practicar en orden aleatorio"),
           () => startRunner({title: bank.name, questions, shuffle: true, kind: "practice"}), !questions.length);
    action("quiz-secondary", "⏱ " + L("Exam", "Examen"), L("Build an exam from this bank", "Preparar un examen con este banco"), () => {
      examDraft = Object.assign(defaultExam(), {name: bank.name, banks: [bank.id], count: Math.min(20, questions.length) || 20});
      Store.set("bees-exam-draft", examDraft, true);
      location.hash = "exams";
    }, !questions.length);
    action("quiz-secondary", "✎", L("Rename, describe, recolour", "Renombrar, describir, cambiar color"), () => editBank(bank));
    action("quiz-secondary", "⧉", L("Duplicate the bank (same questions, not copies)", "Duplicar el banco (las mismas preguntas, no copias)"), () => {
      const twin = Banks.create(`${bank.name} (${L("copy", "copia")})`, bank.description, bank.color);
      Object.assign(twin, {items: [...bank.items], include: JSON.parse(JSON.stringify(bank.include || [])), exclude: [...(bank.exclude || [])]});
      Banks.save();
      location.hash = "bank/" + twin.id;
    });
    actions.append(exportMenu(() => scope(), bank));
    action("quiz-secondary danger", "🗑", L("Delete the bank", "Eliminar el banco"), () => deleteBank(bank));
    head.append(actions);
    view.append(head, bankMakeup(bank));

    const bar = element("div", "p-toolbar");
    const create = btn("quiz-primary", "＋ " + L("New question", "Nueva pregunta"));
    create.addEventListener("click", () => editInModal(null, [bank.id]));
    const search = searchBox(bankState, L("Search in this bank…", "Buscar en este banco…"));
    bar.append(create, search, savedFilterMenu("questions", {active: () => bankState.saved, apply: list => { bankState.saved = list.map(f => f.id); bankState.selected.clear(); render(); },
                                                             current: () => (bankState.q.trim() ? {text: bankState.q.trim()} : {})}));
    view.append(bar);
    const words = fold(bankState.q).split(" ").filter(Boolean);
    bankState.saved = filterIds(bankState.saved);
    const bankFilters = bankState.saved.map(id => SavedFilters.get(id));
    const filtered = Boolean(words.length || bankFilters.length);
    const list = questions.filter(q => (!bankFilters.length || passesFilters(bankFilters, rule => ruleMatches(q, rule))) && words.every(w => searchText(q).includes(w)));
    const scope = () => (bankState.selected.size ? list.filter(q => bankState.selected.has(q.id)) : list);
    view.append(listView(list, bankState, {bank, filtered,
      empty: questions.length ? L("No question matches.", "Ninguna pregunta coincide.")
        : L("This bank is empty. Write a new question, or use ＋ Add: questions one by one, a whole bank, grammar point, format, tag or level, or a filter (e.g. N3 under 80 % right).",
            "Este banco está vacío. Escribe una pregunta nueva o usa ＋ Añadir: preguntas una a una, un banco, una gramática, un formato, una etiqueta o un nivel enteros, o un filtro (p. ej. N3 con menos del 80 % de acierto).")}));
  }
  // Done at once; the message offers to undo it, or to delete too the questions that were only in it.
  function deleteBank(bank) {
    const had = Banks.ids(bank);
    const before = JSON.parse(JSON.stringify(Banks.data.banks));
    Banks.remove(bank.id);
    const alone = had.filter(id => !Banks.of(id).length);
    const kept = before[bank.id];
    const actions = [[L("Undo", "Deshacer"), () => { Banks.data.banks = before; Banks.save(); render(); }]];
    if (alone.length) actions.push([L(`Delete its ${alone.length} loose question(s) too`, `Eliminar también sus ${alone.length} pregunta(s) sueltas`),
                                    () => deleteQuestions(alone, () => render()), "toast-button danger"]);
    toast(L(`Bank “${kept.name}” deleted. Its questions are kept in All questions.`, `Banco «${kept.name}» eliminado. Sus preguntas siguen en Todas las preguntas.`), actions, 10000);
    if (location.hash === "#banks") render(); else location.hash = "banks";
  }

  // Every question, with a few filters.
  const listState = {q: "", type: "", tag: "", format: "", result: "", sort: "recent", selected: new Set()};
  var examBuildOpen = false;
  // practice/?f=<id>#questions: All questions through one of "My filters" (from the Filters page).
  {
    const params = new URLSearchParams(location.search);
    const ids = filterIds(params.get("f"));
    if (ids.length && SavedFilters.get(ids[0]).kind === "banks") bankList.saved = ids;
    else if (ids.length) listState.saved = ids;
    if (params.has("f")) { params.delete("f"); history.replaceState(null, "", location.pathname + (params.size ? "?" + params : "") + location.hash); }
  }
  function drawQuestions() {
    const all = Questions.all();
    const banked = new Set(Banks.all().flatMap(b => Banks.ids(b)));
    const bar = element("div", "p-toolbar");
    const create = btn("quiz-primary", "＋ " + L("New question", "Nueva pregunta"));
    create.addEventListener("click", () => editInModal(null));
    const sort = element("select", "bank-select");
    sort.setAttribute("aria-label", L("Order", "Orden"));
    for (const [value, label] of [["recent", L("Newest first", "Más recientes")], ["old", L("Oldest first", "Más antiguas")], ["grammar", L("By grammar", "Por gramática")],
                                  ["weak", L("Lowest success first", "Menor acierto primero")]]) {
      sort.append(Object.assign(element("option", "", label), {value}));
    }
    sort.value = listState.sort;
    sort.addEventListener("change", () => { listState.sort = sort.value; render(); });
    bar.append(create, searchBox(listState, L("Search questions, answers, grammar…", "Buscar en preguntas, respuestas, gramática…")), sort,
               savedFilterMenu("questions", {active: () => listState.saved, apply: list => { listState.saved = list.map(f => f.id); listState.selected.clear(); render(); },
                                             current: () => (listState.q.trim() ? {text: listState.q.trim()} : {})}), element("span", "qe-spacer"), dataBar({
      exports: () => [[L("The questions shown", "Las preguntas que se ven") + ` (${list.length})`, () => ({questions: list.map(q => q.id)}), L("questions", "preguntas")],
                      [L("All questions", "Todas las preguntas") + ` (${all.length})`, () => ({questions: true}), L("questions", "preguntas")],
                      [L("The questions shown, as CSV", "Las preguntas que se ven, en CSV"), () => exportQuestions(list, "csv"), "", {run: true}],
                      [L("The questions shown, for Anki", "Las preguntas que se ven, para Anki"), () => exportQuestions(list, "anki"), "", {run: true}]],
      deletes: () => [...(list.length < all.length ? [[L("The questions shown", "Las preguntas que se ven"), list.length, () => Questions.remove(list.map(q => q.id)),
                                                       L("Questions deleted.", "Preguntas eliminadas.")]] : []),
                      [L("All questions", "Todas las preguntas"), all.length, () => Questions.remove(all.map(q => q.id)), L("All questions deleted.", "Todas las preguntas eliminadas.")]],
    }));
    view.append(bar);
    const words = fold(listState.q).split(" ").filter(Boolean);
    listState.saved = filterIds(listState.saved);
    const savedList = listState.saved.map(id => SavedFilters.get(id));
    const list = all.filter(q => (!savedList.length || passesFilters(savedList, rule => ruleMatches(q, rule))) && words.every(w => searchText(q).includes(w)));
    const rateOf = q => { const rate = Answers.rate(q.id); return rate === null ? 101 : rate; };
    const sorts = {
      weak: (a, b) => rateOf(a) - rateOf(b) || (b.created || 0) - (a.created || 0),
      recent: (a, b) => (b.created || 0) - (a.created || 0),
      old: (a, b) => (a.created || 0) - (b.created || 0),
      grammar: (a, b) => (a.expression || "￿").localeCompare(b.expression || "￿", "ja") || (a.created || 0) - (b.created || 0),
    };
    list.sort(sorts[listState.sort]);
    view.append(listView(list, listState, {
      empty: all.length ? L("No question matches.", "Ninguna pregunta coincide.")
        : L("No questions yet. Write one here, or open a grammar point and press Q to write them next to its explanations.",
            "Aún no hay preguntas. Escribe una aquí, o abre una gramática y pulsa Q para escribirlas junto a sus explicaciones.")}));
  }

  function searchBox(state, placeholder) {
    const search = element("input", "notes-search");
    search.type = "search";
    search.placeholder = placeholder;
    search.value = state.q;
    let timer = 0;
    search.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.q = search.value;
        render();
        const again = view.querySelector(".p-toolbar input[type=search]");
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      }, 200);
    });
    return search;
  }
  function bankSelect(label, exclude, run) {
    const select = element("select", "bank-select");
    select.setAttribute("aria-label", label);
    select.append(Object.assign(element("option", "", label), {value: ""}));
    for (const bank of Banks.all()) if (bank.id !== exclude) select.append(Object.assign(element("option", "", bank.name), {value: bank.id}));
    select.append(Object.assign(element("option", "", "＋ " + L("New bank…", "Nuevo banco…")), {value: "new"}));
    select.addEventListener("change", () => {
      let id = select.value;
      select.value = "";
      if (!id) return;
      if (id === "new") {
        const name = prompt(L("Name of the new bank", "Nombre del nuevo banco"));
        if (!name || !name.trim()) return;
        id = Banks.create(name.trim()).id;
      }
      run(Banks.get(id));
    });
    return select;
  }

  // A list of questions with a selection, shared by a bank and All questions.
  function listView(list, state, {bank = null, filtered = false, empty}) {
    const box = element("div", "bank-main");
    for (const id of [...state.selected]) if (!list.some(q => q.id === id)) state.selected.delete(id);
    const picked = () => list.filter(q => state.selected.has(q.id));
    const scope = () => (state.selected.size ? picked() : list);
    const bulk = element("div", "bank-bulk");
    const pickAll = element("input");
    pickAll.type = "checkbox";
    pickAll.checked = list.length > 0 && list.every(q => state.selected.has(q.id));
    pickAll.disabled = !list.length;
    pickAll.setAttribute("aria-label", L("Select all shown", "Seleccionar todas las mostradas"));
    pickAll.addEventListener("change", () => { for (const q of list) pickAll.checked ? state.selected.add(q.id) : state.selected.delete(q.id); render(); });
    bulk.append(pickAll, element("span", "bank-count", state.selected.size ? L(`${state.selected.size} selected`, `${state.selected.size} seleccionadas`) : questionCount(list.length)));
    if (!bank) {
      const play = btn("quiz-secondary", "▶ " + L("Practise", "Practicar"));
      play.disabled = !list.length;
      play.addEventListener("click", () => state.selected.size ? startRunner({title: L("Practice", "Práctica"), questions: scope(), shuffle: true, kind: "practice"})
                                                                : practiseDialog(list, {title: L("Practice", "Práctica")}));
      bulk.append(play, exportMenu(scope));
    }
    if (state.selected.size) {
      if (bank) {
        const play = btn("quiz-secondary", "▶ " + L("Practise these", "Practicar estas"));
        play.addEventListener("click", () => startRunner({title: bank.name, questions: picked(), kind: "practice"}));
        bulk.append(play);
      }
      const ids = () => picked().map(q => q.id);
      bulk.append(bankSelect(bank ? L("Copy to bank…", "Copiar a banco…") : L("Add to bank…", "Añadir a banco…"), bank && bank.id, target => {
        Banks.add(target.id, ids());
        toast("✓ " + L(`Added to “${target.name}”`, `Añadidas a «${target.name}»`), [], 2500);
        state.selected.clear();
        render();
      }));
      if (bank) {
        bulk.append(bankSelect(L("Move to bank…", "Mover a banco…"), bank.id, target => {
          Banks.add(target.id, ids());
          Banks.take(bank.id, ids());
          toast("✓ " + L(`Moved to “${target.name}”`, `Movidas a «${target.name}»`), [], 2500);
          state.selected.clear();
          render();
        }));
        const out = btn("quiz-secondary", "⊖ " + L("Take out of the bank", "Sacar del banco"));
        out.addEventListener("click", () => { Banks.take(bank.id, ids()); state.selected.clear(); render(); });
        bulk.append(out);
      }
      const remove = btn("quiz-secondary danger", "🗑 " + L("Delete", "Eliminar"));
      remove.addEventListener("click", () => {
        const chosen = ids();
        state.selected.clear();
        deleteQuestions(chosen, () => render());
      });
      const clear = btn("notes-link", L("Clear selection", "Quitar selección"));
      clear.addEventListener("click", () => { state.selected.clear(); render(); });
      bulk.append(remove, clear);
    }
    box.append(bulk);
    if (bank && list.length && bank.items.length && (bank.include || []).length) box.append(element("p", "qe-help", L("↑↓ order the questions chosen one by one; those brought by a group follow, in their group's order.", "↑↓ ordenan las elegidas una a una; las que trae un grupo van después, en el orden de su grupo.")));
    else if (bank && filtered && list.length) box.append(element("p", "qe-help", L("↑↓ move a question in the whole bank, not only among those shown.", "↑↓ mueven la pregunta en todo el banco, no solo entre las mostradas.")));
    const rows = element("div", "bank-list");
    const shown = state.shown || 60;
    const groups = bank ? (bank.include || []).map(ref => [ref, new Set(Banks.refIds(ref, new Set([bank.id])))]) : [];
    // In a bank with groups, a heading says where the questions below come from (the list is in
    // the bank's order: those chosen one by one, then each group's); not repeated on every row.
    const origin = q => bank.items.includes(q.id) ? "items" : groups.findIndex(([, ids]) => ids.has(q.id));
    const perOrigin = new Map();
    if (groups.length) for (const q of list) { const k = origin(q); perOrigin.set(k, (perOrigin.get(k) || 0) + 1); }
    let lastOrigin = null;
    for (const q of list.slice(0, shown)) {
      if (groups.length) {
        const k = origin(q);
        if (k !== lastOrigin) {
          lastOrigin = k;
          const heading = element("div", "bank-origin");
          heading.append(element("span", "bank-origin-name", k === "items" ? "☐ " + L("Chosen one by one", "Elegidas una a una") : k >= 0 ? refLabel(groups[k][0]) : L("Other", "Otras")),
                         element("span", "bank-origin-count", questionCount(perOrigin.get(k) || 0)));
          if (k >= 0) heading.title = L("Brought by this group: they keep up to date with it", "Las trae este grupo: se mantienen al día con él");
          rows.append(heading);
        }
      }
      const holder = element("div", "bank-row" + (state.selected.has(q.id) ? " selected" : ""));
      const pick = element("input");
      pick.type = "checkbox";
      pick.checked = state.selected.has(q.id);
      pick.setAttribute("aria-label", L("Select", "Seleccionar"));
      pick.addEventListener("change", () => { pick.checked ? state.selected.add(q.id) : state.selected.delete(q.id); render(); });
      if (bank) holder.append(element("span", "bank-pos", String(Banks.ids(bank).indexOf(q.id) + 1)));
      holder.append(pick, questionRow(q, {onEdit: question => editInModal(question), onChanged: render, bank, list}));
      // Brought by more than one group: the others are named here (the first is the heading).
      if (bank && groups.length && !bank.items.includes(q.id)) {
        const k = origin(q);
        const also = groups.filter(([, ids], i) => i !== k && ids.has(q.id)).map(([ref]) => refLabel(ref));
        if (also.length) holder.append(element("span", "bank-why", L("also in ", "también en ") + also.join(", ")));
      }
      rows.append(holder);
    }
    if (!list.length) rows.append(element("p", "notes-none bank-empty", empty));
    box.append(rows);
    if (list.length > shown) {
      const more = btn("load-more", L("Show more", "Mostrar más"));
      more.addEventListener("click", () => { state.shown = shown + 60; render(); });
      box.append(more);
    }
    return box;
  }

  // Add questions you already have to a bank.
  function pickQuestions(bank) {
    const box = element("div", "pick");
    const chosen = new Set();
    const search = element("input", "notes-search");
    search.type = "search";
    search.placeholder = L("Search…", "Buscar…");
    const only = element("label", "qe-check");
    const onlyLoose = element("input");
    onlyLoose.type = "checkbox";
    only.append(onlyLoose, element("span", "", L("Only those not in any bank", "Solo las que no están en ningún banco")));
    const list = element("div", "pick-list");
    const foot = element("div", "qe-foot");
    const add = btn("qe-primary", "");
    foot.append(element("span", "qe-spacer"), add);
    box.append(search, only, list, foot);
    const banked = new Set(Banks.all().flatMap(b => Banks.ids(b)));
    const candidates = Questions.all().filter(q => !Banks.has(bank, q.id)).sort((a, b) => (b.created || 0) - (a.created || 0));
    const draw = () => {
      list.replaceChildren();
      const words = fold(search.value).split(" ").filter(Boolean);
      const shown = candidates.filter(q => (!onlyLoose.checked || !banked.has(q.id)) && words.every(w => searchText(q).includes(w)));
      for (const q of shown.slice(0, 200)) {
        const row = element("label", "pick-row");
        const check = element("input");
        check.type = "checkbox";
        check.checked = chosen.has(q.id);
        check.addEventListener("change", () => { check.checked ? chosen.add(q.id) : chosen.delete(q.id); count(); });
        const text = element("span", "pick-text");
        text.append(element("span", "q-type", (TYPES[q.type] || {}).icon || "?"), element("span", "", " " + promptText(q)));
        if (q.expression) text.append(Object.assign(element("small", "", " · " + q.expression), {lang: "ja"}));
        row.append(check, text);
        list.append(row);
      }
      if (!shown.length) list.append(element("p", "notes-none", candidates.length ? L("No question matches.", "Ninguna pregunta coincide.") : L("Every question is already in this bank.", "Todas las preguntas ya están en este banco.")));
    };
    const count = () => { add.textContent = L(`Add ${chosen.size}`, `Añadir ${chosen.size}`); add.disabled = !chosen.size; };
    search.addEventListener("input", draw);
    onlyLoose.addEventListener("change", draw);
    draw();
    count();
    const closeModal = modal(L(`Add questions to “${bank.name}”`, `Añadir preguntas a «${bank.name}»`), box, {wide: true});
    add.addEventListener("click", () => { Banks.add(bank.id, [...chosen]); closeModal(); render(); });
  }

  function editInModal(question, banks = null, prefill = null) {
    const holder = element("div", "");
    const closeModal = modal(question ? L("Edit question", "Editar pregunta") : L("New question", "Nueva pregunta"), holder, {wide: true});
    questionEditor(holder, {question, grammar: null, banks, prefill, onDone: (q, again) => {
      closeModal();
      render();
      if (q) toast("✓ " + L("Question saved", "Pregunta guardada"), [], 2000);
      // Another one like it: same type, grammar, source, reading text and tags.
      if (again) editInModal(null, Banks.of(q.id).map(b => b.id), {type: q.type, grammar: q.grammar || "", expression: q.expression || "", levels: q.levels || [],
                                                                  source: q.source || "", entry: q.entry || "", passage: q.passage || "", material: q.material || "", tags: q.tags || []});
    }});
  }

  function exportMenu(list, bank = null) {
    const menu = element("details", "bank-export");
    menu.append(element("summary", "quiz-secondary", "⤓ " + L("Export", "Exportar") + " ▾"));
    const items = element("div", "bank-export-menu");
    for (const [format, label] of [["json", L("JSON (to share or import)", "JSON (para compartir o importar)")],
                                   ["csv", L("CSV (spreadsheet)", "CSV (hoja de cálculo)")], ["anki", L("Anki (text, tab-separated)", "Anki (texto separado por tabulaciones)")]]) {
      const node = btn("ask-item", label);
      node.addEventListener("click", () => { menu.open = false; exportQuestions(list(), format, bank); });
      items.append(node);
    }
    menu.append(items);
    return menu;
  }
  const fileName = text => String(text || "").replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "questions";
  async function exportQuestions(list, format, bank = null) {
    if (!list.length) return toast(L("Nothing to export.", "No hay nada que exportar."), [], 2500);
    const base = bank ? `shiori-${fileName(bank.name)}` : "shiori-questions";
    if (format === "json") {
      const images = {};
      const materials = Object.fromEntries([...new Set(list.map(q => q.material).filter(Boolean))].map(id => [id, Materials.get(id)]).filter(([, m]) => m));
      const text = JSON.stringify([list, materials]).replace(/\\"/g, '"');
      for (const {ref} of Images.refs(text)) {
        if (!ref.startsWith("img:") || images[ref.slice(4)]) continue;
        try { const data = await Images.dataUrl(ref); if (data) images[ref.slice(4)] = data; } catch { /* ignore */ }
      }
      const data = {app: "shiori-questions", v: 2, questions: list, images};
      if (Object.keys(materials).length) data.materials = materials;
      if (bank) data.bank = {name: bank.name, description: bank.description || "", color: bank.color, items: list.map(q => q.id)};
      saveFile(`${base}-${today()}.json`, "application/json", JSON.stringify(data, null, 1));
      return;
    }
    const cell = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
    if (format === "csv") {
      const lines = [["id", "type", "grammar", "source", "banks", "prompt", "answer", "explanation"].join(",")];
      for (const q of list) {
        lines.push([q.id, q.type, q.expression, whereText(q), Banks.of(q.id).map(b => b.name).join("; "), q.type === "cloze" ? q.text : q.prompt,
                    expectedText(q), q.explanation].map(cell).join(","));
      }
      saveFile(`${base}-${today()}.csv`, "text/csv", "﻿" + lines.join("\r\n"));
      return;
    }
    const field = text => String(text || "").replace(/\t/g, " ").replace(/\r?\n/g, "<br>");
    const lines = ["#separator:tab", "#html:true", "#tags column:3"];
    for (const q of list) {
      let front = q.type === "cloze" ? q.text.replace(CLOZE, "＿＿") : q.prompt || "";
      if (q.type === "cloze" && q.prompt) front = `${q.text.replace(CLOZE, "＿＿")}<br><small>${q.prompt}</small>`;
      if (q.type === "choice") front += "<br>" + q.options.map((o, i) => `${i + 1}. ${o.text}`).join("<br>");
      if (q.type === "order") front += "<br>" + shuffle(q.chunks).join(" / ");
      if (q.type === "star") front += "<br>" + starSentence(q) + "<br>" + shuffle(q.pieces).map((p, i) => `${i + 1}. ${p}`).join("<br>");
      if (q.type === "match") front += "<br>" + q.pairs.map(p => p.left).join("<br>");
      const back = (q.type === "card" ? q.back : expectedText(q)) + (q.explanation ? `<br><br>${q.explanation}` : "");
      const tags = [...Banks.of(q.id).map(b => b.name), q.expression ? `shiori::${q.expression}` : "shiori"].map(tag => tag.replace(/\s+/g, "_")).join(" ");
      lines.push([field(front), field(back), tags].join("\t"));
    }
    saveFile(`${base}-anki-${today()}.txt`, "text/plain", lines.join("\n"));
  }
  // Adds questions from elsewhere: new ones are added, ones you have are replaced only by a newer version.
  async function mergeQuestions(list, images) {
    for (const [id, url] of Object.entries(images || {})) {
      if (/^[\w-]+$/.test(id) && /^data:(image|audio|video)\//.test(String(url))) { try { await Images.fromDataUrl(id, url); } catch { /* ignore */ } }
    }
    let added = 0, updated = 0;
    const ids = [];
    for (const q of list) {
      if (!q || typeof q !== "object" || !TYPES[q.type]) continue;
      delete q.stats;
      // Tags are a list of words (an old format had something else there).
      if (q.tags !== undefined) { q.tags = Array.isArray(q.tags) ? q.tags.filter(tag => typeof tag === "string" && tag.trim()) : []; if (!q.tags.length) delete q.tags; }
      const mine = q.id && Questions.get(q.id);
      if (!mine) { q.id ||= newId(); Questions.data.questions[q.id] = q; added++; }
      else if ((q.updated || 0) > (mine.updated || 0)) { Questions.data.questions[q.id] = q; updated++; }
      ids.push(q.id);
    }
    Questions.save();
    await MovedKeys.run();
    return {added, updated, ids};
  }
  // A bank name nobody uses yet: "Name", else "Name (2)", "Name (3)"…
  function freeBankName(wanted) {
    const names = new Set(Banks.all().map(b => b.name));
    const base = String(wanted).slice(0, 80);
    let name = base;
    for (let n = 2; names.has(name); n++) name = `${base.slice(0, 74)} (${n})`;
    return name;
  }
  async function importQuestions(data) {
    if (data && data.app === "shiori") { await Transfer.importData(data); render(); return; }
    if (data && data.app === "shiori-exam") { sharedExamPreview(data); return; }
    const list = Array.isArray(data && data.questions) ? data.questions : data && typeof data.questions === "object" ? Object.values(data.questions) : null;
    if (!list) throw new Error("format");
    const {added, updated, ids} = await mergeQuestions(list, data.images);
    let where = "";
    if (data.bank && ids.length) {
      const name = freeBankName(data.bank.name || L("Imported bank", "Banco importado"));
      const bank = Banks.create(name, String(data.bank.description || ""), BANK_COLORS.includes(data.bank.color) ? data.bank.color : "");
      const order = Array.isArray(data.bank.items) ? data.bank.items.filter(id => ids.includes(id)) : ids;
      Banks.add(bank.id, [...order, ...ids.filter(id => !order.includes(id))]);
      where = L(` into the new bank “${name}”`, ` en el nuevo banco «${name}»`);
      location.hash = "bank/" + bank.id;
    }
    toast(L(`Imported${where}: ${added} new, ${updated} updated.`, `Importadas${where}: ${added} nuevas, ${updated} actualizadas.`), [], 5000);
    render();
  }

  // Exams: chosen banks, a number of questions, a clock; kept as templates to take again.
  let examDraft = Object.assign(defaultExam(), Store.get("bees-exam-draft", {}) || {});
  // With many banks the exam form shows a dozen (and the chosen ones), with a search.
  const examBanks = {query: "", all: false};
  function drawExams() {
    const draft = examDraft;
    draft.banks = (draft.banks || []).filter(id => Banks.get(id));
    const saveDraft = () => Store.set("bees-exam-draft", draft, true);
    const form = element("form", "exam-form");
    form.noValidate = true;
    const row = (label, ...controls) => { const box = element("div", "exam-row"); box.append(element("span", "qe-label", label), ...controls); return box; };
    const chips = (values, chosen, label, style) => {
      const box = element("div", "exam-chips");
      for (const value of values) {
        const node = btn("exam-chip", label(value));
        if (style) style(node, value);
        node.setAttribute("aria-pressed", String(chosen.includes(value)));
        // Changed in place, not by drawing the page again: nothing moves under the pointer.
        node.addEventListener("click", () => {
          const at = chosen.indexOf(value);
          at < 0 ? chosen.push(value) : chosen.splice(at, 1);
          node.setAttribute("aria-pressed", String(at < 0));
          saveDraft();
          update();
        });
        box.append(node);
      }
      return box;
    };
    const name = element("input", "qe-input");
    name.value = draft.name;
    name.placeholder = L("e.g. N3 mock exam", "p. ej. Simulacro N3");
    name.addEventListener("input", () => { draft.name = name.value; saveDraft(); });
    form.append(row(L("Name", "Nombre"), name));
    const banks = Banks.all();
    const bankChips = banks.length
      ? chips(banks.map(b => b.id), draft.banks, id => `${Banks.get(id).name} (${Banks.ids(Banks.get(id)).length})`, (node, id) => { node.classList.add("bank-tinted"); node.style.setProperty("--bank", Banks.get(id).color); })
      : element("span", "qe-help", L("No banks yet: the exam uses all your questions.", "Aún no hay bancos: el examen usa todas tus preguntas."));
    const bankBox = element("div", "exam-banks");
    if (banks.length > 12) {
      const search = element("input", "qe-input exam-bank-search");
      search.type = "search";
      search.placeholder = L(`Search your ${banks.length} banks…`, `Buscar en tus ${banks.length} bancos…`);
      search.value = examBanks.query;
      const more = btn("notes-link exam-banks-more", "");
      const apply = () => {
        examBanks.query = search.value;
        const needle = fold(search.value.trim());
        let hidden = 0;
        bankChips.querySelectorAll(".exam-chip").forEach((node, k) => {
          const id = banks[k].id;
          const show = draft.banks.includes(id) || (needle ? fold(banks[k].name || "").includes(needle) : (examBanks.all || k < 12));
          node.hidden = !show;
          hidden += !show;
        });
        more.hidden = !!needle || (!examBanks.all && !hidden);
        more.textContent = examBanks.all ? L("Show fewer", "Mostrar menos") : L(`Show all ${banks.length}`, `Ver los ${banks.length}`);
      };
      more.addEventListener("click", () => { examBanks.all = !examBanks.all; apply(); });
      search.addEventListener("input", apply);
      bankBox.append(search, bankChips, more);
      setTimeout(apply, 0);
    } else bankBox.append(bankChips);
    const bankHelp = element("span", "qe-help");
    form.append(row(L("Banks", "Bancos"), bankBox, bankHelp));
    if (examOldToFilter(draft)) saveDraft();
    // Groups of banks: all their banks, also those that join later.
    const groupList = Banks.groups();
    draft.groups = (draft.groups || []).filter(id => Banks.group(id));
    if (groupList.length) {
      const pickGroups = chips(groupList.map(g => g.id), draft.groups, id => { const g = Banks.group(id); return `▣ ${g.name || L("Untitled group", "Grupo sin nombre")} (${Banks.groupBanks(g).length} ${L("banks", "bancos")})`; },
                               (node, id) => { node.classList.add("bank-tinted"); node.style.setProperty("--bank", Banks.group(id).color); });
      pickGroups.classList.add("exam-groups");
      form.append(row(L("Groups of banks", "Grupos de bancos"), pickGroups));
    }
    // One of "My filters".
    const savedFilters = SavedFilters.all("questions");
    draft.saved = filterIds(draft.saved).filter(id => SavedFilters.get(id).kind === "questions");
    if (!savedFilters.length) {
      const link = element("a", "notes-link", L("Make one on the Filters page →", "Crear uno en la página Filtros →"));
      link.href = filtersUrl("questions") || "#";
      form.append(row(L("My filter", "Mi filtro"), element("span", "qe-help", L("None yet: the exam takes from all the questions of its banks.", "Aún no hay ninguno: el examen toma de todas las preguntas de sus bancos.")), link));
    } else {
      const pick = chips(savedFilters.map(f => f.id), draft.saved, id => "★ " + SavedFilters.get(id).name);
      pick.classList.add("exam-saved");
      form.append(row(L("My filters", "Mis filtros"), pick, element("span", "qe-help", L("Optional, one or several: those about the same thing (two levels) add up; different ones (a level and a result) must all hold.",
                                                                                         "Opcional, uno o varios: los que miran lo mismo (dos niveles) se suman; los distintos (un nivel y un resultado) se tienen que cumplir todos."))));
    }
    let available = examPool(draft).length;
    const count = element("input", "qe-input exam-number");
    count.type = "number";
    count.min = "1";
    count.max = "500";
    count.value = String(draft.count);
    const note = () => L(`${available} available · the exam takes ${Math.min(available, draft.count)}`, `${available} disponibles · el examen toma ${Math.min(available, draft.count)}`);
    const availableText = element("span", "qe-help", note());
    count.addEventListener("input", () => { draft.count = Math.max(1, Number(count.value) || 1); saveDraft(); availableText.textContent = note(); });
    form.append(row(L("How many", "Cuántas"), count, availableText));
    const modes = element("div", "exam-chips");
    const modeButtons = [];
    for (const [value, label] of [["exam", L("Exam: corrected when you hand it in, with a clock and a pass mark; you can leave it and continue later", "Examen: se corrige al entregarlo, con reloj y nota mínima; puedes dejarlo y continuarlo después")],
                                  ["practice", L("Practice: corrected after each question, no clock; the ones you miss come back at the end", "Práctica: se corrige en cada pregunta, sin reloj; las que fallas vuelven al final")]]) {
      const node = btn("exam-chip", label);
      node.value = value;
      node.addEventListener("click", () => { draft.mode = value; saveDraft(); update(); });
      modes.append(node);
      modeButtons.push(node);
    }
    form.append(row(L("Mode", "Modo"), modes));
    const select = (value, options, onChange) => {
      const node = element("select", "qe-input");
      for (const [v, label] of options) node.append(Object.assign(element("option", "", label), {value: v}));
      node.value = value;
      node.addEventListener("change", () => { onChange(node.value); saveDraft(); });
      return node;
    };
    // Time and pass mark: only for an exam (hidden, not removed, for a practice).
    const timeRow = row(L("Time", "Tiempo"), select(String(draft.minutes), [["0", L("No limit", "Sin límite")], ...[5, 10, 15, 20, 30, 45, 60, 90, 120].map(m => [String(m), `${m} min`])],
      v => { draft.minutes = Number(v); }));
    const passing = element("input", "qe-input exam-number");
    passing.type = "number";
    passing.min = "0";
    passing.max = "100";
    passing.value = String(draft.passing);
    passing.addEventListener("input", () => { draft.passing = Math.max(0, Math.min(100, Number(passing.value) || 0)); saveDraft(); });
    const passRow = row(L("Pass mark", "Nota para aprobar"), passing, element("span", "qe-help", L("% (0: none)", "% (0: ninguna)")));
    form.append(timeRow, passRow);
    const shuffleBox = element("label", "qe-check");
    const shuffleInput = element("input");
    shuffleInput.type = "checkbox";
    shuffleInput.checked = !!draft.shuffle;
    shuffleInput.addEventListener("change", () => { draft.shuffle = shuffleInput.checked; saveDraft(); });
    shuffleBox.append(shuffleInput, element("span", "", L("Shuffle the questions (otherwise, in the banks' order)", "Barajar las preguntas (si no, en el orden de los bancos)")));
    form.append(row("", shuffleBox));
    const foot = element("div", "qe-foot");
    const start = element("button", "quiz-primary", "▶ " + L("Start", "Empezar"));
    start.type = "submit";
    start.disabled = !available;
    const keep = btn("quiz-secondary", "☆ " + L("Save as a template", "Guardar como plantilla"));
    const reset = btn("notes-link", L("Reset the form", "Restablecer el formulario"));
    reset.addEventListener("click", () => { examDraft = defaultExam(); Store.set("bees-exam-draft", examDraft, true); render(); });
    keep.addEventListener("click", () => {
      // A loaded template is updated, unless it was given a new name (then it is a new one).
      const old = draft.template && Exams.data.exams[draft.template];
      const id = old && (!draft.name || draft.name === old.name) ? draft.template : newId();
      const {template, ...config} = draft;
      Exams.data.exams[id] = Object.assign(Exams.data.exams[id] || {created: Date.now()}, {id, config: JSON.parse(JSON.stringify(config)), name: config.name || L("Exam", "Examen")});
      draft.template = id;
      Exams.save();
      saveDraft();
      toast("✓ " + L("Template saved", "Plantilla guardada"), [], 2000);
      render();
    });
    foot.append(start, keep, element("span", "qe-spacer"), reset);
    form.append(foot);
    // What depends on the choices: the counts, the mode's rows and whether it can start.
    function update() {
      available = examPool(draft).length;
      availableText.textContent = note();
      start.disabled = !available;
      bankHelp.textContent = draft.banks.length || (draft.groups || []).length ? (draft.groups || []).length && !draft.banks.length ? L("Only the groups' banks.", "Solo los bancos de los grupos.") : L(`${draft.banks.length} chosen`, `${draft.banks.length} elegido${draft.banks.length === 1 ? "" : "s"}`) : L("None chosen: all your questions.", "Ninguno elegido: todas tus preguntas.");

      for (const node of modeButtons) node.setAttribute("aria-pressed", String(draft.mode === node.value));
      timeRow.hidden = passRow.hidden = draft.mode !== "exam";
    }
    update();
    form.addEventListener("submit", event => { event.preventDefault(); if (available) startExam(draft, draft.template || null); });
    const editing = !!(draft.template && Exams.data.exams[draft.template]);
    const formSection = section(editing ? L("Edit the exam", "Editar el examen") : L("Build an exam", "Crear un examen"), form);
    // Templates.
    const templates = Object.values(Exams.data.exams).sort((a, b) => (b.last || b.created || 0) - (a.last || a.created || 0));
    const list = element("div", "exam-list");
    for (const exam of templates) {
      const c = Object.assign(defaultExam(), exam.config);
      const card = element("div", "exam-card");
      card.append(element("h3", "", exam.name));
      const bankNames = [...(c.groups || []).map(id => Banks.group(id)).filter(Boolean).map(g => "▣ " + g.name), ...(c.banks || []).map(id => Banks.get(id)).filter(Boolean).map(b => b.name)];
      const parts = [bankNames.join(", ") || L("all questions", "todas las preguntas"), filterIds(c.saved).map(id => "★ " + SavedFilters.get(id).name).join(" + "),
                     c.levels.join(" "), (c.tags || []).map(tag => "#" + tag).join(" "), `${c.count} ${L("questions", "preguntas")}`,
                     c.mode === "exam" ? (c.minutes ? `${c.minutes} min` : L("no limit", "sin límite")) : L("practice", "práctica")].filter(Boolean);
      card.append(element("p", "exam-meta", parts.join(" · ")));
      if (exam.lastAt) {
        const mark = exam.lastPassed === true ? " ✓" : exam.lastPassed === false ? " ✗" : "";
        card.append(element("p", "exam-meta exam-last", L(`Last taken ${when(exam.lastAt)}: ${exam.lastScore} %${mark}` + (exam.taken > 1 ? ` · taken ${exam.taken} times` : ""),
                                                          `Último intento ${when(exam.lastAt)}: ${exam.lastScore} %${mark}` + (exam.taken > 1 ? ` · ${exam.taken} veces` : ""))));
      }
      const actions = element("div", "exam-actions");
      const go = btn("quiz-primary", "▶ " + L("Start", "Empezar"));
      go.disabled = !examPool(c).length;
      go.addEventListener("click", () => startExam(c, exam.id));
      const edit = btn("quiz-secondary", "✎", L("Load into the form", "Cargar en el formulario"), true);
      edit.addEventListener("click", () => { examDraft = Object.assign(defaultExam(), JSON.parse(JSON.stringify(c)), {template: exam.id}); Store.set("bees-exam-draft", examDraft, true); render(); scrollTo({top: 0, behavior: "smooth"}); });
      const remove = btn("quiz-secondary danger", "🗑", L("Delete template", "Eliminar plantilla"), true);
      remove.addEventListener("click", () => {
        const kept = Exams.data.exams[exam.id];
        delete Exams.data.exams[exam.id]; Exams.save(); render();
        toast(L("Template deleted.", "Plantilla eliminada."),
              [[L("Undo", "Deshacer"), () => { Exams.data.exams[exam.id] = kept; Exams.save(); render(); }]], 9000);
      });
      const share = btn("quiz-secondary", "🔗", L("Share this exam", "Compartir este examen"), true);
      share.disabled = !examPool(c).length;
      share.addEventListener("click", () => shareExam(exam));
      actions.append(go, edit, share, remove);
      card.append(actions);
      list.append(card);
    }
    if (!templates.length) list.append(element("p", "notes-none", L("Save an exam as a template to take it again later.", "Guarda un examen como plantilla para repetirlo más tarde.")));
    const tools = element("div", "p-history-tools");
    tools.append(element("span", "qe-help", L("Shared with you? Open the link, or import the file.", "¿Te han compartido un examen? Abre el enlace o importa el archivo.")),
                 element("span", "qe-spacer"), dataBar({
      exports: () => [[L("All your exams, with their banks and questions", "Todos tus exámenes, con sus bancos y preguntas") + ` (${templates.length})`, () => {
        const banks = [...new Set(templates.flatMap(exam => exam.config.banks || []))];
        return {exams: true, banks, questions: [...new Set(templates.flatMap(exam => examPool(exam.config).map(q => q.id)))]};
      }, L("exams", "exámenes")]],
      deletes: () => [[L("All your exam templates", "Todas tus plantillas de examen"), templates.length,
                       () => { Exams.data.exams = {}; Exams.save(); }, L("Exam templates deleted.", "Plantillas eliminadas.")]],
    }));
    const yours = section(L("Your exams", "Tus exámenes"), tools, list);
    // With exams kept, they come first and the form waits behind "＋ New exam".
    if (!templates.length || editing) { view.append(formSection, yours); return; }
    const newExam = element("details", "exam-build");
    newExam.open = examBuildOpen;
    newExam.append(element("summary", "quiz-primary exam-build-toggle", "＋ " + L("New exam", "Nuevo examen")), formSection);
    newExam.addEventListener("toggle", () => { examBuildOpen = newExam.open; });
    view.append(newExam, yours);
  }

  // Sharing an exam: the questions it draws from travel with it, in a link or in a file. The link
  // carries them compressed after the "#", which the browser never sends to the server. Opening it
  // shows what it is; adding it creates a bank with its questions and a template in Exams.
  const SHARE_PREFIX = "exam=";
  const LINK_WARN = 8000, LINK_MAX = 400000;
  async function packText(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function unpackText(code) {
    const binary = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    const stream = new Blob([Uint8Array.from(binary, c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(stream).text();
  }
  function examPackage(exam) {
    const full = Object.assign(defaultExam(), exam.config);
    const {banks, name, ...config} = full;  // the banks are yours; the questions go instead
    const questions = examPool(full).map(({stats, ...q}) => q);
    return {app: "shiori-exam", v: 1, name: exam.name, config, questions};
  }
  async function shareExam(exam) {
    const pack = examPackage(exam);
    if (!pack.questions.length) { toast(L("This exam has no questions to share.", "Este examen no tiene preguntas que compartir."), [], 3000); return; }
    const text = JSON.stringify(pack);
    const ownImages = [...new Set(Images.refs(text.replace(/\\"/g, '"')).map(r => r.ref).filter(ref => ref.startsWith("img:")))];
    let link = "";
    try { link = `${location.origin}${location.pathname}#${SHARE_PREFIX}${await packText(text)}`; } catch { /* an old browser: the file still works */ }
    const box = element("div", "share-exam");
    box.append(element("p", "", L(`The exam carries its ${questionCount(pack.questions.length)}, from which each attempt draws. Whoever opens it sees what it contains and can add it as their own bank and exam; nothing of theirs is replaced.`,
                                  `El examen lleva consigo sus ${questionCount(pack.questions.length)}, de las que sale cada intento. Quien lo abra ve lo que contiene y puede añadirlo como banco y examen propios; no se reemplaza nada suyo.`)));
    if (link && link.length <= LINK_MAX) {
      const field = element("input", "qe-input share-link");
      field.readOnly = true;
      field.value = link;
      field.addEventListener("focus", () => field.select());
      const row = element("div", "share-row");
      const copy = btn("quiz-primary", "⧉ " + L("Copy link", "Copiar enlace"));
      copy.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(link); toast("✓ " + L("Link copied", "Enlace copiado"), [], 2000); }
        catch { field.focus(); field.select(); toast(L("Copy it with Ctrl+C.", "Cópialo con Ctrl+C."), [], 3000); }
      });
      row.append(field, copy);
      if (navigator.share) {
        const send = btn("quiz-secondary", "↗ " + L("Send…", "Enviar…"));
        send.addEventListener("click", () => navigator.share({title: exam.name, url: link}).catch(() => {}));
        row.append(send);
      }
      box.append(element("h3", "", L("Link", "Enlace")), row);
      if (link.length > LINK_WARN) {
        box.append(element("p", "qe-help", L(`A long link (${link.length.toLocaleString("en")} characters): some messaging apps cut links this long. If it arrives incomplete, send the file instead.`,
                                             `Enlace largo (${link.length.toLocaleString("es")} caracteres): algunas aplicaciones de mensajería cortan enlaces así de largos. Si llega incompleto, envía el archivo.`)));
      }
    } else {
      box.append(element("p", "qe-help", L("This exam is too large for a link; send the file.", "Este examen es demasiado grande para un enlace; envía el archivo.")));
    }
    if (ownImages.length) {
      box.append(element("p", "qe-help", L("Pictures you added yourself only travel in the file, not in the link.", "Las imágenes que añadiste tú solo viajan en el archivo, no en el enlace.")));
    }
    const file = btn("quiz-secondary", "⤓ " + L("Download as a file", "Descargar como archivo"));
    file.addEventListener("click", async () => {
      const images = {};
      for (const ref of ownImages) { try { const data = await Images.dataUrl(ref); if (data) images[ref.slice(4)] = data; } catch { /* ignore */ } }
      saveFile(`shiori-exam-${fileName(exam.name)}.json`, "application/json", JSON.stringify(Object.assign({}, pack, {images}), null, 1));
    });
    box.append(element("h3", "", L("File", "Archivo")), file,
               element("p", "qe-help", L("It is opened with ⇅ Data › Import, in Practice → Exams.", "Se abre con ⇅ Datos › Importar, en Práctica → Exámenes.")));
    modal(L("Share", "Compartir") + ": " + exam.name, box);
  }
  // What a shared exam contains, before adding it.
  function sharedExamPreview(pack) {
    const questions = (Array.isArray(pack && pack.questions) ? pack.questions : []).filter(q => q && typeof q === "object" && TYPES[q.type]);
    if (!questions.length) throw new Error("format");
    const raw = pack.config && typeof pack.config === "object" ? pack.config : {};
    const number = (value, low, high, fallback) => Number.isFinite(+value) ? Math.min(high, Math.max(low, Math.round(+value))) : fallback;
    const strings = value => Array.isArray(value) ? value.filter(v => typeof v === "string").slice(0, 20) : [];
    const name = String(pack.name || L("Shared exam", "Examen compartido")).trim().slice(0, 80) || L("Shared exam", "Examen compartido");
    const config = Object.assign(defaultExam(), {
      name, banks: [], levels: strings(raw.levels), types: strings(raw.types).filter(type => TYPES[type]), tags: strings(raw.tags),
      count: number(raw.count, 1, 500, 20), minutes: number(raw.minutes, 0, 600, 15), passing: number(raw.passing, 0, 100, 70),
      mode: raw.mode === "practice" ? "practice" : "exam", shuffle: raw.shuffle !== false,
    });
    const box = element("div", "share-exam");
    const parts = [`${Math.min(config.count, questions.length)} ${L("questions per attempt", "preguntas por intento")}`,
                   config.mode === "exam" ? (config.minutes ? `⏱ ${config.minutes} min` : L("no time limit", "sin límite de tiempo")) : L("practice", "práctica"),
                   config.mode === "exam" && config.passing ? `${L("pass mark", "aprobado con")} ${config.passing} %` : "", config.levels.join(" ")].filter(Boolean);
    box.append(element("p", "exam-meta", parts.join(" · ")));
    box.append(element("p", "", L(`Adding it creates the bank “${freeBankName(name)}” with its ${questionCount(questions.length)} and the exam in Exams. Nothing of yours is replaced.`,
                                  `Al añadirlo se crea el banco «${freeBankName(name)}» con sus ${questionCount(questions.length)} y el examen en Exámenes. No se reemplaza nada tuyo.`)));
    const list = element("ol", "share-preview");
    for (const q of questions.slice(0, 5)) list.append(element("li", "", promptText(q)));
    if (questions.length > 5) list.append(element("li", "share-more", L(`… and ${questions.length - 5} more`, `… y ${questions.length - 5} más`)));
    box.append(list);
    const foot = element("div", "qe-foot");
    const start = btn("quiz-primary", "▶ " + L("Add and start", "Añadir y empezar"));
    const keep = btn("quiz-secondary", "☆ " + L("Add to my exams", "Añadir a mis exámenes"));
    const cancel = btn("notes-link", L("Cancel", "Cancelar"));
    foot.append(start, keep, element("span", "qe-spacer"), cancel);
    box.append(foot);
    const close = modal(L("Shared exam", "Examen compartido") + ": " + name, box, {wide: true});
    cancel.addEventListener("click", close);
    const add = async () => {
      // Shared questions keep their own ids, so adding the same exam twice does not duplicate them.
      const {ids} = await mergeQuestions(questions, pack.images && typeof pack.images === "object" ? pack.images : {});
      const bank = Banks.create(freeBankName(name), L("Shared exam", "Examen compartido"), "");
      Banks.add(bank.id, ids);
      const id = newId();
      Exams.data.exams[id] = {id, created: Date.now(), name, config: Object.assign({}, config, {banks: [bank.id]})};
      Exams.save();
      close();
      if (location.hash !== "#exams") location.hash = "exams"; else render();
      toast("✓ " + L(`Added: the bank “${bank.name}” and the exam “${name}”.`, `Añadido: el banco «${bank.name}» y el examen «${name}».`), [], 4000);
      return Exams.data.exams[id];
    };
    start.addEventListener("click", async () => { const exam = await add(); startExam(Object.assign(defaultExam(), exam.config), exam.id); });
    keep.addEventListener("click", () => add());
  }
  async function openSharedLink() {
    if (!location.hash.startsWith("#" + SHARE_PREFIX)) return false;
    const code = location.hash.slice(1 + SHARE_PREFIX.length);
    // The address goes back to Exams, so reloading or going back does not open it again.
    history.replaceState(null, "", location.pathname + location.search + "#exams");
    render();
    try { sharedExamPreview(JSON.parse(await unpackText(code))); }
    catch { toast(L("This exam link is incomplete or damaged.", "Este enlace de examen está incompleto o dañado."), [], 6000); }
    return true;
  }

  if (location.hash.startsWith("#" + SHARE_PREFIX)) openSharedLink(); else render();
  // A question chosen in the quick search (Ctrl+K) opens in the editor.
  let wanted = null;
  try { wanted = sessionStorage.getItem("bees-open-question"); sessionStorage.removeItem("bees-open-question"); } catch { /* ignore */ }
  if (wanted && Questions.get(wanted)) editInModal(Questions.get(wanted));
}

// --- quick search (Ctrl+K, or ⌕ in the header) -----------------------------------------------
// Grammar points, your notes, banks, questions and the site's pages, from anywhere.
(function quickSearch() {
  const header = document.querySelector(".site-header nav .theme-toggle");
  if (header) {
    const opener = btn("search-nav", "⌕", L("Search everything — Ctrl+K", "Buscar en todo — Ctrl+K"), true);
    header.before(opener);
    opener.addEventListener("click", () => show());
  }
  addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") { event.preventDefault(); show(); }
  });
  const sourcesUrl = `${root}${spanish ? "es/" : ""}sources/`;
  const pages = () => [
    [L("The library", "La biblioteca"), `${root}${edition}#library`], [L("Notes", "Notas"), `${root}${edition}notes/`],
    [L("Practice · banks", "Práctica · bancos"), `${root}${edition}practice/#banks`], [L("Practice · all questions", "Práctica · todas las preguntas"), `${root}${edition}practice/#questions`],
    [L("Practice · materials", "Práctica · materiales"), `${root}${edition}practice/#materials`], [L("Practice · formats", "Práctica · formatos"), `${root}${edition}practice/#formats`],
    [L("Practice · exams", "Práctica · exámenes"), `${root}${edition}practice/#exams`],
    [L("Filters", "Filtros"), `${root}${edition}filters/`],
    [L("Sources", "Fuentes"), sourcesUrl], [L("Help", "Ayuda"), `${root}${edition}help/`],
  ].map(([label, href]) => ({kind: L("Page", "Página"), label, href}));
  let open = false;
  async function show() {
    if (open || document.querySelector(".runner")) return;
    open = true;
    const box = element("div", "qs");
    const input = element("input", "qe-input qs-input");
    input.type = "search";
    input.placeholder = L("A grammar point, a note, a bank, a question…", "Una gramática, una nota, un banco, una pregunta…");
    input.setAttribute("aria-label", input.placeholder);
    const list = element("div", "qs-results");
    list.setAttribute("role", "listbox");
    box.append(input, list, element("p", "qs-hint", L("↑↓ move · Enter opens · Esc closes", "↑↓ para moverte · Intro abre · Esc cierra")));
    const close = modal(L("Go to…", "Ir a…"), box, {wide: true, onClose: () => { open = false; }});
    let records = [];
    let items = [], at = 0, found = [];
    const go = item => {
      close();
      // "Next grammar" on its page goes through these results.
      if (item.key && found.includes(item.key)) Trail.set(found, L(`Search “${input.value.trim()}”`, `Búsqueda «${input.value.trim()}»`), item.key);
      if (item.question) { try { sessionStorage.setItem("bees-open-question", item.question); } catch { /* ignore */ } }
      if (item.question && document.querySelector("#practice")) { location.hash = "questions"; location.reload(); return; }
      location.href = item.href;
    };
    const draw = () => {
      const words = fold(input.value).split(" ").filter(Boolean);
      const has = text => words.every(word => fold(text || "").includes(word));
      items = [];
      if (!words.length) {
        const last = Store.get("bees-last-visit");
        if (last && last.key) items.push({kind: L("Last visited", "Última visita"), label: last.expression, ja: true, href: grammarUrl(last.key)});
        for (const [key, i] of Object.entries(Study.data.grammars).sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0)).slice(0, 4)) {
          if (!last || key !== last.key) items.push({kind: L("Your notes", "Tus notas"), label: i.expression || key, ja: true, href: grammarUrl(key)});
        }
        items.push(...pages());
      } else {
        const query = fold(input.value);
        // A form equal to what you typed first, then forms that start with it or hold it, then the rest.
        const score = r => {
          const forms = [r.expression, ...(r.forms || [])].map(fold);
          return forms[0] === query ? -1 : forms.includes(query) ? 0 : forms.some(f => f.startsWith(query)) ? 1 : forms.some(f => f.includes(query)) ? 2 : 3;
        };
        const matches = records.filter(r => has(`${r.terms} ${r.title || ""}`)).map(r => [score(r), r])
          .sort((a, b) => a[0] - b[0] || a[1].expression.length - b[1].expression.length).map(([, r]) => r);
        found = matches.map(r => r.key);
        for (const r of matches.slice(0, 7)) items.push({kind: L("Grammar", "Gramática"), label: r.expression, ja: true, key: r.key, detail: (r.levels || []).join(" ") + " · " + (r.title || r.summary || "").slice(0, 70), href: grammarUrl(r.key)});
        for (const [key, i] of Object.entries(Study.data.grammars)) {
          const text = [i.summary, ...Object.values(i.sources || {}).map(s => s.note || "")].join(" ");
          if (has([i.expression, text].join(" ")) && has(text)) items.push({kind: L("Your notes", "Tus notas"), label: i.expression || key, ja: true, detail: plain(i.summary).slice(0, 80), href: grammarUrl(key)});
        }
        for (const [id, entry] of Object.entries(Study.data.entries)) if (has([entry.title, entry.label, entry.note].join(" ")) && has(`${entry.title} ${entry.note}`)) {
          items.push({kind: L("Your notes", "Tus notas"), label: `${entry.title} · ${entry.label}`, detail: plain(entry.note).replace(/\s+/g, " ").slice(0, 80), href: Study.entryHref(id, entry, true)});
        }
        for (const bank of Banks.all()) if (has(`${bank.name} ${bank.description || ""}`)) {
          items.push({kind: L("Bank", "Banco"), label: bank.name, detail: questionCountText(Banks.ids(bank).length), href: `${root}${edition}practice/#bank/${encodeURIComponent(bank.id)}`});
        }
        for (const q of Questions.all().filter(q => has(searchText(q))).slice(0, 8)) {
          items.push({kind: L("Question", "Pregunta"), label: promptText(q).slice(0, 90), detail: [q.expression, whereText(q)].filter(Boolean).join(" · "),
                      question: q.id, href: `${root}${edition}practice/#questions`});
        }
        items.push(...pages().filter(page => has(page.label)));
      }
      at = Math.min(at, Math.max(0, items.length - 1));
      list.replaceChildren();
      if (!items.length) list.append(element("p", "qe-help", L("Nothing found.", "No se encontró nada.")));
      items.forEach((item, index) => {
        const row = element("a", "qs-item" + (index === at ? " on" : ""));
        row.href = item.href;
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", String(index === at));
        const name = element("strong", "", item.label);
        if (item.ja) name.lang = "ja";
        row.append(element("span", "qs-kind", item.kind), name);
        if (item.detail) row.append(element("span", "qs-detail", item.detail));
        row.addEventListener("click", event => { event.preventDefault(); go(item); });
        row.addEventListener("mousemove", () => { if (at !== index) { at = index; mark(); } });
        list.append(row);
      });
    };
    const mark = () => [...list.children].forEach((row, index) => { row.classList.toggle("on", index === at); row.setAttribute("aria-selected", String(index === at)); });
    input.addEventListener("input", () => { at = 0; draw(); });
    input.addEventListener("keydown", event => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        at = (at + (event.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(1, items.length);
        mark();
        list.children[at]?.scrollIntoView({block: "nearest"});
      } else if (event.key === "Enter" && items[at]) { event.preventDefault(); go(items[at]); }
    });
    draw();
    setTimeout(() => input.focus(), 0);
    try { records = (await loadRecords()).list; } catch { /* the library is not reachable */ }
    if (open && input.value) draw();
  }
})();
const questionCountText = n => (spanish ? `${n} pregunta${n === 1 ? "" : "s"}` : `${n} question${n === 1 ? "" : "s"}`);

// --- the home page: "Continue where you left off" -------------------------------------------------
(function continueBand() {
  const heading = document.querySelector("#library .section-heading");
  if (!heading || !document.querySelector("#grammar-results")) return;
  const band = element("div", "continue-band");
  const last = Store.get("bees-last-visit");
  if (last && last.key) {
    const part = element("span", "continue-part");
    const link = element("a", "", last.expression);
    link.lang = "ja";
    link.href = grammarUrl(last.key);
    part.append(element("span", "continue-label", L("Continue: ", "Sigue con: ")), link, element("span", "continue-when", " · " + when(last.at)));
    band.append(part);
  }
  const progress = Store.get(PROGRESS_KEY);
  if (progress && progress.items) {
    const part = element("span", "continue-part");
    const link = element("a", "", progress.title);
    link.href = `${root}${edition}practice/#exams`;
    part.append(element("span", "continue-label", "⏱ " + L("Exam in progress: ", "Examen a medias: ")), link);
    band.append(part);
  }
  const later = Object.entries(Study.data.grammars).filter(([, i]) => i.later).sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0));
  if (later.length) {
    const part = element("span", "continue-part");
    part.append(element("span", "continue-label", "🔖 " + L(`To review (${later.length}): `, `Para repasar (${later.length}): `)));
    later.slice(0, 5).forEach(([key, i], index) => {
      if (index) part.append(", ");
      const link = element("a", "", i.expression || key);
      link.lang = "ja";
      link.href = grammarUrl(key);
      part.append(link);
    });
    if (later.length > 5) {
      const all = element("a", "continue-all", " · " + L("see all", "ver todas"));
      all.href = `${root}${edition}notes/`;
      all.addEventListener("click", () => Store.set("bees-notes-view", {...(Store.get("bees-notes-view") || {}), filter: "later"}, true));
      part.append(all);
    }
    band.append(part);
  }
  if (band.children.length) heading.after(band);
})();
