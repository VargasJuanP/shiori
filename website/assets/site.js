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
  const params = new URLSearchParams(location.search);
  let level = params.get("level") || "";
  let records = null;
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
      (!source.value || record.sources.includes(source.value)) && words.every(word => record.search.includes(word)));
    if (words.length) {
      const query = fold(search.value);
      const ranks = new Map(matches.map(record => [record, rank(record, query)]));
      matches.sort((a, b) => ranks.get(a) - ranks.get(b));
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
  for (const button of buttons) button.addEventListener("click", () => { level = button.dataset.level; render(); });
  more.addEventListener("click", () => { shown += 36; render(false); });
  document.querySelector("#clear-filters").addEventListener("click", () => {
    search.value = ""; source.value = ""; level = ""; render(); search.focus();
  });
  document.querySelector("#retry-search").addEventListener("click", load);
  document.addEventListener("keydown", event => {
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName) &&
        !document.activeElement.isContentEditable) { event.preventDefault(); search.focus(); }
  });
  load();
}

const furigana = document.querySelector("#furigana-toggle");
if (furigana) furigana.addEventListener("click", () => {
  const hidden = document.body.classList.toggle("hide-furigana");
  furigana.setAttribute("aria-pressed", String(hidden));
  furigana.textContent = t(hidden ? "Show furigana" : "Hide furigana");
});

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
  }
  function only(sources) {
    for (const source of onPage) sources.includes(source) ? hidden.delete(source) : hidden.add(source);
    save(); apply();
  }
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
    chip.querySelector(".chip-solo").addEventListener("click", () => only([source]));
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
    .map(section => [section, [...section.querySelectorAll(":scope > .sense")]]);
  const total = sectionsWithSenses.reduce((sum, [, senses]) => sum + senses.length, 0);
  const levelNote = levelPicker.querySelector(".level-note");
  const chosen = new Set();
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
      button.setAttribute("aria-pressed", String(level ? chosen.has(level) : chosen.size === 0));
    }
    levelNote.hidden = chosen.size === 0;
    levelNote.textContent = `${shown}/${total} ${t("explanations")}`;
  }
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const level = button.dataset.entryLevel;
      if (!level) chosen.clear();
      else chosen.has(level) ? chosen.delete(level) : chosen.add(level);
      applyLevels();
    });
  }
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
