"use strict";
// The blocks of an explanation laid out in its source's order (source_layout.py), for the
// editor in edit.js: what each one is, how it is read from the page and written back, and
// the controls that edit it. Reading and writing an untouched explanation changes nothing.
// Builds on site.js (fold, slugOf, siteLink, MovedKeys, toast, element) and quiz.js (loadRecords).
const LayoutBlocks = (() => {
  const say = (en, es) => (spanish ? es : en);
  const esc = text => String(text ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const textOf = html => String(html || "").replace(/<rt>.*?<\/rt>|<[^>]+>/gs, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
  const MARKED = /^\s*(?:[①-⑳•・◎※☆★]|\d+[.．]\s|[ivx]+\.\s|[a-z]\.\s|\([a-z0-9]+\)\s)/;   // an item that brings its own number or sign
  const holds = html => Boolean(textOf(html)) || /<img\b/i.test(html || "");   // a picture alone is something too
  const KINDS = {
    "l-text": say("Text", "Texto"), "l-title": say("Heading", "Título"), "l-forms": say("How it is formed", "Cómo se forma"),
    "l-sense": say("Meaning", "Significado"), "l-examples": say("Examples", "Ejemplos"), "l-list": say("List", "Lista"),
    "l-relations": say("Compared grammar", "Gramáticas comparadas"),
    "l-table": say("Table", "Tabla"), "l-note": say("Note", "Nota"), "l-see": say("See also", "Repaso"), "l-series": say("Series", "Serie"),
    "l-raw": say("Block", "Bloque"),
  };
  // Headings that say what a part is: they look the same in every source (STANDARD_HEADINGS in source_layout.py).
  const STANDARD = new Set([
    "接続", "意味", "例文", "基本例文", "説明", "使う時", "注意", "例", "使い方", "まとめ", "補足説明", "補足", "例外", "注意しましょう", "余裕のある人へ", "上級レベルの人へ", "中級〜上級レベルの人へ", "中級以上の人へ",
    "N１を受ける人へ", "本文", "文型", "Ref.", "備考", "英訳", "JLPT レベル", "類似文型", "類似表現", "誤用例", "対比", "基本の形", "くらべてみよう", "考えよう", "公式", "授業用例文", "解説", "関連文法", "関連",
    "似ている文法", "似ている文型", "注意点", "豆知識", "Structure", "Details", "About", "Caution", "Fun Fact", "Synonyms", "Antonyms", "Related", "Miscellaneous",
    "Examples", "Standard", "Polite", "Notes", "Exercises", "Keys", "Example Sentences", "More Examples", "Vocabulary", "Summary", "Note",
    "Exceptions", "Usage", "Description", "Relation", "FYI", "これだけは", "もう少し", "関連文型", "関連記事", "復習", "よく一緒に使われる文型", "よく使われる形", "よく使われるもの",
    "よく使われる単語", "慣用表現", "使用例", "応用例文", "練習", "参照系の文法", "参考文献", "もう一歩進んでみると", "似ている文法の比較", "Vocabulary Notes", "Vocabulary Note", "Grammar Notes",
    "Grammar Note", "Word Notes", "Word Note", "Usage Notes", "Usage Note", "Particle Notes", "Particle Note", "Kanji Notes", "Kanji Note",
    "Reading Notes", "Reading Note", "Orthography Notes", "Orthography Note", "Etymology Notes", "Etymology Note", "Example Dialogue",
    "In Conclusion", "Key Sentences", "Formation", "Related Expressions", "Cómo se forma", "Significado", "Ejemplos", "Ejemplos básicos",
    "Explicación", "Cuándo se usa", "Atención", "Ejemplo", "Cómo se usa", "Resumen", "Explicación complementaria", "Excepciones", "Ten cuidado",
    "Para quienes quieran ir más allá", "Para quienes tienen nivel avanzado", "Para quienes tienen nivel intermedio o avanzado",
    "Para quienes tienen nivel intermedio o superior", "Para quienes se presentan al N1", "En el texto", "Referencia", "Notas",
    "Traducción al inglés", "Nivel del JLPT", "Estructuras parecidas", "Expresiones parecidas", "Usos incorrectos", "Comparación", "Comparemos",
    "Pensemos", "Regla", "Ejemplos para la clase", "Gramática relacionada", "Gramática parecida", "Dato curioso", "Detalles", "Sinónimos",
    "Antónimos", "Otras relaciones", "Estándar", "Cortés", "Ejercicios", "Respuestas", "Más ejemplos", "Vocabulario", "Nota", "Lo esencial",
    "Un poco más", "Estructuras relacionadas", "Artículos relacionados", "Para repasar", "Estructuras que suelen usarse juntas",
    "Formas de uso frecuente", "Usos frecuentes", "Palabras de uso frecuente", "Expresiones idiomáticas", "Ejemplos de uso", "Ejemplos de aplicación",
    "Práctica", "Gramática de referencia", "Bibliografía", "Un paso más allá", "Comparación de gramática similar", "Notas de vocabulario",
    "Nota de vocabulario", "Notas gramaticales", "Nota gramatical", "Notas de palabras", "Nota de palabras", "Notas de uso", "Nota de uso",
    "Notas sobre partículas", "Nota sobre partículas", "Notas de kanji", "Nota de kanji", "Notas de lectura", "Nota de lectura",
    "Notas de ortografía", "Nota de ortografía", "Notas etimológicas", "Nota etimológica", "Diálogo de ejemplo", "En conclusión", "Oraciones clave",
    "Expresiones relacionadas"]);
  const FAMILY = /^[【［[]?(?:(?:Serie|Estructuras) (?:de|con|sobre) .+|.*(?:シリーズ|がつく文型|がつく用法))[】］\]]?$/u;
  const isStandard = text => {
    const own = text.trim(), m = /^[【［[]?(.+?)[】］\]]?\s*(?:[①-⑳]*|[1-9１-９][0-9]?(?:(?:[，～-]| y )[1-9])*)[】］\]]?[:：]?$/u.exec(own);
    return FAMILY.test(own) || !!m && STANDARD.has(m[1]);
  };
  // Typed text, with its Japanese marked as Japanese where the text around it is not.
  const marked = (text, lang) => (lang === "ja" ? esc(text)
    : esc(text).replace(/[぀-ヿ㐀-鿿々〆〜～]+(?:[（）、。！？・]*[぀-ヿ㐀-鿿々〆〜～]+)*[。！？]?/g, run => `<span class="ja-term" lang="ja">${run}</span>`));
  const newHead = (text, lang, small = false) => ({html: marked(text, lang), small, standard: isStandard(text)});

  // --- from the page ---------------------------------------------------------------------------
  const links = node => (node ? [...node.querySelectorAll("a")].map(a => ({href: a.getAttribute("href") || "", html: a.innerHTML})) : []);
  function parse(box, lang) {
    const blocks = [];
    let head = null;
    const add = block => { blocks.push({...block, lang, head}); head = null; };
    const leaveHead = () => { if (head) add({type: "l-title"}); };
    const itemOf = li => {
      const copy = li.cloneNode(true);
      const more = copy.querySelector(":scope > .item-see");
      const see = links(more);
      if (more) { const before = more.previousSibling; more.remove(); if (before && before.nodeType === 3) before.data = before.data.replace(/ $/, ""); }
      return {html: copy.innerHTML, see};
    };
    for (const node of box.childNodes) {
      if (node.nodeType === 3) { if (node.textContent.trim()) add({type: "l-text", html: `<p>${esc(node.textContent.trim())}</p>`}); continue; }
      if (node.nodeType !== 1) continue;
      if (node.matches("h3, h4, h5")) {
        leaveHead();
        head = {html: node.innerHTML, small: node.tagName === "H5", standard: node.classList.contains("is-standard")};
      } else if (node.matches("p.layout-see")) add({type: "l-see", see: links(node)});
      else if (node.matches("p, ul:not([class]), ol, blockquote")) {
        const last = blocks[blocks.length - 1];
        if (last && last.type === "l-text" && !head) last.html += node.outerHTML; else add({type: "l-text", html: node.outerHTML});
      } else if (node.matches("ul.layout-forms, ul.layout-sense, ul.layout-list")) {
        add({type: "l-" + node.classList[0].replace("layout-", ""), items: [...node.children].map(itemOf)});
      } else if (node.matches("ul.layout-relations")) {
        add({type: "l-relations", items: [...node.children].map(li => ({
          link: links(li.querySelector(":scope > .relation-head"))[0] || {href: "", html: ""},
          meaning: li.querySelector(":scope > .relation-head > .relation-meaning")?.innerHTML || "",
          text: li.querySelector(":scope > .relation-text")?.innerHTML || ""}))});
      } else if (node.matches("ul.inline-examples")) {
        add({type: "l-examples", className: node.className, items: [...node.children].map(li => {
          const translation = li.querySelector(":scope > .example-english");
          return {number: li.querySelector(":scope > .example-number")?.innerHTML || "", ja: li.querySelector(":scope > .example-japanese")?.innerHTML || "", tr: translation ? translation.innerHTML : "",
                  lang: translation ? translation.getAttribute("lang") || "" : "", see: links(li.querySelector(":scope > .example-see"))};
        })});
      } else if (node.matches("div.layout-note")) add({type: "l-note", html: node.innerHTML});
      else if (node.matches("div.layout-scroll")) add({type: "l-table", html: node.innerHTML});
      else if (node.matches("div.layout-series")) {
        leaveHead();
        const title = node.querySelector(":scope > .series-title");
        head = title && {html: title.innerHTML};
        add({type: "l-series", items: [...node.querySelectorAll(":scope > ul > li")].map(li => {
          // Its level, the name (with or without a link) and a note.
          const part = name => li.querySelector(`:scope > .${name}`);
          const name = li.querySelector(":scope > a") ? links(li)[0] : {href: "", html: (part("is-here") || li).innerHTML};
          return {...name, level: part("series-level")?.outerHTML || "", note: part("series-note")?.outerHTML || "", group: li.className === "series-group"};
        })});
      } else { leaveHead(); add({type: "l-raw", html: node.outerHTML}); }
    }
    leaveHead();
    return blocks;
  }

  // --- back to the page ------------------------------------------------------------------------
  const seeLabel = lang => `<span class="see-label">${lang === "ja" ? "復習" : say("See also", "Repaso")}</span> `;
  const seeHtml = (see, lang) => seeLabel(lang) + see.map(one => `<a href="${esc(one.href)}">${one.html}</a>`).join(" ");
  // What was typed in a text box, as paragraphs and lists.
  function paragraphs(html) {
    const holder = document.createElement("template");
    holder.innerHTML = html;
    let out = "", loose = "";
    const flush = () => { if (holds(loose)) out += `<p>${loose.replace(/^(?:<br>)+|(?:<br>)+$/g, "")}</p>`; loose = ""; };
    for (const node of holder.content.childNodes) {
      if (node.nodeType === 3) loose += esc(node.data);
      else if (node.nodeType !== 1) continue;
      else if (/^(P|DIV)$/.test(node.tagName)) {
        flush();
        if (node.querySelector("ul, ol, p, div")) out += paragraphs(node.innerHTML); else { loose = node.innerHTML; flush(); }
      } else if (/^(UL|OL|BLOCKQUOTE|TABLE)$/.test(node.tagName)) { flush(); if (holds(node.innerHTML)) out += node.outerHTML; }
      else loose += node.outerHTML;
    }
    flush();
    return out;
  }
  // The lines of an example as typed, with the ones that comment on it (`→ …`) set apart, as the site does.
  const ASIDE = /^(?:[→⇒＝＊]|= |\* )/;
  function lines(html) {
    const holder = document.createElement("template");
    holder.innerHTML = html;
    const all = [""];
    const walk = nodes => {
      for (const node of nodes) {
        if (node.nodeType === 3) all[all.length - 1] += esc(node.data);
        else if (node.nodeType !== 1) continue;
        else if (node.tagName === "BR") all.push("");
        else if (/^(P|DIV)$/.test(node.tagName) || node.classList.contains("example-aside")) {
          if (all[all.length - 1]) all.push("");
          walk(node.childNodes);
          all.push("");
        } else all[all.length - 1] += node.outerHTML;
      }
    };
    walk(holder.content.childNodes);
    let out = "", plain = false;
    all.filter(holds).forEach((line, at) => {
      const aside = at > 0 && ASIDE.test(textOf(line));
      out += aside ? `<span class="example-aside">${line.trim()}</span>` : (plain ? "<br>" : "") + line;
      plain = !aside;
    });
    return out;
  }
  function headHtml(head) {
    if (!head || !textOf(head.html)) return "";
    const standard = head.standard ? " is-standard" : "";
    return head.small ? `<h5 class="layout-subheading${standard}">${head.html}</h5>` : `<h4 class="layout-heading${standard}">${head.html}</h4>`;
  }
  function body(block) {
    const lang = block.lang;
    if (block.type === "l-text") return paragraphs(block.html);
    if (block.type === "l-see") return block.see.length ? `<p class="layout-see">${seeHtml(block.see, lang)}</p>` : "";
    if (block.type === "l-note") return holds(block.html) ? `<div class="layout-note">${block.html}</div>` : "";
    if (block.type === "l-table") return holds(block.html) ? `<div class="layout-scroll">${block.html}</div>` : "";
    if (block.type === "l-raw") return block.html;
    if (["l-forms", "l-sense", "l-list"].includes(block.type)) {
      const items = block.items.filter(item => holds(item.html) || item.see.length);
      const marked = block.type === "l-list" && items.every(item => MARKED.test(textOf(item.html)));
      return items.length ? `<ul class="layout-${block.type.slice(2)}${marked ? " is-marked" : ""}">` + items.map(item =>
        `<li>${item.html}${item.see.length ? ` <span class="item-see">${seeHtml(item.see, lang)}</span>` : ""}</li>`).join("") + "</ul>" : "";
    }
    if (block.type === "l-relations") {
      const items = block.items.filter(item => textOf(item.link.html));
      return items.length ? '<ul class="layout-relations">' + items.map(item =>
        `<li><div class="relation-head"><a href="${esc(item.link.href)}">${item.link.html}</a>` +
        (textOf(item.meaning) ? `<span class="relation-meaning">${item.meaning}</span>` : "") + "</div>" +
        (textOf(item.text) ? `<p class="relation-text">${item.text}</p>` : "") + "</li>").join("") + "</ul>" : "";
    }
    if (block.type === "l-examples") {
      const items = block.items.filter(item => holds(item.ja) || holds(item.tr));
      return items.length ? `<ul class="${block.className || "inline-examples"}">` + items.map(item => "<li>" +
        (item.number ? `<span class="example-number">${item.number}</span>` : "") +
        (holds(item.ja) ? `<div class="example-japanese" lang="ja">${item.ja}</div>` : "") +
        (holds(item.tr) ? `<p class="example-english" lang="${esc(item.lang || (spanish ? "es" : "en"))}">${item.tr}</p>` : "") +
        (item.see.length ? `<p class="example-see">${seeHtml(item.see, lang)}</p>` : "") + "</li>").join("") + "</ul>" : "";
    }
    if (block.type === "l-series") {
      const items = block.items.filter(item => textOf(item.html));
      return items.length ? `<div class="layout-series">${block.head && textOf(block.head.html) ? `<h5 class="series-title">${block.head.html}</h5>` : ""}<ul>` +
        items.map(item => item.group ? `<li class="series-group">${item.html}</li>` : "<li>" + (item.level || "") +
          (item.href ? `<a href="${esc(item.href)}">${item.html}</a>` : `<span class="is-here">${item.html}</span>`) + (item.note || "") + "</li>").join("") + "</ul></div>" : "";
    }
    return "";
  }
  // Blocks that follow each other, as one laid-out text.
  function render(blocks) {
    const html = blocks.map(block => (block.type === "l-series" ? "" : headHtml(block.head)) + body(block)).join("");
    return html && `<div class="definition-field"><div class="source-prose" lang="${esc(blocks[0].lang)}"><div class="source-layout">${html}</div></div></div>`;
  }
  const is = block => block.type.startsWith("l-");
  const isBlank = block => !holds(body(block)) && !textOf(block.head?.html);

  // A new block, with the heading its kind usually has.
  const HEADS = {"l-forms": ["How it is formed", "Cómo se forma", "接続"], "l-sense": ["Meaning", "Significado", "意味"], "l-examples": ["Examples", "Ejemplos", "例文"]};
  function create(type, lang, blocks = []) {
    const block = {type, lang, head: null};
    const name = HEADS[type] && (lang === "ja" ? HEADS[type][2] : say(HEADS[type][0], HEADS[type][1]));
    if (name && !blocks.some(other => textOf(other.head?.html) === name)) block.head = newHead(name, lang);
    if (type === "l-title") block.head = newHead("", lang);
    if (type === "l-see") block.see = [];
    else if (type === "l-series" || type === "l-relations") block.items = [];
    else if (type === "l-examples") block.items = [{ja: "", tr: "", lang: "", see: []}];
    else if (["l-forms", "l-sense", "l-list"].includes(type)) block.items = [{html: "", see: []}];
    else if (type === "l-table") {
      const row = (tag, first) => `<tr><${first}><br></${first}><${tag}><br></${tag}></tr>`;
      block.html = `<table class="layout-table"><thead>${row("th", "th")}</thead><tbody>${row("td", "th")}${row("td", "th")}</tbody></table>`;
    } else block.html = "";
    return block;
  }

  // --- finding a grammar point -----------------------------------------------------------------
  let targets = null;
  const key = text => fold(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");
  function loadTargets() {
    targets ||= Promise.all([loadRecords(), MovedKeys.load().catch(() => ({lessons: {}}))]).then(([records, moved]) => [
      ...records.list.map(r => ({label: r.expression, note: r.reading && r.reading !== r.expression ? r.reading : "", about: key(r.summary || ""),
                                 names: [r.expression, ...(r.forms || []), ...(r.reading || "").split(" · ")].map(key).filter(Boolean), href: `${root}${edition}grammar/${r.key}/`})),
      ...Object.entries(moved.lessons || {}).filter(([, lesson]) => lesson.now.length).map(([id, lesson]) => {
        const label = lesson.title[spanish ? 1 : 0];
        return {label, note: lesson.label.replace(/ [—(].*$/, ""), about: "", names: [...new Set([...lesson.title, ...lesson.now.map(place => place[1])].map(key))],
                href: `${root}${edition}grammar/${lesson.now[0][0]}/#row=${id}`, lesson: true};
      }),
    ]).catch(error => { targets = null; throw error; });
    return targets;
  }
  // The grammar points first and then the lessons and posts of the sources, the closest names first.
  function search(all, query) {
    const wanted = key(query);
    if (!wanted) return [];
    const found = [];
    for (const target of all) {
      let score = 9;
      for (const name of target.names) score = Math.min(score, name === wanted ? 0 : name.startsWith(wanted) ? 1 : name.includes(wanted) ? 2 : 9);
      if (score === 9 && wanted.length > 2 && target.about.includes(wanted)) score = 3;
      if (score < 9) found.push([score, target.label.length, target]);
    }
    found.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const of = lesson => found.map(row => row[2]).filter(target => !!target.lesson === lesson);
    return [...of(false).slice(0, 6), ...of(true).slice(0, 10)];
  }
  // A search box for grammar points; `pick` receives {href, html, label}.
  function picker(pick, close) {
    const box = element("div", "se-picker");
    const input = element("input", "se-input");
    input.type = "search";
    input.placeholder = say("Find a grammar point: てくる, aunque…", "Busca una gramática: てくる, aunque…");
    input.setAttribute("aria-label", say("Find a grammar point", "Buscar una gramática"));
    const done = element("button", "se-tool", say("Done", "Listo"));
    done.type = "button";
    done.addEventListener("click", close);
    const list = element("ul", "se-picker-list");
    const row = element("div", "se-picker-row");
    row.append(input, done);
    box.append(row, list);
    let found = [], at = 0;
    const mark = () => [...list.children].forEach((li, k) => { li.classList.toggle("active", k === at); if (k === at) li.scrollIntoView({block: "nearest"}); });
    const choose = target => { pick({href: target.href, html: esc(target.label), label: target.label}); input.value = ""; draw(); input.focus(); };
    async function draw() {
      const query = input.value;
      let all;
      try { all = await loadTargets(); } catch { list.replaceChildren(element("li", "se-picker-none", say("The list of grammar points could not be loaded.", "No se pudo cargar la lista de gramáticas."))); return; }
      if (query !== input.value) return;
      found = search(all, query);
      at = 0;
      list.replaceChildren(...found.map(target => {
        const li = element("li");
        const choice = element("button", "se-picker-item");
        choice.type = "button";
        const name = element("span", "se-picker-name", target.label);
        choice.append(name, element("span", "se-picker-note", target.lesson ? target.note : [target.note, say("grammar page", "página de la gramática")].filter(Boolean).join(" · ")));
        choice.addEventListener("click", () => choose(target));
        li.append(choice);
        return li;
      }));
      if (query.trim() && !found.length) list.append(element("li", "se-picker-none", say("Nothing found.", "No hay resultados.")));
      mark();
    }
    input.addEventListener("input", draw);
    box.addEventListener("keydown", event => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); return; }
      if (event.target !== input || event.isComposing) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        at = Math.max(0, Math.min(found.length - 1, at + (event.key === "ArrowDown" ? 1 : -1)));
        mark();
      } else if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) { event.preventDefault(); if (found[at]) choose(found[at]); }
    });
    loadTargets().catch(() => {});
    queueMicrotask(() => input.focus());   // once it is on the page, before the next key
    return box;
  }

  // --- the controls ----------------------------------------------------------------------------
  // `ui` has the editor's own button(), rich() and changed() (redraws the preview).
  function moveTools(ui, list, at, redraw, removeTitle) {
    const side = element("div", "se-example-tools");
    const swap = (from, to) => { list.splice(to, 0, list.splice(from, 1)[0]); redraw(to); ui.changed(); };
    const up = ui.button("se-tool", "↑", say("Move up", "Subir"), () => swap(at, at - 1));
    up.disabled = at === 0;
    const down = ui.button("se-tool", "↓", say("Move down", "Bajar"), () => swap(at, at + 1));
    down.disabled = at === list.length - 1;
    side.append(up, down, ui.button("se-tool danger", "×", removeTitle, () => { list.splice(at, 1); redraw(Math.min(at, list.length - 1)); ui.changed(); }));
    return side;
  }
  // The references of an example, an item or a block: one chip each, and the search to add more.
  function seeRow(ui, see, {always = false} = {}) {
    const row = element("div", "se-see");
    let open = null;
    const add = ui.button("se-add", "＋ " + KINDS["l-see"], say("Add a link to a grammar point", "Añadir un enlace a una gramática"), () => {
      if (open) return shut();
      open = picker(target => {
        if (see.some(one => one.href === target.href)) return toast(say("It is already there.", "Ya está."), [], 2000);
        see.push({href: target.href, html: target.html});
        draw();
        ui.changed();
      }, shut);
      row.append(open);
    });
    function shut() { open?.remove(); open = null; add.focus(); }
    function draw() {
      for (const chip of row.querySelectorAll(":scope > .se-chip, :scope > .se-kind")) chip.remove();
      const chips = see.map((one, at) => {
        const chip = element("span", "se-chip", textOf(one.html));
        chip.append(ui.button("se-chip-x", "×", say("Remove", "Quitar") + ": " + textOf(one.html), () => { see.splice(at, 1); draw(); ui.changed(); }));
        return chip;
      });
      if (see.length && !always) chips.unshift(element("span", "se-kind", KINDS["l-see"]));
      add.before(...chips);
    }
    row.append(add);
    draw();
    return row;
  }
  function itemList(ui, items, draw, blank, addLabel, removeTitle, className = "") {
    const list = element("ol", "se-examples " + className);
    const redraw = (focus = -1) => {
      list.replaceChildren(...items.map((item, at) => {
        const li = element("li", "se-example");
        const texts = element("div", "se-example-texts");
        texts.append(...draw(item, at));
        li.append(texts, moveTools(ui, items, at, redraw, removeTitle));
        if (at === focus) queueMicrotask(() => li.querySelector(".se-rich, input")?.focus());
        return li;
      }));
    };
    redraw();
    const more = addLabel && ui.button("se-add", "＋ " + addLabel, "", () => { items.push(blank()); redraw(items.length - 1); ui.changed(); });
    return {list, more, redraw};
  }
  // Rows and columns of a table, where the cursor is (or at the end).
  function tableTools(ui, box) {
    const tools = element("div", "se-table-tools");
    const cell = () => { const node = getSelection().anchorNode; const at = node && (node.nodeType === 1 ? node : node.parentElement)?.closest("td, th"); return at && box.contains(at) ? at : null; };
    const act = change => () => { const table = box.querySelector("table"); if (!table || !table.rows.length) return; change(table, cell()); box.dispatchEvent(new Event("input", {bubbles: true})); };
    const empty = node => { const copy = node.cloneNode(false); copy.innerHTML = "<br>"; return copy; };
    const tool = (text, title, change) => { const node = ui.button("se-tool", text, title, act(change)); node.addEventListener("mousedown", event => event.preventDefault()); return node; };
    tools.append(
      tool("＋ " + say("Row", "Fila"), say("Add a row under the one you are in", "Añadir una fila debajo de donde estás"), (table, at) => {
        const rows = [...(table.tBodies[0] || table).rows];
        const from = at && at.closest("tbody") ? at.parentElement : rows[rows.length - 1] || table.rows[0];
        const row = document.createElement("tr");
        row.append(...[...from.cells].map(empty));
        if (from.closest("thead")) (table.tBodies[0] || table.createTBody()).prepend(row); else from.after(row);
      }),
      tool("＋ " + say("Column", "Columna"), say("Add a column after the one you are in", "Añadir una columna después de donde estás"), (table, at) => {
        const index = at ? at.cellIndex : Infinity;
        for (const row of table.rows) { const cells = [...row.cells], from = cells[Math.min(index, cells.length - 1)]; const copy = empty(from.cellIndex === 0 && cells[1] ? cells[1] : from); from.after(copy); }
      }),
      tool("− " + say("Row", "Fila"), say("Remove the row you are in", "Quitar la fila donde estás"), (table, at) => {
        if (!at) return toast(say("Click in the row first.", "Haz clic primero en la fila."), [], 2500);
        if (table.rows.length > 1) at.parentElement.remove();
      }),
      tool("− " + say("Column", "Columna"), say("Remove the column you are in", "Quitar la columna donde estás"), (table, at) => {
        if (!at) return toast(say("Click in the column first.", "Haz clic primero en la columna."), [], 2500);
        const index = at.cellIndex;
        if (table.rows[0].cells.length > 1) for (const row of [...table.rows]) row.cells[index]?.remove();
      }),
    );
    return tools;
  }
  // The heading of a block: its text and, except for a series, its size.
  function headControls(ui, block, input) {
    const label = input(textOf(block.head?.html), value => {
      const small = block.head?.small ?? false;
      block.head = value.trim() || block.type === "l-title" ? newHead(value.trim(), block.lang, small) : null;
      size.disabled = !block.head;
    }, block.type === "l-series" ? say("Title, e.g. Series of 「こと」", "Título, p. ej. Serie de 「こと」") : say("Heading (optional)", "Título (opcional)"));
    label.classList.add("se-block-label");
    label.setAttribute("aria-label", say("Heading", "Título"));
    const size = ui.button("se-tool", block.head?.small ? "t" : "T", say("Main or secondary heading", "Título principal o secundario"), () => {
      if (!block.head) return;
      block.head.small = !block.head.small;
      size.textContent = block.head.small ? "t" : "T";
    });
    size.disabled = !block.head;
    return block.type === "l-series" ? [label] : [label, size];
  }
  function controls(ui, block) {
    const {rich} = ui;
    const edited = (item, name) => html => { item[name] = lines(html); };
    if (block.type === "l-title") return [];
    if (block.type === "l-text") return [rich(block.html, html => { block.html = html; }, {lang: block.lang, placeholder: say("Write here…", "Escribe aquí…")})];
    if (block.type === "l-note") return [rich(block.html, html => { block.html = html; }, {lang: block.lang, breaks: true, placeholder: say("A note that stands out", "Una nota destacada")})];
    if (block.type === "l-see") return [seeRow(ui, block.see, {always: true})];
    if (block.type === "l-table") {
      const box = rich(block.html, html => { block.html = html; }, {lang: block.lang, breaks: true});
      box.classList.add("se-table");
      return [tableTools(ui, box), box];
    }
    if (block.type === "l-examples") {
      const {list, more} = itemList(ui, block.items, (item, at) => {
        const ja = rich(item.ja, edited(item, "ja"), {lang: "ja", breaks: true, placeholder: say("Japanese sentence (ふ adds furigana)", "Frase en japonés (ふ añade furigana)")});
        ja.classList.add("line");
        ja.setAttribute("aria-label", say(`Example ${at + 1}, Japanese`, `Ejemplo ${at + 1}, japonés`));
        const tr = rich(item.tr, edited(item, "tr"), {breaks: true, placeholder: say("Translation", "Traducción")});
        tr.classList.add("se-translation");
        tr.setAttribute("aria-label", say(`Example ${at + 1}, translation`, `Ejemplo ${at + 1}, traducción`));
        return [ja, tr, seeRow(ui, item.see)];
      }, () => ({ja: "", tr: "", lang: "", see: []}), say("Example", "Ejemplo"), say("Remove this example", "Quitar este ejemplo"));
      return [list, more];
    }
    if (block.type === "l-series" || block.type === "l-relations") {
      const compared = block.type === "l-relations";
      const box = element("div", "se-series");
      const {list, redraw} = itemList(ui, block.items, compared ? item => {
        const name = element("div", "se-relation-name", textOf(item.link.html));
        const meaning = rich(item.meaning, html => { item.meaning = html; }, {lang: block.lang, breaks: true, placeholder: say("What it means", "Qué significa")});
        meaning.classList.add("line");
        meaning.setAttribute("aria-label", say("Meaning of ", "Significado de ") + name.textContent);
        const text = rich(item.text, html => { item.text = html; }, {lang: block.lang, breaks: true, placeholder: say("How they differ", "En qué se diferencian")});
        text.setAttribute("aria-label", say("Comparison with ", "Comparación con ") + name.textContent);
        return [name, meaning, text];
      } : item => {
        const name = element("input", "se-input");
        name.value = textOf(item.html);
        name.setAttribute("aria-label", say("Name shown", "Nombre que se muestra"));
        name.addEventListener("input", () => { item.html = esc(name.value); });
        if (item.group) name.title = say("The title of a group", "Título de un grupo");
        else if (!item.href) name.title = say("Without a link: this explanation itself", "Sin enlace: es esta misma explicación");
        return [name];
      }, null, "", compared ? say("Remove this comparison", "Quitar esta comparación") : say("Remove it from the series", "Quitarla de la serie"), compared ? "" : "se-series-list");
      let open = null;
      const shut = () => { open?.remove(); open = null; };
      const add = ui.button("se-add", "＋ " + say("Grammar point", "Gramática"), compared ? say("Add a grammar point to compare", "Añadir una gramática para comparar") : say("Add a grammar point to the series", "Añadir una gramática a la serie"), () => {
        if (open) return shut();
        open = picker(target => {
          if (block.items.some(one => (one.link || one).href === target.href)) return toast(say("It is already there.", "Ya está."), [], 2000);
          const link = {href: target.href, html: target.html};
          block.items.push(compared ? {link, meaning: "", text: ""} : link);
          redraw();
          ui.changed();
        }, shut);
        box.append(open);
      });
      box.append(list, add);
      return [box];
    }
    if (block.items) {
      const hint = {"l-forms": say("e.g. Verb (dictionary form) + なり", "p. ej. Verbo (forma de diccionario) + なり"), "l-sense": say("What it means", "Qué significa"), "l-list": say("Item", "Elemento")}[block.type];
      const {list, more} = itemList(ui, block.items, item => {
        const text = rich(item.html, html => { item.html = html; }, {lang: block.lang, breaks: true, placeholder: hint});
        text.classList.add("se-item");
        return block.type === "l-list" ? [text, seeRow(ui, item.see)] : [text];
      }, () => ({html: "", see: []}), {"l-forms": say("Form", "Forma"), "l-sense": say("Meaning", "Significado"), "l-list": say("Item", "Elemento")}[block.type], say("Remove", "Quitar"));
      return [list, more];
    }
    const box = rich(block.html, html => { block.html = html; }, {lang: block.lang});
    box.classList.add("se-raw-text");
    return [box];
  }
  const ADD = [["l-text", "A paragraph or more", "Uno o más párrafos"], ["l-title", "A heading on its own", "Un título suelto"], ["l-forms", "How the form attaches", "Con qué se une la forma"],
               ["l-sense", "What it means", "Qué significa"], ["l-examples", "Sentences with their translation and links", "Frases con su traducción y sus repasos"], ["l-list", "A bulleted list", "Una lista con viñetas"],
               ["l-table", "Rows and columns", "Filas y columnas"], ["l-note", "A text that stands out", "Un texto destacado"], ["l-see", "Links to grammar points", "Enlaces a otras gramáticas"],
               ["l-series", "A titled box of grammar points", "Un recuadro con título y gramáticas"],
               ["l-relations", "Synonyms, antonyms or related grammar, and how they differ", "Sinónimos, antónimos o gramática relacionada, y en qué se diferencian"]].map(([type, en, es]) => ({type, name: KINDS[type], help: say(en, es)}));
  return {KINDS, ADD, is, isBlank, parse, render, create, newHead, headControls, controls, seeRow, picker, links, seeHtml, textOf};
})();
