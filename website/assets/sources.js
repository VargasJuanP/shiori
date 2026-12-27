"use strict";
// One source's explanations, in the source's order: find them, open them, mark them studied,
// edit them, choose which grammar points they appear on (your edits, in this browser), and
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
  tools.append(search, levels, view, sort, count, reset);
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
  tools.append(Transfer.bar({
    exports: () => [[L("Your edits of this source", "Tus ediciones de esta fuente") + ` (${Object.keys(sourceEdits()).length})`, () => ({edits: sourceEdits()}), L("edits-", "ediciones-") + SOURCE],
                    [L("The questions tied to this source", "Las preguntas asociadas a esta fuente") + ` (${sourceQuestions().length})`,
                     () => ({questions: sourceQuestions().map(q => q.id)}), L("questions-", "preguntas-") + SOURCE]],
    deletes: () => [[L("Your edits of this source, back to the original", "Tus ediciones de esta fuente, volviendo al original"), Object.keys(sourceEdits()).length, () => {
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
    more.textContent = L(`Show ${Math.min(STEP, rows.length - limit)} more`, `Mostrar ${Math.min(STEP, rows.length - limit)} más`);
  }
  more.addEventListener("click", () => { limit += STEP; draw(true); });

  function item(row) {
    const li = element("li", "sb-row");
    const places = placements(row);
    const live = places.filter(place => !place.removed);
    li.classList.toggle("studied", studied(row));
    const top = element("div", "sb-row-top");
    top.append(element("span", "sb-number", String(row.n)));
    const heading = btn("sb-heading", row.h, L("Read it (← → for the next ones in this list)", "Leerla (← → para las siguientes de esta lista)"));
    if (!/[a-z]{3}/i.test(row.h)) heading.lang = "ja";
    heading.addEventListener("click", () => read(row));
    top.append(heading);
    if (row.l) top.append(element("span", "level " + row.l.toLowerCase(), row.l));
    if (editedByYou(row)) top.append(element("span", "sb-flag", "✎ " + L("edited", "editada")));
    li.append(top);
    if (row.m) li.append(element("p", "sb-meaning", row.m));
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
    li.append(where);
    const actions = element("div", "sb-actions");
    const done = btn("sb-study" + (studied(row) ? " on" : ""), studied(row) ? "✓ " + L("Studied", "Estudiada") : "○ " + L("Mark studied", "Marcar estudiada"));
    done.disabled = !live.length;
    done.title = L("Marks this source as studied on the grammar points where it appears", "Marca esta fuente como estudiada en las gramáticas donde aparece");
    done.addEventListener("click", () => setStudied(row, !studied(row)));
    const edit = btn("quiz-secondary", "✎ " + L("Edit", "Editar"),
                     L("Edit this explanation; your version shows on every grammar point where it appears", "Editar esta explicación; tu versión se ve en todas las gramáticas donde aparece"));
    edit.disabled = !live.length;
    edit.addEventListener("click", () => editRow(row, edit));
    const asked = questionsOf(row);
    const ask = btn("quiz-secondary", "＋ " + L("Question", "Pregunta"), L("Write a question about this explanation", "Escribir una pregunta sobre esta explicación"));
    ask.disabled = !live.length;
    if (!live.length) ask.title = L("It is on no grammar point: put it on one first", "No está en ninguna gramática: ponla antes en una");
    ask.addEventListener("click", () => newQuestion(row, ask));
    const look = btn("quiz-secondary", "👁 " + L("Read", "Leer"), L("Read the explanation, then go on to the next one with → (as filtered now)", "Leer la explicación y pasar a la siguiente con → (según el filtro actual)"));
    look.addEventListener("click", () => read(row));
    const noted = live.some(place => noteOf(place).trim());
    const note = btn("quiz-secondary sb-note-button" + (noted ? " on" : ""), "📝 " + (noted ? L("Your note", "Tu nota") : L("Note", "Nota")),
                     noted ? L("See or edit your note on it", "Ver o editar tu nota sobre ella") : L("Write a note on it (the same as in study mode)", "Escribir una nota sobre ella (la misma que en el modo estudio)"));
    note.disabled = !live.length;
    note.addEventListener("click", () => read(row, {note: true}));
    actions.append(look, note, done, edit, ask);
    if (asked.length) {
      const open = openRows.has(row.u);
      const toggle = btn("sb-questions-toggle" + (open ? " on" : ""), `◇ ${asked.length} ` + L(asked.length === 1 ? "question" : "questions", asked.length === 1 ? "pregunta" : "preguntas"),
                         open ? L("Hide its questions", "Ocultar sus preguntas") : L("Show its questions", "Ver sus preguntas"));
      toggle.setAttribute("aria-expanded", String(open));
      toggle.addEventListener("click", () => { open ? openRows.delete(row.u) : openRows.add(row.u); draw(true); });
      const practise = btn("quiz-secondary", "▶ " + L("Practise", "Practicar"), L("Practise this explanation's questions", "Practicar las preguntas de esta explicación"));
      practise.addEventListener("click", () => practiseDialog(questionsOf(row), {title: L(`Practice · ${LABEL} · ${row.h}`, `Práctica · ${LABEL} · ${row.h}`)}));
      actions.append(toggle, practise);
    }
    const lines = live.filter(place => noteOf(place).trim());
    if (lines.length) {
      const line = btn("sb-note-line", "", L("Read it in full or edit it", "Leerla entera o editarla"));
      line.append("📝 " + (live.length > 1 ? `${lines[0].expression}: ` : "") + plain(noteOf(lines[0])).replace(/\s+/g, " ").slice(0, 140) + (lines.length > 1 ? ` · +${lines.length - 1}` : ""));
      line.addEventListener("click", () => read(row, {note: true}));
      li.append(line);
    }
    li.append(actions);
    if (asked.length && openRows.has(row.u)) {
      const box = element("div", "sb-questions quiz-list");
      for (const q of asked) box.append(questionRow(q, {onEdit: q2 => editQuestion(row, q2), onChanged: () => draw(true)}));
      li.append(box);
    }
    return li;
  }

  // --- reading the explanations one by one ----------------------------------------------------------
  // In the order and with the filters of the list now; your version if you edited it.
  const texts = new Map();
  const readText = async row => mineOf(row) || texts.get(row.u) || (await originalOf(row).then(text => { if (text) texts.set(row.u, text); return text; }).catch(() => null));
  // Your note on this source, on a grammar point (the same note study mode shows for it).
  const noteOf = place => ((Study.get(place.slug) || {}).sources || {})[SOURCE]?.note || "";
  function noteBox(row, {editNow = false} = {}) {
    const box = element("section", "sb-note");
    box.append(element("h3", "browse-label", "📝 " + L("Your note", "Tu nota")));
    const places = shown(row);
    if (!places.length) { box.append(element("p", "qe-help", L("It is on no grammar point, so it has no note.", "No está en ninguna gramática, así que no tiene nota."))); return box; }
    for (const place of places) {
      const part = element("div", "sb-note-part");
      const paint = editing => {
        part.replaceChildren();
        if (places.length > 1) {
          const head = element("a", "q-grammar", nameOf(place));
          head.lang = langOf(place);
          head.href = grammarHref(place.slug);
          part.append(head);
        }
        const text = noteOf(place);
        if (!editing) {
          part.append(text.trim() ? renderMarkdown(text) : element("p", "notes-card-empty", L("No note yet.", "Aún sin nota.")));
          const edit = btn("quiz-secondary", text.trim() ? "✎ " + L("Edit the note", "Editar la nota") : "＋ " + L("Write a note", "Escribir una nota"));
          edit.addEventListener("click", () => paint(true));
          part.append(edit);
          return;
        }
        const area = element("textarea", "qe-text sb-note-text");
        area.rows = 6;
        area.value = text;
        area.placeholder = L("Markdown. The same note study mode shows for this source on this grammar point.",
                             "Markdown. Es la misma nota que muestra el modo estudio para esta fuente en esta gramática.");
        const save = btn("quiz-primary", L("Save", "Guardar"));
        save.title = "Ctrl+Enter";
        const cancel = btn("quiz-secondary", L("Cancel", "Cancelar"));
        const store = () => {
          const entry = Study.edit(place.slug, place.expression);
          Study.source(entry, SOURCE, LABEL).note = area.value;
          Study.save();
          paint(false);
          draw(true);
          toast("✓ " + L("Note saved.", "Nota guardada."), [], 2000);
        };
        save.addEventListener("click", store);
        cancel.addEventListener("click", () => { if (area.value === text || confirm(L("Discard the changes?", "¿Descartar los cambios?"))) paint(false); });
        area.addEventListener("keydown", event => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); store(); }
          if (event.key === "Escape" && area.value === text) { event.stopPropagation(); paint(false); }
          event.stopPropagation();
        });
        const tools = element("div", "sb-note-tools");
        tools.append(mediaButtons(area), element("span", "qe-spacer"), cancel, save);
        part.append(area, tools);
        setTimeout(() => area.focus(), 0);
      };
      paint(editNow && !noteOf(place).trim() && places.length === 1);
      box.append(part);
    }
    return box;
  }
  function read(row, {note = false} = {}) {
    const rows = ordered(ROWS.filter(matches));
    const at = rows.indexOf(row);
    let noteFirst = note ? row.u : null;
    browseModal({items: at < 0 ? [row] : rows, index: Math.max(0, at), className: "browse-sense", show: async (row, page, view) => {
      const top = element("div", "browse-meta");
      top.append(element("span", "sb-number", String(row.n)));
      if (row.l) top.append(element("span", "level " + row.l.toLowerCase(), row.l));
      if (editedByYou(row)) top.append(element("span", "sb-flag", "✎ " + L("edited by you", "editada por ti")));
      const places = shown(row), grammar = grammarOf(row);
      if (grammar.length) {
        top.append(element("span", "sb-where-label", L("On:", "En:")));
        for (const place of grammar) {
          const link = element("a", "q-grammar", nameOf(place));
          link.lang = langOf(place);
          link.href = grammarHref(place.slug) + "#row=" + encodeURIComponent(row.u);
          top.append(link);
        }
      } else top.append(element("span", "qe-help", L("On no grammar point", "En ninguna gramática")));
      page.append(top);
      const tools = element("div", "browse-switch");
      const done = btn("sb-study" + (studied(row) ? " on" : ""), studied(row) ? "✓ " + L("Studied", "Estudiada") : "○ " + L("Mark studied", "Marcar estudiada"));
      done.disabled = !places.length;
      done.addEventListener("click", () => { setStudied(row, !studied(row)); view.redraw(); });
      const edit = btn("quiz-secondary", "✎ " + L("Edit", "Editar"));
      edit.disabled = !places.length;
      edit.addEventListener("click", () => editRow(row, edit, () => view.stale()));
      const ask = btn("quiz-secondary", "＋ " + L("Question", "Pregunta"));
      ask.disabled = !places.length;
      ask.addEventListener("click", () => { view.stale(); newQuestion(row, ask); });
      tools.append(done, edit, ask);
      const asked = questionsOf(row);
      if (asked.length) {
        const see = btn("quiz-secondary", "👁 " + L(`Its questions (${asked.length})`, `Sus preguntas (${asked.length})`));
        see.addEventListener("click", () => { view.stale(); browseQuestions(asked, 0, {onEdit: q => editQuestion(row, q)}); });
        const practise = btn("quiz-secondary", "▶ " + L("Practise", "Practicar"));
        practise.addEventListener("click", () => practiseDialog(asked, {title: L(`Practice · ${LABEL} · ${row.h}`, `Práctica · ${LABEL} · ${row.h}`)}));
        tools.append(see, practise);
      }
      page.append(tools);
      const text = await readText(row);
      if (row.m && !text) page.append(element("p", "sb-meaning", row.m));
      const holder = element("div", "se-preview-section browse-sense-text");
      if (text) {
        const sense = element("div", "sense");
        sense.innerHTML = text.html;
        holder.append(sense);
      } else holder.append(element("p", "notes-none", L("Could not read this explanation's text.", "No se pudo leer el texto de esta explicación.")));
      page.append(holder);
      // Your note comes after the text; opened from "Note", the reader goes straight to it.
      const notes = noteBox(row, {editNow: noteFirst === row.u});
      page.append(notes);
      if (noteFirst === row.u) { noteFirst = null; setTimeout(() => notes.scrollIntoView({block: "start"}), 0); }
      return `${LABEL} · ${row.h}`;
    }});
  }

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
  // The site's text, read from a grammar page that has it.
  async function originalOf(row) {
    for (const place of placements(row).filter(p => p.builtin)) {
      const response = await fetch(grammarHref(place.slug));
      if (!response.ok) continue;
      const doc = new DOMParser().parseFromString(await response.text(), "text/html");
      const sense = doc.querySelector(`.sense[data-source-row="${CSS.escape(row.u)}"]`);
      if (sense) return {html: cleanHtml(sense.innerHTML), level: sense.dataset.level || row.l || ""};
    }
    return null;
  }
  // Editing one explanation, here: your version is kept on every grammar point that shows it.
  async function editRow(row, trigger, after = () => {}) {
    trigger.disabled = true;
    const [original, mine] = [await originalOf(row).catch(() => null), mineOf(row)];
    trigger.disabled = false;
    const start = mine || original;
    if (!start) { toast(L("Could not read this explanation's text.", "No se pudo leer el texto de esta explicación."), [], 4000); return; }
    const model = SenseEditor.parse(start.html);
    model.level = start.level || model.level || "";
    if (!model.blocks.length) model.blocks = SenseEditor.blank().blocks;
    let close = null;
    const editor = SenseEditor.form({model, original, onCommit: commit, onCancel: () => leave()});
    const asked = () => !editor.dirty() || confirm(L("Discard your changes to this explanation?", "¿Descartar tus cambios en esta explicación?"));
    const leave = () => { if (asked()) close(); };
    const where = grammarOf(row).map(place => place.expression).join(", ");
    const note = element("p", "qe-help sb-edit-where", !where ? L("Your version replaces the source's text; you can restore the original at any time.",
                                                                  "Tu versión sustituye el texto de la fuente; puedes restaurar el original cuando quieras.") : L(`Shown on: ${where}. Your version replaces the source's text there; you can restore the original at any time.`,
                                                         `Aparece en: ${where}. Tu versión sustituye el texto de la fuente ahí; puedes restaurar el original cuando quieras.`));
    const box = element("div", "sb-editor");
    box.append(note, editor.form);
    close = modal(`${LABEL} · ${row.h}`, box, {wide: true, canClose: asked, onClose: after});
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
      close();
      toast("✓ " + (same ? L("Back to the original.", "Vuelve a ser el original.") : L("Saved.", "Guardada.")), [], 2500);
      draw(true);
    }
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

  addEventListener("storage", event => { if (event.key === "bees-edits") { Edits.load(); draw(true); } if (event.key === "bees-study") { Study.load(); draw(true); } });
  document.addEventListener("bees:data-changed", () => draw(true));
  draw();
})();
