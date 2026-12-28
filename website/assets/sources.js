"use strict";
// One source's explanations, in the source's order: find them, read them full screen (one by one or
// in a row), mark them studied, write your note, edit them, choose which grammar points they appear on (your edits, in this browser), and
// write, see and practise the questions tied to each one.
// Builds on site.js (Study, Edits, Questions, element, toast) and quiz.js (L, btn, modal,
// questionEditor, questionRow, startRunner, loadRecords).
(function sourceBrowser() {
  const page = document.querySelector("#source-browser");
  const data = document.querySelector("#source-entries");
  if (!page || !data) return;
  const SOURCE = page.dataset.source, LABEL = page.dataset.label;
  const ROWS = JSON.parse(data.textContent);
  const EDITION = spanish ? "es" : english ? "en" : "orig";
  const PREFIX = spanish ? "es/" : english ? "en/" : "";
  const STATE_KEY = "bees-source-filter:" + SOURCE;
  const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
  const grammarHref = slug => `${root}${PREFIX}grammar/${slug}/`;
  const pageOf = slug => Edits.data.pages[`${EDITION}:${slug}`] || null;

  // Where an explanation is shown now: the grammar points it was filed under, less the ones you
  // took it out of, plus the ones you put it on. An entry that explains no grammar point (`p`) has a
  // page of its own: its notes, edits and questions are kept there.
  function placements(row) {
    const list = row.g.map(([expression, slug, title]) => ({expression, title, slug, builtin: true, removed: !!pageOf(slug)?.removed?.[row.u]}));
    if (row.p) list.push({expression: row.p[2], slug: row.p[1], builtin: true, own: true, removed: false});
    for (const [key, edits] of Object.entries(Edits.data.pages)) {
      if (!key.startsWith(EDITION + ":") || !edits.added || !edits.added[row.u]) continue;
      const slug = key.slice(EDITION.length + 1);
      if (!list.some(place => place.slug === slug)) list.push({expression: edits.expression || slug, slug, builtin: false, removed: false});
    }
    return list;
  }
  // The name the library shows for it; its language decides the typeface.
  const nameOf = place => place.title || place.expression;
  const langOf = place => (/[\u3040-\u30ff\u3400-\u9fff]/.test(nameOf(place)) && !/[a-z]{3}/i.test(nameOf(place)) ? "ja" : "");
  const shown = row => placements(row).filter(place => !place.removed);
  const grammarOf = row => shown(row).filter(place => !place.own);
  const editedByYou = row => Object.entries(Edits.data.pages).some(([key, edits]) =>
    key.startsWith(EDITION + ":") && edits.rows && edits.rows[row.u] && !(edits.added && edits.added[row.u]));
  const movedByYou = row => placements(row).some(place => place.removed || !place.builtin);
  const studied = row => { const places = shown(row); return places.length > 0 && places.every(place => Study.get(place.slug)?.sources?.[SOURCE]?.studied); };
  // The questions tied to an explanation (on any grammar point where it appears).
  const questionsOf = row => Questions.all().filter(q => q.entry === row.u).sort((a, b) => (a.created || 0) - (b.created || 0));
  const openRows = new Set();

  // --- filters ------------------------------------------------------------------------------------
  let state = {q: "", levels: [], view: "all", sort: "source"};
  try { state = Object.assign(state, JSON.parse(sessionStorage.getItem(STATE_KEY) || "{}")); } catch { /* ignore */ }
  const save = () => { try { sessionStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* ignore */ } };
  const tools = element("div", "sb-tools");
  const search = element("input", "notes-search sb-search");
  search.type = "search";
  search.placeholder = L("Search by form, meaning or grammar point", "Buscar por forma, significado o gramática");
  search.value = state.q;
  search.addEventListener("input", () => { state.q = search.value; save(); draw(); });
  const levels = element("div", "sb-levels");
  for (const level of [...LEVELS, ""]) {
    const chip = btn("level-pick sb-level" + (level ? " level-chip " + level.toLowerCase() : ""), level || L("No level", "Sin nivel"));
    chip.setAttribute("aria-pressed", String(state.levels.includes(level)));
    chip.addEventListener("click", () => {
      const at = state.levels.indexOf(level);
      at < 0 ? state.levels.push(level) : state.levels.splice(at, 1);
      chip.setAttribute("aria-pressed", String(at < 0));
      save(); draw();
    });
    levels.append(chip);
  }
  const select = (options, value, onChange, label) => {
    const node = element("select", "bank-select");
    node.setAttribute("aria-label", label);
    for (const [key, text] of options) node.append(Object.assign(element("option", "", text), {value: key}));
    node.value = value;
    node.addEventListener("change", () => { onChange(node.value); save(); draw(); });
    return node;
  };
  const views = [["all", L("All", "Todas")], ["several", L("On several grammar points", "En varias gramáticas")],
                 ["studied", L("Studied", "Estudiadas")], ["unstudied", L("Not studied", "Sin estudiar")],
                 ["noted", L("With your notes", "Con notas tuyas")],
                 ["questions", L("With questions", "Con preguntas")], ["noquestions", L("Without questions", "Sin preguntas")],
                 ["edited", L("Edited by you", "Editadas por ti")], ["moved", L("Placed or removed by you", "Cambiadas de gramática por ti")],
                 ["nowhere", L("On no grammar point", "En ninguna gramática")]];
  const view = select(views, state.view, value => { state.view = value; }, L("Show", "Mostrar"));
  const sort = select([["source", L("Source order", "Orden de la fuente")], ["form", L("Form (A–Z)", "Forma (A–Z)")], ["level", L("Level", "Nivel")]],
                      state.sort, value => { state.sort = value; }, L("Order", "Orden"));
  const count = element("span", "sb-count");
  const reset = btn("notes-link", L("Clear filters", "Quitar filtros"));
  reset.addEventListener("click", () => {
    state = {q: "", levels: [], view: "all", sort: state.sort};
    search.value = ""; view.value = "all";
    for (const chip of levels.children) chip.setAttribute("aria-pressed", "false");
    save(); draw();
  });
  const readAll = btn("quiz-secondary sb-read-all", "▤ " + L("Show the entries in full", "Ver las entradas completas"),
                      L("The entries of this list one below another, full screen", "Las entradas de esta lista una debajo de otra, a pantalla completa"));
  readAll.addEventListener("click", () => read(ordered(ROWS.filter(matches))[0], {mode: "all"}));
  tools.append(search, levels, view, sort, count, reset, readAll);
  // Import · Export · Delete: your edits of this source and the questions tied to it.
  const ROW_IDS = new Set(ROWS.map(row => row.u));
  function sourceEdits() {
    const edits = {};
    for (const [key, page] of Object.entries(Edits.data.pages)) {
      if (!key.startsWith(EDITION + ":")) continue;
      const rows = Object.fromEntries(Object.entries(page.rows || {}).filter(([id, row]) => ROW_IDS.has(id) || row.source === SOURCE));
      const added = Object.fromEntries(Object.entries(page.added || {}).filter(([id, item]) => ROW_IDS.has(id) || item.source === SOURCE));
      const removed = Object.fromEntries(Object.entries(page.removed || {}).filter(([id]) => ROW_IDS.has(id)));
      const order = page.order && page.order[SOURCE] ? {[SOURCE]: page.order[SOURCE]} : {};
      const sources = page.sources && page.sources[SOURCE] ? {[SOURCE]: page.sources[SOURCE]} : {};
      if (![rows, added, removed, order, sources].some(part => Object.keys(part).length)) continue;
      edits[key] = {expression: page.expression, rows, added, removed, order, sources};
    }
    return edits;
  }
  const sourceQuestions = () => Questions.all().filter(q => q.source === SOURCE);
  const sourceNotes = () => Object.keys(Study.data.entries).filter(id => Study.data.entries[id].source === SOURCE);
  tools.append(Transfer.bar({
    exports: () => [[L("Your notes on this source", "Tus notas de esta fuente") + ` (${sourceNotes().length})`, () => ({entryNotes: sourceNotes()}), L("notes-", "notas-") + SOURCE],
                    [L("Your edits of this source", "Tus ediciones de esta fuente") + ` (${Object.keys(sourceEdits()).length})`, () => ({edits: sourceEdits()}), L("edits-", "ediciones-") + SOURCE],
                    [L("The questions tied to this source", "Las preguntas asociadas a esta fuente") + ` (${sourceQuestions().length})`,
                     () => ({questions: sourceQuestions().map(q => q.id)}), L("questions-", "preguntas-") + SOURCE]],
    deletes: () => [[L("Your notes on this source", "Tus notas de esta fuente"), sourceNotes().length,
                     () => { for (const id of sourceNotes()) delete Study.data.entries[id]; Study.save(); }, L("Notes deleted.", "Notas borradas.")],
                    [L("Your edits of this source, back to the original", "Tus ediciones de esta fuente, volviendo al original"), Object.keys(sourceEdits()).length, () => {
                       for (const [key, mine] of Object.entries(sourceEdits())) {
                         const page = Edits.data.pages[key];
                         for (const part of ["rows", "added", "removed", "order", "sources"]) for (const id of Object.keys(mine[part])) delete page[part][id];
                       }
                       Edits.save();
                     }, L("Your edits of this source were undone.", "Se deshicieron tus ediciones de esta fuente.")],
                    [L("The questions tied to this source", "Las preguntas asociadas a esta fuente"), sourceQuestions().length,
                     () => Questions.remove(sourceQuestions().map(q => q.id)), L("Questions deleted.", "Preguntas eliminadas.")]],
    done: () => draw(true),
    className: "sb-data",
  }));
  const list = element("ol", "sb-list");
  const more = btn("quiz-secondary sb-more", "");
  page.append(tools, list, more);

  const matches = row => {
    if (state.levels.length && !state.levels.includes(row.l || "")) return false;
    if (state.q.trim()) {
      const needle = fold(state.q.trim());
      const hay = fold([row.h, row.m, ...placements(row).flatMap(place => [place.expression, place.title || ""])].join(" "));
      if (!hay.includes(needle)) return false;
    }
    switch (state.view) {
      case "several": return grammarOf(row).length > 1;
      case "studied": return studied(row);
      case "unstudied": return !studied(row);
      case "edited": return editedByYou(row);
      case "moved": return movedByYou(row);
      case "nowhere": return !grammarOf(row).length;
      case "noted": return !!noteOf(row).trim();
      case "questions": return questionsOf(row).length > 0;
      case "noquestions": return !questionsOf(row).length;
      default: return true;
    }
  };
  const ordered = rows => {
    if (state.sort === "form") return [...rows].sort((a, b) => a.h.localeCompare(b.h, "ja"));
    if (state.sort === "level") return [...rows].sort((a, b) => (LEVELS.indexOf(a.l) + 1 || 9) - (LEVELS.indexOf(b.l) + 1 || 9) || a.n - b.n);
    return rows;
  };

  // --- the list -----------------------------------------------------------------------------------
  const STEP = 150;
  let limit = STEP;
  function draw(keep = false) {
    if (!keep) limit = STEP;
    const rows = ordered(ROWS.filter(matches));
    count.textContent = rows.length === ROWS.length ? L(`${ROWS.length} explanations`, `${ROWS.length} explicaciones`)
                                                    : L(`${rows.length} of ${ROWS.length}`, `${rows.length} de ${ROWS.length}`);
    const ids = new Set(ROWS.map(row => row.u));
    const asked = Questions.all().filter(q => q.entry && ids.has(q.entry)).length;
    if (asked) count.textContent += " · " + L(`${asked} question${asked === 1 ? "" : "s"}`, `${asked} pregunta${asked === 1 ? "" : "s"}`);
    reset.hidden = !state.q && !state.levels.length && state.view === "all";
    list.replaceChildren(...rows.slice(0, limit).map(item));
    if (!rows.length) list.append(element("li", "notes-none", L("Nothing matches these filters.", "Nada coincide con estos filtros.")));
    more.hidden = rows.length <= limit;
    readAll.disabled = !rows.length;
    for (const card of cards) card.refresh();
    more.textContent = L(`Show ${Math.min(STEP, rows.length - limit)} more`, `Mostrar ${Math.min(STEP, rows.length - limit)} más`);
  }
  more.addEventListener("click", () => { limit += STEP; draw(true); });

  // Where an entry appears, and the ways to change it.
  function whereLine(row) {
    const places = placements(row);
    const where = element("div", "sb-where");
    where.append(element("span", "sb-where-label", L("On:", "En:")));
    for (const place of places.filter(place => !place.own)) {
      const chip = element("span", "sb-place" + (place.removed ? " removed" : "") + (place.builtin ? "" : " yours"));
      const link = element("a", "", nameOf(place));
      link.lang = langOf(place);
      link.href = grammarHref(place.slug) + "#row=" + encodeURIComponent(row.u);
      chip.append(link);
      if (place.removed) {
        chip.title = L("You took it out of this grammar point", "La quitaste de esta gramática");
        chip.append(btn("sb-place-tool", "↺", L("Show it here again", "Volver a mostrarla aquí"), true));
        chip.lastChild.addEventListener("click", () => { restore(row, place); });
      } else {
        if (!place.builtin) chip.title = L("You put it here", "La añadiste tú aquí");
        chip.append(btn("sb-place-tool", "×", L(`Take it out of ${place.expression}`, `Quitarla de ${place.expression}`), true));
        chip.lastChild.addEventListener("click", () => takeOut(row, place));
      }
      where.append(chip);
    }
    if (!places.some(place => !place.own)) where.append(element("span", "qe-help", L("no grammar point", "ninguna gramática")));
    const add = btn("sb-place-add", "＋ " + L("Grammar point", "Gramática"), L("Show it on another grammar point too, or move it there", "Mostrarla también en otra gramática, o moverla allí"));
    add.addEventListener("click", () => placeRow(row));
    where.append(add);
    return where;
  }
  function studiedButton(row) {
    const done = btn("sb-study" + (studied(row) ? " on" : ""), studied(row) ? "✓ " + L("Studied", "Estudiada") : "○ " + L("Mark studied", "Marcar estudiada"));
    done.disabled = !shown(row).length;
    done.title = L("Marks this source as studied on the grammar points where it appears", "Marca esta fuente como estudiada en las gramáticas donde aparece");
    done.addEventListener("click", () => setStudied(row, !studied(row)));
    return done;
  }
  // ＋ Question and, when it has some, ◇ its questions and ▶ Practise.
  function questionButtons(row) {
    const live = shown(row).length;
    const ask = btn("quiz-secondary", "＋ " + L("Question", "Pregunta"), L("Write a question about this explanation", "Escribir una pregunta sobre esta explicación"));
    ask.disabled = !live;
    if (!live) ask.title = L("It is on no grammar point: put it on one first", "No está en ninguna gramática: ponla antes en una");
    ask.addEventListener("click", () => newQuestion(row, ask));
    const asked = questionsOf(row);
    if (!asked.length) return [ask];
    const isOpen = openRows.has(row.u);
    const toggle = btn("sb-questions-toggle" + (isOpen ? " on" : ""), `◇ ${asked.length} ` + L(asked.length === 1 ? "question" : "questions", asked.length === 1 ? "pregunta" : "preguntas"),
                       isOpen ? L("Hide its questions", "Ocultar sus preguntas") : L("Show its questions", "Ver sus preguntas"));
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.addEventListener("click", () => { isOpen ? openRows.delete(row.u) : openRows.add(row.u); draw(true); });
    const practise = btn("quiz-secondary", "▶ " + L("Practise", "Practicar"), L("Practise this explanation's questions", "Practicar las preguntas de esta explicación"));
    practise.addEventListener("click", () => practiseDialog(questionsOf(row), {title: L(`Practice · ${LABEL} · ${row.h}`, `Práctica · ${LABEL} · ${row.h}`)}));
    return [ask, toggle, practise];
  }
  function questionBox(row) {
    const asked = questionsOf(row);
    if (!asked.length || !openRows.has(row.u)) return null;
    const box = element("div", "sb-questions quiz-list");
    for (const q of asked) box.append(questionRow(q, {onEdit: q2 => editQuestion(row, q2), onChanged: () => draw(true)}));
    return box;
  }

  // A row of the list opens the entry full screen: there it is read, edited and given a note.
  function item(row) {
    const li = element("li", "sb-row");
    li.dataset.row = row.u;
    li.classList.toggle("studied", studied(row));
    const top = element("div", "sb-row-top");
    top.append(element("span", "sb-number", String(row.n)));
    const heading = btn("sb-heading", row.h, L("Open the entry full screen, with your note and its editor", "Abrir la entrada a pantalla completa, con tu nota y su editor"));
    if (!/[a-z]{3}/i.test(row.h)) heading.lang = "ja";
    heading.addEventListener("click", () => read(row));
    top.append(heading);
    if (row.l) top.append(element("span", "level " + row.l.toLowerCase(), row.l));
    if (editedByYou(row)) top.append(element("span", "sb-flag", "✎ " + L("edited", "editada")));
    li.append(top);
    if (row.m) li.append(element("p", "sb-meaning", row.m));
    li.append(whereLine(row));
    if (noteOf(row).trim()) {
      const line = btn("sb-note-line", "", L("Read it in full or edit it", "Leerla entera o editarla"));
      line.append("📝 " + plain(noteOf(row)).replace(/\s+/g, " ").slice(0, 140));
      line.addEventListener("click", () => read(row, {note: true}));
      li.append(line);
    }
    const actions = element("div", "sb-actions");
    actions.append(studiedButton(row), ...questionButtons(row));
    li.append(actions);
    const asked = questionBox(row);
    if (asked) li.append(asked);
    li.addEventListener("click", event => {
      if (event.target.closest("a, button, input, select, textarea, label, details, .sb-questions") || String(getSelection())) return;
      read(row);
    });
    return li;
  }

  // --- the text and your note -------------------------------------------------------------------------
  const readText = async row => mineOf(row) || await originalOf(row).catch(() => null);
  // Your note on an entry: one, the same on every grammar point where it appears.
  const noteOf = row => Study.entryNote(row.u);
  const noteInfo = row => ({source: SOURCE, label: LABEL, title: row.h, places: shown(row).map(({slug, expression}) => ({slug, expression}))});
  function noteBox(row, {editNow = false} = {}) {
    const box = element("section", "sb-note");
    let area = null;
    const paint = editing => {
      area = null;
      const text = noteOf(row), locked = !!(Study.entry(row.u) || {}).locked;
      const head = element("div", "sb-note-head");
      head.append(element("h4", "browse-label", "📝 " + L("Your note", "Tu nota")));
      box.replaceChildren(head);
      box.classList.toggle("empty", !text.trim() && !editing);
      if (!editing) {
        const edit = btn("quiz-secondary", text.trim() ? "✎ " + L("Edit the note", "Editar la nota") : "＋ " + L("Write a note", "Escribir una nota"));
        edit.disabled = locked;
        edit.addEventListener("click", () => paint(true));
        head.append(edit);
        if (text.trim()) {
          const lock = btn("notes-lock", locked ? "🔒" : "🔓", locked ? L("Unlock this note", "Desbloquear esta nota") : L("Lock this note", "Bloquear esta nota"), true);
          lock.addEventListener("click", () => { Study.entry(row.u).locked = !locked; Study.save(); paint(false); });
          head.append(lock);
          box.append(renderMarkdown(text));
        }
        return;
      }
      area = element("textarea", "qe-text sb-note-text");
      area.rows = 6;
      area.value = text;
      area.placeholder = L("Markdown. The same note study mode shows for this entry.", "Markdown. Es la misma nota que muestra el modo estudio para esta entrada.");
      const save = btn("quiz-primary", L("Save", "Guardar"));
      save.title = "Ctrl+Enter";
      const cancel = btn("quiz-secondary", L("Cancel", "Cancelar"));
      const store = () => {
        Study.setNote(row.u, area.value, noteInfo(row));
        paint(false);
        draw(true);
        toast("✓ " + L("Note saved.", "Nota guardada."), [], 2000);
      };
      save.addEventListener("click", store);
      cancel.addEventListener("click", () => { if (area.value === text || confirm(L("Discard the changes?", "¿Descartar los cambios?"))) paint(false); });
      area.addEventListener("keydown", event => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); store(); }
        else if (event.key === "Escape" && area.value === text) paint(false);
        event.stopPropagation();
      });
      const tools = element("div", "sb-note-tools");
      tools.append(mediaButtons(area), element("span", "qe-spacer"), cancel, save);
      box.append(area, tools);
      const field = area;
      setTimeout(() => field.focus({preventScroll: true}), 0);
    };
    paint(editNow && !noteOf(row).trim());
    return {box, dirty: () => !!area && area.value !== noteOf(row)};
  }

  // --- reading full screen --------------------------------------------------------------------------
  // An entry fills the screen, laid out as on the grammar pages; its note and its editor open in
  // place. One at a time (← →) or all of them one below another, in the order and with the filters
  // of the list. The address keeps what is open (#entry=…, #all=…), so Back closes it.
  const reader = element("section", "reader");
  reader.hidden = true;
  const bar = element("div", "reader-bar");
  const back = btn("reader-back", "← " + L("List", "Lista"), L("Back to the list (Esc)", "Volver a la lista (Esc)"));
  const title = element("strong", "reader-title", LABEL);
  const position = element("span", "reader-position");
  const previous = btn("reader-step", "‹ " + L("Previous", "Anterior"), L("Previous (←)", "Anterior (←)"));
  const next = btn("reader-step", L("Next", "Siguiente") + " ›", L("Next (→)", "Siguiente (→)"));
  const modes = element("span", "reader-modes");
  const oneMode = btn("reader-mode", L("One by one", "Una por una"), L("One entry on the screen", "Una entrada en la pantalla"));
  const allMode = btn("reader-mode", L("All in a row", "Listado"), L("The entries one below another", "Las entradas una debajo de otra"));
  modes.append(oneMode, allMode);
  const furigana = btn("reader-furigana", "ふりがな", L("Show or hide furigana", "Mostrar u ocultar furigana"));
  furigana.dataset.icon = "1";
  furiganaButtons.add(furigana);
  furigana.addEventListener("click", toggleFurigana);
  setFurigana(document.body.classList.contains("hide-furigana"));
  bar.append(back, title, position, element("span", "qe-spacer"), previous, next, modes, furigana);
  const before = btn("quiz-secondary reader-more", "");
  const stage = element("article", "entry-content");
  const after = element("div", "reader-end");
  reader.append(bar, before, stage, after);
  page.append(reader);

  const CHUNK = 12;
  let open = null;       // {mode, rows, at} and, in a row, {from, to}: what is drawn
  let cards = [];
  let listAt = 0, cameFrom = null, pushed = false, address = "";
  const dirty = () => cards.some(card => card.dirty());
  const leaveOk = () => !dirty() || confirm(L("Discard the changes?", "¿Descartar los cambios?"));

  // The text of an entry comes when its card gets near the screen.
  const near = new IntersectionObserver(found => {
    for (const {isIntersecting, target} of found) if (isIntersecting) { near.unobserve(target); cards.find(card => card.node === target)?.load(); }
  }, {rootMargin: "1200px 0px"});
  const end = new IntersectionObserver(found => { if (found.some(x => x.isIntersecting) && open?.mode === "all" && open.to < open.rows.length) grow(); }, {rootMargin: "1500px 0px"});
  end.observe(after);

  function entryCard(row, {note = false} = {}) {
    const node = element("section", "source-section reader-entry");
    const head = element("div", "source-heading");
    const body = element("div", "sense");
    const below = element("div", "reader-below");
    node.append(head, body, below);
    let editor = null, notes = null, loaded = false;
    const card = {row, node, dirty: () => !!(editor && editor.dirty()) || !!(notes && notes.dirty()), editing: () => !!editor, cancel: () => leave(),
      head: drawHead,
      async load() {
        if (editor) return;
        loaded = true;
        if (!body.childNodes.length) body.append(element("p", "notes-none", L("Loading…", "Cargando…")));
        const text = await readText(row);
        if (editor) return;
        body.className = "sense" + (editedByYou(row) ? " user-edited" : "");
        if (text) placeHtml(body, text.html);
        else body.replaceChildren(element("p", "", row.m || ""), element("p", "notes-none", L("Could not read this explanation's text.", "No se pudo leer el texto de esta explicación.")));
        if (!body.querySelector(":scope > .sense-heading")) {
          const name = element("h3", "sense-heading", row.h);
          if (!/[a-z]{3}/i.test(row.h)) name.lang = "ja";
          body.prepend(name);
        }
        node.classList.add("ready");
      },
      // What changed elsewhere: the heading, the questions and, if you are not writing it, the note.
      refresh(text = false) { drawHead(); if (!notes || !notes.dirty()) drawBelow(); if (text && loaded && !editor) card.load(); }};
    function drawHead() {
      const left = element("div");
      left.append(element("span", "source-number", String(row.n).padStart(2, "0")), whereLine(row));
      const tools = element("div", "reader-tools");
      const done = studiedButton(row);
      const edit = btn("quiz-secondary", "✎ " + L("Edit", "Editar"), L("Edit this explanation here; your version shows on every grammar point where it appears", "Editar esta explicación aquí mismo; tu versión se ve en todas las gramáticas donde aparece"));
      edit.disabled = !shown(row).length || !!editor;
      edit.addEventListener("click", () => write(edit));
      if (editedByYou(row)) tools.append(element("span", "sb-flag", "✎ " + L("edited by you", "editada por ti")));
      tools.append(done, edit, ...questionButtons(row));
      head.replaceChildren(left, tools);
      node.classList.toggle("studied", studied(row));
    }
    function drawBelow(editNow = false) {
      notes = noteBox(row, {editNow});
      below.replaceChildren(notes.box);
      const asked = questionBox(row);
      if (asked) below.append(asked);
    }
    const leave = () => {
      if (!editor) return true;
      if (editor.dirty() && !confirm(L("Discard your changes to this explanation?", "¿Descartar tus cambios en esta explicación?"))) return false;
      shut();
      return true;
    };
    function shut() {
      editor = null;
      node.classList.remove("writing");
      document.body.classList.remove("se-wide");
      body.replaceChildren();
      card.load();
      drawHead();
      if (node.getBoundingClientRect().top < 0) node.scrollIntoView({block: "start"});
    }
    async function write(trigger) {
      const made = await senseForm(row, trigger, {onDone: () => { shut(); draw(true); }, onCancel: leave});
      if (!made) return;
      editor = made.editor;
      node.classList.add("writing");
      body.className = "sense sb-editor";
      body.replaceChildren(made.note, editor.form);
      drawHead();
    }
    drawHead();
    drawBelow(note);
    return card;
  }

  const byId = id => ROWS.find(row => row.u === id);
  // The list as it is now; the whole source when the filters leave the entry out.
  function listWith(row) {
    const rows = ordered(ROWS.filter(matches));
    return !row || rows.includes(row) ? rows : ordered(ROWS);
  }
  const hashOf = () => open ? (open.mode === "all" ? "#all=" : "#entry=") + encodeURIComponent(open.rows[open.mode === "all" ? topRow() : open.at].u) : "";
  // In a row, the entry at the top of the screen.
  function topRow() {
    const at = cards.findIndex(card => card.node.getBoundingClientRect().bottom > 90);
    return open.from + Math.max(0, at);
  }
  function clear() {
    for (const card of cards) near.unobserve(card.node);
    for (const media of stage.querySelectorAll("audio, video")) media.pause();
    cards = [];
    stage.replaceChildren();
    document.body.classList.remove("se-wide");
  }
  function drawBar() {
    const all = open.mode === "all";
    position.textContent = all ? L(`${open.rows.length} entries`, `${open.rows.length} entradas`) : L(`${open.at + 1} of ${open.rows.length}`, `${open.at + 1} de ${open.rows.length}`);
    previous.hidden = next.hidden = all;
    previous.disabled = open.at === 0;
    next.disabled = open.at >= open.rows.length - 1;
    oneMode.setAttribute("aria-pressed", String(!all));
    allMode.setAttribute("aria-pressed", String(all));
    before.hidden = !all || open.from === 0;
    before.textContent = open.from ? L(`Show the ${Math.min(CHUNK, open.from)} before`, `Mostrar las ${Math.min(CHUNK, open.from)} anteriores`) : "";
    after.textContent = all && open.to >= open.rows.length ? L("End of the list", "Fin de la lista") : "";
  }
  function grow() {
    const more = open.rows.slice(open.to, open.to + CHUNK).map(row => entryCard(row));
    open.to += more.length;
    cards.push(...more);
    stage.append(...more.map(card => card.node));
    for (const card of more) near.observe(card.node);
    drawBar();
    // The end is still near (short entries): it will not be reported again.
    if (more.length && after.getBoundingClientRect().top < innerHeight + 1500) requestAnimationFrame(() => { if (open?.mode === "all" && open.to < open.rows.length) grow(); });
  }
  before.addEventListener("click", () => {
    const from = Math.max(0, open.from - CHUNK);
    const more = open.rows.slice(from, open.from).map(row => entryCard(row));
    const first = cards[0].node, top = first.getBoundingClientRect().top;
    open.from = from;
    cards.unshift(...more);
    stage.prepend(...more.map(card => card.node));
    drawBar();
    scrollBy(0, first.getBoundingClientRect().top - top);
    for (const card of more) near.observe(card.node);
  });
  function show(mode, row, {note = false} = {}) {
    if (!open) { listAt = scrollY; cameFrom = row; }
    const rows = open && open.rows.includes(row) ? open.rows : listWith(row);
    if (!rows.length) return;
    const at = Math.max(0, rows.indexOf(row));
    clear();
    open = {mode, rows, at, from: at, to: at};
    reader.hidden = false;
    document.body.classList.add("reading");
    if (mode === "all") {
      scrollTo(0, 0);
      grow();
    } else {
      const card = entryCard(rows[at], {note});
      cards = [card];
      stage.append(card.node);
      drawBar();
      const ready = card.load();
      scrollTo(0, 0);
      if (note) ready.then(() => { if (cards[0] === card) card.node.querySelector(".sb-note")?.scrollIntoView({block: "center"}); });
      ready.then(() => { if (rows[at + 1]) readText(rows[at + 1]); });
    }
    if (LABEL) document.title = `${mode === "one" ? rows[at].h + " · " : ""}${LABEL} — Shiori`;
  }
  function hide() {
    if (!open) return;
    const last = open.rows[open.mode === "all" ? topRow() : open.at];
    clear();
    open = null;
    reader.hidden = true;
    document.body.classList.remove("reading");
    document.title = pageTitle;
    draw(true);
    const li = last !== cameFrom && [...list.children].find(node => node.dataset.row === last.u);
    if (li) { li.scrollIntoView({block: "center"}); li.classList.add("row-flash"); setTimeout(() => li.classList.remove("row-flash"), 2600); }
    else scrollTo(0, listAt);
  }
  const pageTitle = document.title;
  // Opens the reader and leaves the list behind in the browser's history.
  function read(row, {note = false, mode = "one"} = {}) {
    if (!row) return;
    show(mode, row, {note});
    pushed = true;
    address = hashOf();
    history.pushState({reader: true}, "", address);
  }
  function turn(mode, row) {
    if (!leaveOk()) return;
    show(mode, row);
    address = hashOf();
    history.replaceState(history.state, "", address);
  }
  const step = by => { const row = open.rows[open.at + by]; if (row) turn("one", row); };
  function close() {
    if (!leaveOk()) return;
    for (const card of cards) card.dirty = () => false;
    if (pushed) { history.back(); return; }
    history.replaceState(null, "", location.pathname + location.search);
    hide();
  }
  back.addEventListener("click", close);
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  oneMode.addEventListener("click", () => { if (open.mode !== "one") turn("one", open.rows[topRow()]); });
  allMode.addEventListener("click", () => { if (open.mode !== "all") turn("all", open.rows[open.at]); });
  addEventListener("keydown", event => {
    if (!open || event.altKey || event.ctrlKey || event.metaKey || typing() || document.querySelector(".modal-shade, .runner, .palette-shade")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      const writing = cards.find(card => card.editing());
      if (writing) writing.cancel(); else close();
    }
    if (open?.mode === "one" && !cards[0]?.editing()) {
      if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); }
      if (event.key === "ArrowRight") { event.preventDefault(); step(1); }
    }
  });
  addEventListener("beforeunload", event => { if (open && dirty()) event.preventDefault(); });
  // The address says what is open: a link to an entry, Back and Forward.
  function follow() {
    const [, what, id] = location.hash.match(/^#(entry|note|all)=(.+)$/) || [];
    const row = id && byId(decodeURIComponent(id));
    if (!row) {
      if (open && !leaveOk()) { history.pushState({reader: true}, "", address); return; }
      pushed = false;
      hide();
      return;
    }
    if (open && location.hash === address) return;
    show(what === "all" ? "all" : "one", row, {note: what === "note"});
    address = location.hash;
    pushed = !!(history.state && history.state.reader);
  }
  addEventListener("popstate", follow);
  // In a row, the address follows the scroll: coming back from a link returns to the same entry.
  let settling = 0;
  addEventListener("scroll", () => {
    if (open?.mode !== "all") return;
    clearTimeout(settling);
    settling = setTimeout(() => { if (open?.mode === "all") { address = hashOf(); history.replaceState(history.state, "", address); } }, 400);
  }, {passive: true});

  // --- questions ------------------------------------------------------------------------------------
  // Asks on which grammar point (if it is on several) and opens the editor for it.
  async function newQuestion(row, trigger) {
    const live = shown(row);
    if (!live.length) return;
    let levels = new Map();
    try { const {map} = await loadRecords(); levels = new Map(live.map(place => [place.slug, (map.get(place.slug) || {}).levels || []])); } catch { /* without levels */ }
    const open = place => questionWindow(row, null, {key: place.slug, expression: place.expression, levels: levels.get(place.slug) || []});
    if (live.length === 1) { open(live[0]); return; }
    const box = element("div", "sb-picker");
    box.append(element("p", "", L(`“${row.h}” is on several grammar points. Which one is the question about?`,
                                  `«${row.h}» está en varias gramáticas. ¿De cuál es la pregunta?`)));
    const choices = element("div", "sb-results");
    let close = null;
    for (const place of live) {
      const choice = btn("sb-result", "");
      const name = element("strong", "", nameOf(place));
      name.lang = langOf(place);
      choice.append(name);
      choice.addEventListener("click", () => { close(); open(place); });
      choices.append(choice);
    }
    box.append(choices);
    close = modal(L("New question", "Nueva pregunta"), box, {wide: true});
    trigger.blur();
  }
  function editQuestion(row, q) {
    questionWindow(row, q, {key: q.grammar || "", expression: q.expression || "", levels: q.levels || []});
  }
  // The question editor in a dialog, with this source and this explanation chosen.
  async function questionWindow(row, question, grammar) {
    // The entry's name as its grammar page gives it (two entries with one name get a number there).
    const here = (await grammarSources(grammar.key).catch(() => [])).find(s => s.name === SOURCE);
    const label = ((here && here.entries.find(e => e.id === row.u)) || {label: row.h}).label;
    const holder = element("div", "sb-question-editor");
    let editor = null;
    const asked = () => !editor || !editor.isDirty() || confirm(L("Discard the changes?", "¿Descartar los cambios?"));
    const title = (question ? L("Edit question", "Editar pregunta") : L("New question", "Nueva pregunta")) + (grammar.expression ? ` · ${grammar.expression}` : "");
    const close = modal(title, holder, {wide: true, canClose: asked});
    const sources = [{name: SOURCE, label: LABEL, entries: [{id: row.u, label}]}];
    editor = questionEditor(holder, {question, grammar: grammar.key ? grammar : null, sources, prefill: question ? null : {source: SOURCE, entry: row.u},
      onDone: (q, again) => {
        close();
        if (q) {
          toast("✓ " + L("Question saved", "Pregunta guardada"), [], 2000);
          openRows.add(row.u);
        }
        draw(true);
        if (q && again) questionWindow(row, null, grammar);
      }});
  }

  // --- changes ------------------------------------------------------------------------------------
  function setStudied(row, on) {
    for (const place of shown(row)) {
      const entry = Study.edit(place.slug, place.expression);
      Study.source(entry, SOURCE, LABEL).studied = on;
    }
    Study.save();
    draw(true);
  }
  // Done at once; "Undo" puts the grammar point's edits back as they were.
  function takeOut(row, place) {
    const pageKey = `${EDITION}:${place.slug}`;
    const before = Edits.data.pages[pageKey] ? JSON.parse(JSON.stringify(Edits.data.pages[pageKey])) : null;
    const last = grammarOf(row).length === 1;
    const edits = Edits.edit(place.slug, place.expression);
    if (place.builtin) edits.removed[row.u] = Date.now();
    else { delete edits.added[row.u]; delete edits.rows[row.u]; }
    Edits.save();
    toast("✓ " + L(`Taken out of ${place.expression}.`, `Quitada de ${place.expression}.`) +
          (last ? " " + L("It is on no grammar point now.", "Ya no está en ninguna gramática.") : ""),
          [[L("Undo", "Deshacer"), () => {
            if (before) Edits.data.pages[pageKey] = before; else delete Edits.data.pages[pageKey];
            Edits.save();
            draw(true);
          }]], 9000);
    draw(true);
  }
  function restore(row, place) {
    const edits = Edits.edit(place.slug, place.expression);
    delete edits.removed[row.u];
    Edits.save();
    draw(true);
  }
  // The explanation's text, from one page where it appears (your version if you edited it).
  async function textOf(row) {
    return mineOf(row) || await originalOf(row);
  }
  function mineOf(row) {
    for (const place of placements(row)) {
      const mine = pageOf(place.slug)?.rows?.[row.u];
      if (mine) return {html: mine.html, level: mine.level || ""};
    }
    return null;
  }
  // The site's text, read once from a grammar page that has it.
  const pages = new Map();
  function sensesOn(slug) {
    if (!pages.has(slug)) {
      const load = fetch(grammarHref(slug)).then(async response => {
        if (!response.ok) throw new Error("page");
        const doc = new DOMParser().parseFromString(await response.text(), "text/html");
        const own = doc.querySelectorAll(`.source-section[data-source="${CSS.escape(SOURCE)}"] .sense[data-source-row]`);
        return new Map([...own].map(sense => [sense.dataset.sourceRow, {html: cleanHtml(sense.innerHTML), level: sense.dataset.level || ""}]));
      });
      load.catch(() => pages.delete(slug));
      pages.set(slug, load);
    }
    return pages.get(slug);
  }
  async function originalOf(row) {
    for (const place of placements(row).filter(p => p.builtin)) {
      const found = (await sensesOn(place.slug).catch(() => new Map())).get(row.u);
      if (found) return {html: found.html, level: found.level || row.l || ""};
    }
    return null;
  }
  // The editor of one explanation, for its card: your version is kept on every grammar point that shows it.
  async function senseForm(row, trigger, {onDone, onCancel}) {
    trigger.disabled = true;
    const [original, mine] = [await originalOf(row).catch(() => null), mineOf(row)];
    trigger.disabled = false;
    const start = mine || original;
    if (!start) { toast(L("Could not read this explanation's text.", "No se pudo leer el texto de esta explicación."), [], 4000); return null; }
    const model = SenseEditor.parse(start.html);
    model.level = start.level || model.level || "";
    if (!model.blocks.length) model.blocks = SenseEditor.blank().blocks;
    const editor = SenseEditor.form({model, original, onCommit: commit, onCancel});
    const where = grammarOf(row).map(place => place.expression).join(", ");
    const note = element("p", "qe-help sb-edit-where", !where ? L("Your version replaces the source's text; you can restore the original at any time.",
                                                                  "Tu versión sustituye el texto de la fuente; puedes restaurar el original cuando quieras.") : L(`Shown on: ${where}. Your version replaces the source's text there; you can restore the original at any time.`,
                                                         `Aparece en: ${where}. Tu versión sustituye el texto de la fuente ahí; puedes restaurar el original cuando quieras.`));
    function commit() {
      const html = SenseEditor.render(model);
      const level = model.level || "";
      const same = original && html === SenseEditor.render(SenseEditor.parse(original.html)) && level === (original.level || "");
      for (const place of shown(row)) {
        const edits = Edits.edit(place.slug, place.expression);
        if (same && place.builtin) delete edits.rows[row.u];
        else edits.rows[row.u] = {html, level, updated: Date.now(), source: SOURCE};
      }
      Edits.save();
      toast("✓ " + (same ? L("Back to the original.", "Vuelve a ser el original.") : L("Saved.", "Guardada.")), [], 2500);
      onDone();
    }
    return {editor, note};
  }
  async function slugOf(expression) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(expression));
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 20);
  }
  let records = null;
  async function placeRow(row) {
    const box = element("div", "sb-picker");
    const live = grammarOf(row);
    box.append(element("p", "", L(`Where should “${row.h}” also appear?`, `¿En qué otra gramática debe aparecer «${row.h}»?`)));
    const input = element("input", "qe-input");
    input.type = "search";
    input.placeholder = L("Search the library: e.g. によると", "Buscar en la biblioteca: p. ej. によると");
    const moveBox = element("label", "sb-move");
    const move = element("input");
    move.type = "checkbox";
    moveBox.append(move, document.createTextNode(" " + (live.length === 1 ? L(`and take it out of ${live[0].expression} (move it)`, `y quitarla de ${live[0].expression} (moverla)`)
                                                                         : L("and take it out of where it is now (move it)", "y quitarla de donde está ahora (moverla)"))));
    moveBox.hidden = !live.length;
    const results = element("div", "sb-results");
    box.append(input, moveBox, results);
    const close = modal(L("Show on another grammar point", "Mostrar en otra gramática"), box, {wide: true});
    if (!records) {
      results.append(element("p", "qe-help", L("Loading the library…", "Cargando la biblioteca…")));
      try { records = await (await fetch(`${root}${PREFIX}search.json`)).json(); }
      catch { results.replaceChildren(element("p", "qe-errors", L("Could not load the library.", "No se pudo cargar la biblioteca."))); return; }
    }
    const here = new Set(live.map(p => p.expression));
    const drawResults = () => {
      const needle = fold(input.value.trim());
      results.replaceChildren();
      if (!needle) { results.append(element("p", "qe-help", L("Type a form to find the grammar point.", "Escribe una forma para encontrar la gramática."))); return; }
      const found = records.filter(r => fold([r.expression, ...(r.forms || []), r.title || ""].join(" ")).includes(needle))
        .sort((a, b) => (fold(a.expression) === needle ? 0 : 1) - (fold(b.expression) === needle ? 0 : 1) || a.expression.length - b.expression.length).slice(0, 30);
      if (!found.length) results.append(element("p", "qe-help", L("No grammar point matches.", "Ninguna gramática coincide.")));
      for (const record of found) {
        const option = btn("sb-result", "");
        const name = element("strong", "", record.expression);
        name.lang = "ja";
        option.append(name, element("span", "", (record.summary || "").slice(0, 90)));
        option.disabled = here.has(record.expression);
        if (option.disabled) option.title = L("It is already there", "Ya está ahí");
        option.addEventListener("click", async () => {
          option.disabled = true;
          const text = await textOf(row).catch(() => null);
          if (!text) { toast(L("Could not read this explanation's text.", "No se pudo leer el texto de esta explicación."), [], 4000); option.disabled = false; return; }
          const slug = await slugOf(record.expression);
          const edits = Edits.edit(slug, record.expression);
          if (row.g.some(([, s]) => s === slug)) delete edits.removed[row.u];
          else {
            edits.added[row.u] = {source: SOURCE, created: Date.now(), placed: true};
            edits.rows[row.u] = {html: text.html, level: text.level, updated: Date.now(), source: SOURCE};
            edits.sources[SOURCE] ||= {label: LABEL, builtin: true, updated: Date.now()};
          }
          if (move.checked) for (const old of live) {
            const from = Edits.edit(old.slug, old.expression);
            if (old.builtin) from.removed[row.u] = Date.now(); else { delete from.added[row.u]; delete from.rows[row.u]; }
          }
          Edits.save();
          close();
          toast("✓ " + (move.checked ? L(`Moved to ${record.expression}.`, `Movida a ${record.expression}.`) : L(`Also shown on ${record.expression}.`, `También aparece en ${record.expression}.`)), [], 3000);
          draw(true);
        });
        results.append(option);
      }
    };
    input.addEventListener("input", drawResults);
    drawResults();
    input.focus();
  }

  // Changed from another tab, a dialog or an import.
  const redraw = () => { draw(true); for (const card of cards) card.refresh(true); };
  addEventListener("storage", event => { if (event.key === "bees-edits") { Edits.load(); redraw(); } if (event.key === "bees-study") { Study.load(); redraw(); } });
  document.addEventListener("bees:data-changed", redraw);
  draw();
  follow();
})();
