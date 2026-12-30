"use strict";
// Edit mode (M): make a grammar page's sources your own. Every explanation opens in an editor
// (title, level, register, text blocks with bold, lists, furigana and links, example
// sentences with their translations, pictures), and explanations can be added, removed and
// reordered, in the page's sources or in sources of your own. Everything stays in this
// browser, per edition, and any explanation can be restored to the original.
// Builds on site.js (Edits, EditState, cleanHtml, placeHtml, addOwnSource, Images, toast, ...).
// The explanation editor, on a grammar page (edit mode) or in a dialog (a source's list):
// an explanation as a model (title, level, register, blocks) and the form that edits it.
const SenseEditor = (() => {
  const say = (en, es) => (spanish ? es : en);
  const LEVEL_NAMES = ["N5", "N4", "N3", "N2", "N1"];
  const esc = text => String(text ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const textOf = html => String(html || "").replace(/<rt>.*?<\/rt>|<[^>]+>/gs, "").replace(/&nbsp;/g, " ").trim();
  const button = (className, text, title, action) => {
    const node = element("button", className, text);
    node.type = "button";
    if (title) { node.title = title; if (text.length <= 2) node.setAttribute("aria-label", title); }
    node.addEventListener("click", action);
    return node;
  };

  // --- an explanation as a model: title, level, register and blocks ---------------------------
  function rawName(node) {
    if (node.matches(".ninjal-entry")) return say("NINJAL entry", "Ficha NINJAL");
    if (node.matches(".also-filed")) return say("“Also filed under” note", "Nota «también la registra»");
    if (node.matches("details.original")) return say("Original source text", "Texto original de la fuente");
    if (node.matches("figure")) return say("Figure", "Figura");
    return say("Block", "Bloque");
  }
  function parse(html) {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
    const box = doc.body.firstChild;
    for (const node of box.querySelectorAll(".example-ask, .sense-ask, .sense-pen, .edit-chip, .sense-tools")) node.remove();
    const model = {title: "", links: "", level: "", register: "", badges: "", blocks: []};
    for (const node of [...box.childNodes]) {
      if (node.nodeType === 3) {
        if (node.textContent.trim()) model.blocks.push({type: "field", label: "", lang: "", html: esc(node.textContent.trim())});
        continue;
      }
      if (node.nodeType !== 1) continue;
      if (node.matches("h3.sense-heading")) { model.title = node.textContent.trim(); continue; }
      if (node.matches("a.upstream-link") && !model.blocks.length) { model.links += node.outerHTML; continue; }
      if (node.matches(".sense-meta")) {
        const level = node.querySelector(".level");
        const register = node.querySelector(".register");
        model.level = level ? level.textContent.trim() : "";
        model.register = register ? register.textContent.trim() : "";
        for (const part of node.querySelectorAll(".level, .register")) part.remove();
        model.badges = node.innerHTML.trim();
        continue;
      }
      const laid = node.matches(".definition-field") && !node.querySelector(":scope > h4") && node.querySelector(":scope > .source-prose > .source-layout:only-child");
      if (laid) { model.blocks.push(...LayoutBlocks.parse(laid, laid.parentElement.getAttribute("lang") || "")); continue; }
      if (node.matches(".definition-field")) {
        const label = node.querySelector(":scope > h4");
        const prose = node.querySelector(":scope > .source-prose");
        model.blocks.push({type: "field", label: label ? label.textContent.trim() : "", lang: prose ? prose.getAttribute("lang") || "" : "",
                           html: prose ? prose.innerHTML : node.innerHTML});
        continue;
      }
      if (node.matches(".examples")) {
        const heading = node.querySelector(":scope > h4");
        let label = "";
        if (heading) { const copy = heading.cloneNode(true); copy.querySelector("span")?.remove(); label = copy.textContent.trim(); }
        const items = [...node.querySelectorAll(":scope > ol > li, :scope > ul > li")].map(li => {
          const ja = li.querySelector(".example-japanese");
          const translation = li.querySelector(".example-english");
          return {ja: ja ? ja.innerHTML : li.innerHTML, tr: translation ? translation.textContent.trim() : "", lang: translation ? translation.getAttribute("lang") || "" : "",
                  see: LayoutBlocks.links(li.querySelector(":scope > .example-see"))};
        });
        model.blocks.push({type: "examples", label, items});
        continue;
      }
      if (node.matches("figure") && node.querySelectorAll("img").length === 1 && !node.querySelector("figcaption *")) {
        const img = node.querySelector("img");
        const caption = node.querySelector("figcaption");
        model.blocks.push({type: "image", src: img.getAttribute("src") || "", alt: img.getAttribute("alt") || "", caption: caption ? caption.textContent.trim() : "",
                           className: node.getAttribute("class") || "illustration", width: img.getAttribute("width") || "", height: img.getAttribute("height") || ""});
        continue;
      }
      if (node.matches("p, ul, ol, blockquote, table, div:not([class])")) {
        model.blocks.push({type: "field", label: "", lang: node.getAttribute("lang") || "", html: node.outerHTML});
        continue;
      }
      model.blocks.push({type: "raw", html: node.outerHTML, name: rawName(node)});
    }
    return model;
  }
  function render(model) {
    let html = model.title.trim() ? `<h3 class="sense-heading">${esc(model.title.trim())}</h3>` : "";
    html += model.links || "";
    const level = LEVEL_NAMES.includes(model.level) ? `<span class="level ${model.level.toLowerCase()}">${model.level}</span>` : "";
    const register = model.register.trim() ? `<span class="register">${esc(model.register.trim())}</span>` : "";
    html += `<div class="sense-meta">${level}${register}${model.badges || ""}</div>`;
    for (let at = 0; at < model.blocks.length; at++) {
      const block = model.blocks[at];
      if (LayoutBlocks.is(block)) {   // the ones that follow it are part of the same text
        const run = [block];
        while (at + 1 < model.blocks.length && LayoutBlocks.is(model.blocks[at + 1])) run.push(model.blocks[++at]);
        html += LayoutBlocks.render(run);
      } else if (block.type === "field") {
        if (!textOf(block.html) && !/<img\b/i.test(block.html)) continue;
        html += `<div class="definition-field">${block.label.trim() ? `<h4>${esc(block.label.trim())}</h4>` : ""}` +
                `<div class="source-prose"${block.lang ? ` lang="${esc(block.lang)}"` : ""}>${block.html}</div></div>`;
      } else if (block.type === "examples") {
        const items = block.items.filter(item => textOf(item.ja) || item.tr.trim());
        if (!items.length) continue;
        html += `<div class="examples"><h4>${esc(block.label.trim() || say("In context", "Ejemplos"))} <span>${items.length}${say(" examples", "")}</span></h4><ol>` +
          items.map(item => `<li><div class="example-japanese" lang="ja">${item.ja}</div>` +
            (item.tr.trim() ? `<p class="example-english" lang="${esc(item.lang || (spanish ? "es" : "en"))}">${esc(item.tr.trim())}</p>` : "") +
            (item.see?.length ? `<p class="example-see">${LayoutBlocks.seeHtml(item.see, "")}</p>` : "") + "</li>").join("") +
          "</ol></div>";
      } else if (block.type === "image") {
        if (!block.src) continue;
        html += `<figure class="${esc(block.className || "illustration")}"><img src="${esc(block.src)}" alt="${esc(block.alt || block.caption || "")}"` +
                (block.width ? ` width="${esc(block.width)}"` : "") + (block.height ? ` height="${esc(block.height)}"` : "") + ` loading="lazy" decoding="async">` +
                (block.caption.trim() ? `<figcaption>${esc(block.caption.trim())}</figcaption>` : "") + "</figure>";
      } else html += block.html;
    }
    return cleanHtml(html);
  }
  const blank = () => ({title: "", links: "", level: "", register: "", badges: "",
                        blocks: [{...LayoutBlocks.create("l-text", spanish ? "es" : "en"), head: LayoutBlocks.newHead(say("Explanation", "Explicación"), spanish ? "es" : "en")}]});
  const isEmpty = model => {
    const body = render({...model, title: "", level: "", register: "", badges: "", links: ""}).replace('<div class="sense-meta"></div>', "");
    return !model.title.trim() && !textOf(body) && !/<img\b/i.test(body);
  };

  // The form: `original` ({html, level}) offers starting again from it; onCommit and onCancel
  // are called on Save (Ctrl+Enter) and Cancel (Esc). Returns the form and whether it changed.
  function form({model, original = null, fresh = false, onCommit, onCancel}) {
    const initial = JSON.stringify(model);
    let lastRich = null;

    const form = element("form", "sense-editor");
    form.noValidate = true;
    form.setAttribute("aria-label", say("Edit explanation", "Editar explicación"));
    // The formatting bar acts on the text box you were in.
    const bar = element("div", "se-toolbar");
    bar.setAttribute("role", "toolbar");
    const tool = (text, title, action, className = "") => {
      const node = button("se-tool " + className, text, title, () => { if (!lastRich) return toast(say("Click in a text first.", "Haz clic primero en un texto."), [], 2500); lastRich.focus(); action(); });
      node.addEventListener("mousedown", event => event.preventDefault());
      return node;
    };
    const command = (name, value = null) => () => document.execCommand(name, false, value);
    bar.append(
      tool("B", say("Bold (Ctrl+B)", "Negrita (Ctrl+B)"), command("bold"), "bold"),
      tool("I", say("Italic (Ctrl+I)", "Cursiva (Ctrl+I)"), command("italic"), "italic"),
      tool("U", say("Underline (Ctrl+U)", "Subrayado (Ctrl+U)"), command("underline"), "underline"),
      tool("S", say("Strike through", "Tachar"), command("strikeThrough"), "strike"),
      tool("▮", say("Highlight (again to remove)", "Resaltar (otra vez para quitar)"), highlight, "mark"),
      element("span", "se-sep"),
      tool("•", say("Bulleted list", "Lista con viñetas"), command("insertUnorderedList")),
      tool("1.", say("Numbered list", "Lista numerada"), command("insertOrderedList")),
      element("span", "se-sep"),
      tool("ふ", say("Furigana: select a word and give its reading (on a word that has it: change or remove it)", "Furigana: selecciona una palabra y escribe su lectura (sobre una que ya la tiene: cambiarla o quitarla)"), furigana, "ruby"),
      tool("🔗", say("Link (on a link: change or remove it)", "Enlace (sobre un enlace: cambiarlo o quitarlo)"), link),
      tool("📖", say("Link to a grammar point of Shiori", "Enlace a una gramática de Shiori"), grammarLink),
      tool("⌫", say("Clear formatting", "Quitar formato"), command("removeFormat")),
      element("span", "se-sep"),
      tool("↶", say("Undo (Ctrl+Z)", "Deshacer (Ctrl+Z)"), command("undo")),
      tool("↷", say("Redo (Ctrl+Y)", "Rehacer (Ctrl+Y)"), command("redo")),
    );
    form.append(bar);
    // The editor on the left, and how the explanation will look on the right (or below, when
    // there is no room); the preview follows every change.
    const grid = element("div", "se-grid");
    const main = element("div", "se-main");
    const preview = element("aside", "se-preview");
    preview.setAttribute("aria-label", say("Preview", "Vista previa"));
    const mock = element("div", "sense");
    const mockSection = element("div", "source-section se-preview-section");
    mockSection.append(mock);
    preview.append(element("p", "se-preview-label", say("Preview · this is how it will look", "Vista previa · así se verá")), mockSection);
    grid.append(main, preview);
    form.append(grid);
    let previewOn = Prefs.get("editorPreview", true) !== false;
    let previewTimer = 0;
    const drawPreview = () => {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        if (!previewOn) return;
        placeHtml(mock, render(model));
        if (!mock.textContent.trim() && !mock.querySelector("img")) mock.replaceChildren(element("p", "qe-help", say("Write something to see it here.", "Escribe algo para verlo aquí.")));
      }, 120);
    };
    const previewToggle = button("se-tool se-preview-toggle", "👁 " + say("Preview", "Vista previa"), say("Show or hide how it will look", "Mostrar u ocultar cómo se verá"), () => setPreview(!previewOn, true));
    previewToggle.addEventListener("mousedown", event => event.preventDefault());
    bar.append(element("span", "qe-spacer"), previewToggle);
    function setPreview(on, remember = false) {
      previewOn = on;
      if (remember) Prefs.set("editorPreview", on);
      preview.hidden = !on;
      form.classList.toggle("with-preview", on);
      previewToggle.setAttribute("aria-pressed", String(on));
      form.closest(".modal")?.classList.toggle("xwide", on);
      document.body.classList.toggle("se-wide", on && !!form.closest(".entry-content"));
      if (on) drawPreview();
    }
    for (const type of ["input", "change", "click"]) form.addEventListener(type, drawPreview);
    form.setPreview = setPreview;
    // Once the form is on the page (its place decides the layout).
    requestAnimationFrame(() => setPreview(previewOn));

    const field = (label, control, className = "") => { const box = element("label", "se-field " + className); box.append(element("span", "se-label", label), control); return box; };
    const input = (value, onInput, placeholder = "") => {
      const node = element("input", "se-input");
      node.value = value || "";
      node.placeholder = placeholder;
      node.addEventListener("input", () => onInput(node.value));
      return node;
    };
    // A rich text box: its HTML is read back with your pictures' "img:" addresses.
    const read = node => {
      const copy = node.cloneNode(true);
      for (const img of copy.querySelectorAll("img[data-ref]")) { img.setAttribute("src", img.dataset.ref); img.removeAttribute("data-ref"); }
      return copy.innerHTML;
    };
    const rich = (html, onInput, {lang = "", line = false, breaks = false, placeholder = ""} = {}) => {
      const node = element("div", "se-rich" + (line ? " line" : ""));
      node.contentEditable = "true";
      node.spellcheck = false;
      node.setAttribute("role", "textbox");
      if (!line) node.setAttribute("aria-multiline", "true");
      if (lang) node.lang = lang;
      if (placeholder) node.dataset.placeholder = placeholder;
      placeHtml(node, html || "");
      node.addEventListener("focus", () => { lastRich = node; });
      node.addEventListener("input", () => onInput(read(node)));
      node.addEventListener("paste", event => {
        event.preventDefault();
        const text = (event.clipboardData || window.clipboardData).getData("text/plain");
        document.execCommand("insertText", false, line ? text.replace(/\s*\n\s*/g, " ") : text);
      });
      node.addEventListener("drop", event => event.preventDefault());
      // In a sentence or an item, Enter starts a new line of it, not a paragraph.
      if (breaks) node.addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing && !event.ctrlKey && !event.metaKey) { event.preventDefault(); document.execCommand("insertLineBreak"); } });
      if (line) node.addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing && !event.ctrlKey && !event.metaKey) event.preventDefault(); });
      return node;
    };
    const head = element("div", "se-head");
    const levelSelect = element("select", "se-input");
    for (const [value, label] of [["", say("No level", "Sin nivel")], ...LEVEL_NAMES.map(level => [level, level])]) levelSelect.append(Object.assign(element("option", "", label), {value}));
    levelSelect.value = model.level;
    levelSelect.addEventListener("change", () => { model.level = levelSelect.value; });
    head.append(field(say("Title", "Título"), input(model.title, value => { model.title = value; }, say("Optional, e.g. “Usage 2: with nouns”", "Opcional, p. ej. «Uso 2: con sustantivos»")), "grow"),
                field(say("Level", "Nivel"), levelSelect),
                field(say("Register", "Registro"), input(model.register, value => { model.register = value; }, say("e.g. formal", "p. ej. formal"))));
    main.append(head);
    const blocks = element("div", "se-blocks");
    main.append(blocks);

    const ui = {button, rich, changed: () => drawPreview()};
    // The kinds of block that can be added, at a place among the others.
    function addRow(place, after = () => {}) {
      const row = element("div", "se-adds");
      const put = block => { const at = place(); model.blocks.splice(at, 0, block); after(); drawBlocks(at); drawPreview(); };
      const lang = () => model.blocks.find(LayoutBlocks.is)?.lang || (spanish ? "es" : "en");
      row.append(...LayoutBlocks.ADD.map(({type, name, help}) => button("se-add", "＋ " + name, help, () => put(LayoutBlocks.create(type, lang(), model.blocks)))),
                 button("se-add", "＋ " + say("Picture", "Imagen"), say("A picture from the web, by its address", "Una imagen de la web, por su dirección"),
                        () => put({type: "image", src: "", alt: "", caption: "", className: "illustration", width: "", height: ""})));
      return row;
    }
    function drawBlocks(focus = -1) {
      blocks.replaceChildren();
      model.blocks.forEach((block, at) => {
        const card = element("div", "se-block se-" + block.type);
        const top = element("div", "se-block-head");
        const laid = LayoutBlocks.is(block);
        const kind = laid ? LayoutBlocks.KINDS[block.type] : {field: say("Text", "Texto"), examples: say("Examples", "Ejemplos"), image: say("Picture", "Imagen")}[block.type] || block.name || say("Block", "Bloque");
        top.append(element("span", "se-kind", kind));
        if (laid && block.type !== "l-raw") top.append(...LayoutBlocks.headControls(ui, block, input));
        else if (block.type === "field" || block.type === "examples") {
          const label = input(block.label, value => { block.label = value; },
            block.type === "field" ? say("Heading (optional), e.g. Meaning", "Encabezado (opcional), p. ej. Significado") : say("In context", "Ejemplos"));
          label.classList.add("se-block-label");
          label.setAttribute("aria-label", say("Heading", "Encabezado"));
          top.append(label);
        } else top.append(element("span", "qe-spacer"));
        const up = button("se-tool", "↑", say("Move up", "Subir"), () => { model.blocks.splice(at - 1, 0, model.blocks.splice(at, 1)[0]); drawBlocks(at - 1); });
        up.disabled = at === 0;
        const down = button("se-tool", "↓", say("Move down", "Bajar"), () => { model.blocks.splice(at + 1, 0, model.blocks.splice(at, 1)[0]); drawBlocks(at + 1); });
        down.disabled = at === model.blocks.length - 1;
        const remove = button("se-tool danger", "🗑", say("Remove this block", "Quitar este bloque"), () => {
          if (laid ? !LayoutBlocks.isBlank(block) : block.type !== "field" || textOf(block.html)) { if (!confirm(say("Remove this block?", "¿Quitar este bloque?"))) return; }
          model.blocks.splice(at, 1);
          drawBlocks(Math.min(at, model.blocks.length - 1));
        });
        let row = null;
        const insert = button("se-tool", "＋", say("Add a block after this one", "Añadir un bloque después de este"), () => {
          if (row) { row.remove(); row = null; } else { row = addRow(() => at + 1); card.after(row); }
          insert.setAttribute("aria-expanded", String(!!row));
        });
        top.append(up, down, insert, remove);
        card.append(top);
        if (laid) card.append(...LayoutBlocks.controls(ui, block));
        else if (block.type === "field") {
          card.append(rich(block.html, html => { block.html = html; }, {lang: block.lang, placeholder: say("Write here…", "Escribe aquí…")}));
        } else if (block.type === "examples") {
          const list = element("ol", "se-examples");
          const drawItems = (focusItem = -1) => {
            list.replaceChildren();
            block.items.forEach((item, k) => {
              const li = element("li", "se-example");
              const ja = rich(item.ja, html => { item.ja = html; }, {lang: "ja", line: true, placeholder: say("Japanese sentence (ふ adds furigana)", "Frase en japonés (ふ añade furigana)")});
              ja.setAttribute("aria-label", say(`Example ${k + 1}, Japanese`, `Ejemplo ${k + 1}, japonés`));
              const tr = input(item.tr, value => { item.tr = value; }, say("Translation", "Traducción"));
              tr.setAttribute("aria-label", say(`Example ${k + 1}, translation`, `Ejemplo ${k + 1}, traducción`));
              const side = element("div", "se-example-tools");
              const up_ = button("se-tool", "↑", say("Move up", "Subir"), () => { block.items.splice(k - 1, 0, block.items.splice(k, 1)[0]); drawItems(k - 1); });
              up_.disabled = k === 0;
              const down_ = button("se-tool", "↓", say("Move down", "Bajar"), () => { block.items.splice(k + 1, 0, block.items.splice(k, 1)[0]); drawItems(k + 1); });
              down_.disabled = k === block.items.length - 1;
              const out = button("se-tool danger", "×", say("Remove this example", "Quitar este ejemplo"), () => { block.items.splice(k, 1); drawItems(Math.min(k, block.items.length - 1)); });
              side.append(up_, down_, out);
              const texts = element("div", "se-example-texts");
              texts.append(ja, tr, LayoutBlocks.seeRow(ui, item.see ||= []));
              li.append(texts, side);
              list.append(li);
              if (k === focusItem) setTimeout(() => ja.focus(), 0);
            });
          };
          drawItems();
          const more = button("se-add", "＋ " + say("Example", "Ejemplo"), "", () => { block.items.push({ja: "", tr: "", lang: spanish ? "es" : "en", see: []}); drawItems(block.items.length - 1); });
          card.append(list, more);
        } else if (block.type === "image") {
          const preview = element("div", "se-image-preview");
          const drawPreview = () => {
            preview.replaceChildren();
            if (!block.src) { preview.append(element("span", "qe-help", say("No picture yet.", "Aún no hay imagen."))); return; }
            placeHtml(preview, `<img src="${esc(block.src)}" alt="">`);
          };
          const url = input(/^img:/.test(block.src) ? "" : block.src, value => { block.src = value.trim(); block.width = block.height = ""; drawPreview(); }, "https://…");
          const sources = element("div", "se-image-source");
          sources.append(field(say("Web address", "Dirección web"), url, "grow"));
          card.append(sources, field(say("Caption (optional)", "Pie (opcional)"), input(block.caption, value => { block.caption = value; })), preview);
          drawPreview();
        } else {
          // A part with its own layout (a NINJAL entry, a figure…): its text is edited in place.
          const box = rich(block.html, html => { block.html = html; });
          box.classList.add("se-raw-text");
          card.append(box, element("p", "qe-help", say("Edit its text right here; its layout is kept.", "Edita su texto aquí mismo; se conserva su formato.")));
        }
        blocks.append(card);
        if (at === focus) setTimeout(() => card.querySelector(".se-rich, input, button")?.focus({preventScroll: false}), 0);
      });
      if (!model.blocks.length) blocks.append(element("p", "qe-help", say("No blocks: add a text, examples or a picture.", "Sin bloques: añade un texto, ejemplos o una imagen.")));
    }
    drawBlocks();
    main.append(addRow(() => model.blocks.length));
    const foot = element("div", "se-foot");
    if (!fresh && original) foot.append(button("notes-link", "↺ " + say("Start again from the original", "Volver a empezar desde el original"), "", () => {
      if (!confirm(say("Replace what is in the editor with the original text?", "¿Reemplazar lo que hay en el editor por el texto original?"))) return;
      Object.assign(model, parse(original.html), {level: original.level || ""});
      levelSelect.value = model.level;
      head.querySelectorAll("input")[0].value = model.title;
      head.querySelectorAll("input")[1].value = model.register;
      drawBlocks();
    }));
    const cancel = button("qe-secondary", say("Cancel", "Cancelar"), "Esc", () => onCancel());
    const saveButton = element("button", "qe-primary", say("Save", "Guardar"));
    saveButton.type = "submit";
    saveButton.title = "Ctrl+Enter";
    foot.append(element("span", "qe-spacer"), cancel, saveButton);
    form.append(foot);
    form.addEventListener("submit", event => { event.preventDefault(); onCommit(); });
    form.addEventListener("keydown", event => {
      if ((event.key === "Enter" || event.key.toLowerCase() === "s") && (event.ctrlKey || event.metaKey)) { event.preventDefault(); onCommit(); }
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onCancel(); }
    });

    // Highlight: a <mark>, or none if the selection is already highlighted.
    function highlight() {
      const selection = getSelection();
      if (!selection.rangeCount) return;
      const start = selection.anchorNode && (selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement);
      const mark = start && start.closest("mark");
      if (mark && lastRich.contains(mark)) { mark.replaceWith(...mark.childNodes); lastRich.dispatchEvent(new Event("input")); return; }
      if (selection.isCollapsed) return;
      document.execCommand("styleWithCSS", false, true);
      document.execCommand("hiliteColor", false, "rgb(255, 238, 1)");
      document.execCommand("styleWithCSS", false, false);
      for (const span of lastRich.querySelectorAll("[style]")) {
        if (span.style.backgroundColor !== "rgb(255, 238, 1)") continue;
        span.style.backgroundColor = "";
        const node = document.createElement("mark");
        span.replaceWith(node);
        node.append(span);
        if (!span.getAttribute("style")) span.replaceWith(...span.childNodes);
      }
      lastRich.dispatchEvent(new Event("input"));
    }
    function furigana() {
      const selection = getSelection();
      if (!selection.rangeCount || !lastRich.contains(selection.anchorNode)) return toast(say("Select the word that gets furigana.", "Selecciona la palabra que lleva furigana."), [], 3000);
      const start = selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement;
      const ruby = start.closest("ruby");
      if (ruby && lastRich.contains(ruby)) {
        const rt = ruby.querySelector("rt");
        const reading = prompt(say("Reading (empty: remove the furigana)", "Lectura (vacía: quitar la furigana)"), rt ? rt.textContent : "");
        if (reading === null) return;
        if (!reading.trim()) { for (const part of ruby.querySelectorAll("rt, rp")) part.remove(); ruby.replaceWith(...ruby.childNodes); }
        else if (rt) rt.textContent = reading.trim();
        else ruby.append(Object.assign(document.createElement("rt"), {textContent: reading.trim()}));
        lastRich.dispatchEvent(new Event("input"));
        return;
      }
      if (selection.isCollapsed) return toast(say("Select the word that gets furigana.", "Selecciona la palabra que lleva furigana."), [], 3000);
      const range = selection.getRangeAt(0).cloneRange();
      const base = selection.toString();
      const reading = prompt(say(`Reading of “${base}”`, `Lectura de «${base}»`));
      if (!reading || !reading.trim()) return;
      lastRich.focus();
      selection.removeAllRanges();
      selection.addRange(range);
      document.execCommand("insertHTML", false, `<ruby>${esc(base)}<rt>${esc(reading.trim())}</rt></ruby>`);
    }
    function link() {
      const selection = getSelection();
      const range = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
      const start = selection.anchorNode && (selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement);
      const anchor = start && lastRich.contains(start) ? start.closest("a") : null;
      const url = prompt(say("Link address (https://…). Empty: remove the link.", "Dirección del enlace (https://…). Vacía: quitar el enlace."), anchor ? anchor.getAttribute("href") || "" : "https://");
      if (url === null) return;
      const value = siteLink(url) || url.trim();
      if (!value || value === "https://") { if (anchor) { anchor.replaceWith(...anchor.childNodes); lastRich.dispatchEvent(new Event("input")); } return; }
      if (!siteLink(value) && !/^https?:\/\/\S+$/i.test(value)) return toast(say("Only web addresses (https://…).", "Solo direcciones web (https://…)."), [], 3000);
      if (anchor) { anchor.setAttribute("href", value); lastRich.dispatchEvent(new Event("input")); return; }
      lastRich.focus();
      if (range) { selection.removeAllRanges(); selection.addRange(range); }
      if (!range || range.collapsed) document.execCommand("insertHTML", false, `<a href="${esc(value)}">${esc(value)}</a>`);
      else document.execCommand("createLink", false, value);
    }
    // The same, choosing the grammar point: on the selected text, or with its name.
    function grammarLink() {
      const box = lastRich, selection = getSelection();
      const range = selection.rangeCount && box.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
      form.querySelector(".se-link-picker")?.remove();
      const finder = LayoutBlocks.picker(target => {
        finder.remove();
        box.focus();
        if (range) { selection.removeAllRanges(); selection.addRange(range); }
        if (range && !range.collapsed) document.execCommand("createLink", false, target.href);
        else document.execCommand("insertHTML", false, `<a href="${esc(target.href)}">${target.html}</a>`);
      }, () => { finder.remove(); box.focus(); });
      finder.classList.add("se-link-picker");
      bar.after(finder);
    }
    return {form, dirty: () => JSON.stringify(model) !== initial};
  }
  return {say, esc, textOf, parse, render, blank, isEmpty, form, LEVEL_NAMES};
})();

(() => {
  const entry = document.querySelector(".entry-wrap[data-study-key]");
  const content = entry && entry.querySelector(".entry-content");
  if (!content) return;
  const say = (en, es) => (spanish ? es : en);
  const key = entry.dataset.studyKey;
  const expression = entry.dataset.studyExpression;
  const LEVEL_NAMES = ["N5", "N4", "N3", "N2", "N1"];
  const RESUME_KEY = "bees-edit-resume";
  const esc = text => String(text ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const textOf = html => String(html || "").replace(/<rt>.*?<\/rt>|<[^>]+>/gs, "").replace(/&nbsp;/g, " ").trim();
  const inMode = () => document.body.classList.contains("edit-mode");
  const stored = () => ({rows: {}, added: {}, removed: {}, order: {}, sources: {}, ...(Edits.get(key) || {})});
  const write = () => Edits.edit(key, expression);
  const find = id => content.querySelector(`.sense[data-source-row="${CSS.escape(id)}"]`);
  const sectionOf = sense => sense.closest(".source-section[data-source]");
  const sensesIn = section => [...section.querySelectorAll(":scope > .sense[data-source-row]")];
  const changed = () => document.dispatchEvent(new Event("bees:content-changed"));
  const button = (className, text, title, action) => {
    const node = element("button", className, text);
    node.type = "button";
    if (title) { node.title = title; if (text.length <= 2) node.setAttribute("aria-label", title); }
    node.addEventListener("click", action);
    return node;
  };

  const {parse, render, blank, isEmpty} = SenseEditor;

  // The original, as the editor would write it back, to tell an unchanged explanation.
  const baseline = new Map();
  const originalHtml = id => {
    if (!baseline.has(id)) { const original = EditState.originals.get(id); baseline.set(id, original ? render(parse(original.html)) : null); }
    return baseline.get(id);
  };

  // --- showing explanations -----------------------------------------------------------------------
  const showingOriginal = new Set();
  const edited = id => !!stored().rows[id] && EditState.originals.has(id);
  const added = id => !!stored().added[id];
  function show(sense, html, level) {
    placeHtml(sense, html);
    if (level) sense.dataset.level = level; else delete sense.dataset.level;
    decorate(sense);
  }
  function decorate(sense) {
    for (const node of sense.querySelectorAll(":scope > .edit-chip, :scope > .sense-tools, :scope > .sense-ask, :scope > .sense-pen")) node.remove();
    const id = sense.dataset.sourceRow;
    sense.classList.toggle("user-edited", edited(id));
    sense.classList.toggle("user-added", added(id));
    if (inMode()) { sense.prepend(tools(sense)); return; }
    if (added(id)) {
      const placed = stored().added[id].placed;
      sense.prepend(element("span", "edit-chip own", placed ? "↪ " + say("Placed here by you", "Añadida aquí por ti") : "✎ " + say("Yours", "Tuya")));
      return;
    }
    if (!edited(id)) return;
    const viewing = showingOriginal.has(sense);
    const chip = button("edit-chip", viewing ? "↺ " + say("Original · back to your version", "Original · volver a tu versión")
                                             : "✎ " + say("Edited by you · see the original", "Editada por ti · ver el original"), "", () => {
      const row = stored().rows[id];
      if (showingOriginal.has(sense)) { showingOriginal.delete(sense); sense.classList.remove("showing-original"); show(sense, row.html, row.level); }
      else { showingOriginal.add(sense); sense.classList.add("showing-original"); const original = EditState.originals.get(id); show(sense, original.html, original.level); }
      changed();
    });
    sense.prepend(chip);
  }

  // --- the tools on each explanation in edit mode --------------------------------------------------
  function tools(sense) {
    const id = sense.dataset.sourceRow;
    const box = element("div", "sense-tools");
    box.contentEditable = "false";
    if (sense.classList.contains("user-removed")) {
      const heading = parse(EditState.originals.get(id)?.html || "").title;
      box.append(element("span", "sense-tools-note", say("Removed", "Quitada") + (heading ? `: ${heading}` : "")),
                 button("edit-tool wide", "↺ " + say("Bring back", "Recuperar"), say("Show this explanation again", "Volver a mostrar esta explicación"), () => bringBack(sense)));
      return box;
    }
    const list = sensesIn(sectionOf(sense));
    const at = list.indexOf(sense);
    box.append(button("edit-tool wide primary", "✎ " + say("Edit", "Editar"), say("Edit this explanation", "Editar esta explicación"), () => openEditor(sense)));
    const up = button("edit-tool", "↑", say("Move up", "Subir"), () => move(sense, -1));
    up.disabled = at <= 0;
    const down = button("edit-tool", "↓", say("Move down", "Bajar"), () => move(sense, 1));
    down.disabled = at >= list.length - 1;
    box.append(up, down, button("edit-tool wide", "＋ " + say("Below", "Debajo"), say("Add an explanation of your own below this one", "Añadir una explicación tuya debajo de esta"), () => addSense(sectionOf(sense), sense)));
    if (edited(id)) box.append(button("edit-tool wide", "↺ " + say("Original", "Original"), say("Restore the original text", "Restaurar el texto original"), () => {
      if (confirm(say("Restore this explanation's original text? Your changes to it are lost.", "¿Restaurar el texto original de esta explicación? Se pierden tus cambios en ella."))) restore(sense);
    }));
    box.append(button("edit-tool danger", "🗑", added(id) ? say("Delete this explanation of yours", "Eliminar esta explicación tuya") : say("Remove this explanation (it can be brought back)", "Quitar esta explicación (se puede recuperar)"), () => removeSense(sense)));
    return box;
  }
  function saveOrder(section) {
    const name = section.dataset.source;
    const ids = sensesIn(section).map(sense => sense.dataset.sourceRow);
    const page = write();
    const original = EditState.order.get(name) || [];
    if (ids.length === original.length && ids.every((id, k) => id === original[k])) delete page.order[name]; else page.order[name] = ids;
  }
  function save(message = "") {
    const ok = Edits.save();
    status.textContent = ok ? "✓ " + (message || say("Saved", "Guardado")) : say("Not saved", "No guardado");
    clearTimeout(save.timer);
    save.timer = setTimeout(counts, 2500);
    changed();
    return ok;
  }
  function move(sense, delta) {
    const section = sectionOf(sense);
    const list = sensesIn(section);
    const to = list.indexOf(sense) + delta;
    if (to < 0 || to >= list.length) return;
    if (delta < 0) list[to].before(sense); else list[to].after(sense);
    saveOrder(section);
    save();
    for (const other of sensesIn(section)) decorate(other);
    sense.scrollIntoView({block: "nearest"});
    const again = sense.querySelector(`.sense-tools button[title="${delta < 0 ? say("Move up", "Subir") : say("Move down", "Bajar")}"]`);
    if (again && !again.disabled) again.focus();
  }
  function removeSense(sense) {
    const id = sense.dataset.sourceRow;
    const page = write();
    if (added(id)) {
      if (!confirm(say("Delete this explanation of yours? This cannot be undone.", "¿Eliminar esta explicación tuya? No se puede deshacer."))) return;
      const section = sectionOf(sense);
      delete page.added[id];
      delete page.rows[id];
      sense.remove();
      saveOrder(section);
      save(say("Deleted", "Eliminada"));
      for (const other of sensesIn(section)) decorate(other);
      return;
    }
    page.removed[id] = Date.now();
    sense.classList.add("user-removed");
    decorate(sense);
    save(say("Removed", "Quitada"));
  }
  function bringBack(sense) {
    delete write().removed[sense.dataset.sourceRow];
    sense.classList.remove("user-removed");
    sense.hidden = false;
    decorate(sense);
    save();
  }
  function restore(sense) {
    const id = sense.dataset.sourceRow;
    delete write().rows[id];
    showingOriginal.delete(sense);
    sense.classList.remove("showing-original");
    const original = EditState.originals.get(id);
    show(sense, original.html, original.level);
    save(say("Restored", "Restaurada"));
  }
  function addSense(section, after = null) {
    const sense = element("div", "sense user-added");
    sense.dataset.sourceRow = "u-" + newId();
    if (after) after.after(sense); else section.append(sense);
    openEditor(sense, {fresh: true});
  }

  // --- the editor ------------------------------------------------------------------------------
  let open = null;
  function openEditor(sense, {fresh = false} = {}) {
    if (open && !closeEditor()) return;
    const id = sense.dataset.sourceRow;
    const row = stored().rows[id];
    const original = EditState.originals.get(id);
    const model = fresh ? blank() : parse(row ? row.html : original ? original.html : sense.innerHTML);
    if (!fresh) model.level = (row ? row.level : original ? original.level : sense.dataset.level) || model.level || "";
    if (!model.blocks.length) model.blocks = blank().blocks;
    const editor = SenseEditor.form({model, original, fresh, onCommit: commit, onCancel: () => closeEditor()});
    const form = editor.form;

    function commit() {
      const section = sectionOf(sense);
      const page = write();
      if (fresh || added(id)) {
        if (isEmpty(model)) { toast(say("Write something first, or cancel.", "Escribe algo primero, o cancela."), [], 3000); return; }
        page.added[id] ||= {source: section.dataset.source, created: Date.now()};
        // A source of yours shown here for the first time: this page keeps its name too.
        const own = Edits.ownSource(section.dataset.source);
        if (own && !page.sources[section.dataset.source]) page.sources[section.dataset.source] = {label: own.label, url: own.url || "", updated: Date.now()};
      }
      const html = render(model);
      if (original && html === originalHtml(id) && (model.level || "") === (original.level || "")) delete page.rows[id];
      else page.rows[id] = {html, level: model.level || "", updated: Date.now(), source: section.dataset.source};
      if (fresh) saveOrder(section);
      showingOriginal.delete(sense);
      sense.classList.remove("showing-original");
      closeEditor(true);
      if (page.rows[id]) show(sense, html, model.level); else show(sense, original.html, original.level);
      for (const other of sensesIn(section)) decorate(other);
      save();
      sense.scrollIntoView({block: "nearest"});
    }

    sense.hidden = true;
    sense.after(form);
    open = {sense, form, fresh, dirty: editor.dirty};
    document.body.classList.add("sense-editing");
    form.scrollIntoView({block: "start", behavior: "smooth"});
    setTimeout(() => (form.querySelector(".se-head input") || form).focus({preventScroll: true}), 0);
  }
  // Closes the editor; false if you chose to keep editing.
  function closeEditor(saved = false) {
    if (!open) return true;
    if (!saved && open.dirty() && !confirm(say("Discard your changes to this explanation?", "¿Descartar tus cambios en esta explicación?"))) return false;
    const {sense, form, fresh} = open;
    open = null;
    form.remove();
    document.body.classList.remove("sense-editing", "se-wide");
    if (fresh && !saved) { const section = sectionOf(sense); sense.remove(); for (const other of sensesIn(section)) decorate(other); return true; }
    sense.hidden = sense.classList.contains("user-removed") && !inMode();
    return true;
  }

  // --- sources of your own --------------------------------------------------------------------------
  function sourceForm(source, onSave) {
    const box = element("form", "bank-form");
    box.noValidate = true;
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
    box.append(row(say("Name", "Nombre"), name), row(say("Link", "Enlace"), url), error, foot);
    box.addEventListener("submit", event => {
      event.preventDefault();
      if (!name.value.trim()) { error.textContent = say("Give the source a name.", "Ponle un nombre a la fuente."); return name.focus(); }
      if (url.value.trim() && !/^https?:\/\/\S+$/i.test(url.value.trim())) { error.textContent = say("The link must be a web address (https://…).", "El enlace debe ser una dirección web (https://…)."); return url.focus(); }
      onSave({label: name.value.trim().slice(0, 80), url: url.value.trim()});
    });
    return box;
  }
  function reload(open_ = "") {
    try { sessionStorage.setItem(RESUME_KEY, JSON.stringify({key, open: open_})); } catch { /* ignore */ }
    location.reload();
  }
  // A source of yours on this page: one you already have (from any grammar point) or a new one.
  // It is saved with its first explanation.
  function startOwn(name, source) {
    const section = content.querySelector(`.source-section[data-source="${CSS.escape(name)}"]`) || addOwnSource(name, source);
    sourceTools();
    addSense(section);
    // Straight to the editor (a smooth scroll down a long page takes too long).
    setTimeout(() => content.querySelector(".sense-editor")?.scrollIntoView({block: "start", behavior: "instant"}), 60);
  }
  function newSource() {
    if (open && !closeEditor()) return;
    const onPage = new Set([...content.querySelectorAll(".source-section[data-source]")].map(section => section.dataset.source));
    const mine = Object.entries(Edits.mine()).filter(([name]) => !onPage.has(name)).sort((a, b) => a[1].label.localeCompare(b[1].label));
    const box = element("div", "own-picker");
    let close = null;
    if (mine.length) {
      box.append(element("p", "qe-label", say("One of your sources", "Una de tus fuentes")));
      const list = element("div", "own-list");
      for (const [name, source] of mine) {
        const uses = Edits.uses(name).length;
        list.append(button("quiz-secondary own-pick", `＋ ${source.label}`, say(`Used on ${uses} grammar point${uses === 1 ? "" : "s"}`, `Usada en ${uses} gramática${uses === 1 ? "" : "s"}`),
                           () => { close(); startOwn(name, source); }));
      }
      box.append(list, element("p", "qe-label own-or", say("Or a new one", "O una nueva")));
    }
    box.append(sourceForm(null, values => {
      close();
      const name = "own-" + newId();
      Edits.mine()[name] = {...values, created: Date.now(), updated: Date.now()};
      Edits.save();
      startOwn(name, values);
    }));
    box.append(element("p", "qe-help", say("Your sources are listed in “Sources”, where you can rename them, see where you used them or delete them.",
                                           "Tus fuentes aparecen en «Fuentes», donde puedes renombrarlas, ver dónde las usaste o eliminarlas.")));
    close = modal(say("A source of your own", "Una fuente propia"), box);
  }
  function sourceTools() {
    for (const node of content.querySelectorAll(".source-tools")) node.remove();
    if (!inMode()) return;
    for (const section of content.querySelectorAll(".source-section[data-source]")) {
      const box = element("div", "source-tools");
      box.append(button("edit-tool wide", "＋ " + say("Explanation", "Explicación"), say("Add an explanation of your own at the end of this source", "Añadir una explicación tuya al final de esta fuente"), () => addSense(section)));
      const name = section.dataset.source;
      const own = Edits.ownSource(name) || (stored().sources[name] && !stored().sources[name].builtin ? stored().sources[name] : null);
      if (own) {
        box.append(button("edit-tool", "✎", say("Rename this source (on every grammar point)", "Renombrar esta fuente (en todas las gramáticas)"), () => {
          let close = null;
          close = modal(say("Your source", "Tu fuente"), sourceForm(own, values => {
            close();
            Object.assign(Edits.mine()[name] ||= {created: Date.now()}, values, {updated: Date.now()});
            if (write().sources[name]) Object.assign(write().sources[name], values, {updated: Date.now()});
            Edits.save();
            reload();
          }));
        }));
        box.append(button("edit-tool danger", "🗑", say("Take this source of yours and its explanations off this grammar point", "Quitar esta fuente tuya y sus explicaciones de esta gramática"), () => {
          if (!confirm(say(`Take “${own.label}” and its explanations here off this grammar point? (The source stays in your list.)`,
                           `¿Quitar «${own.label}» y sus explicaciones de esta gramática? (La fuente sigue en tu lista.)`))) return;
          const page = write();
          for (const [id, item] of Object.entries(page.added)) if (item.source === name) { delete page.added[id]; delete page.rows[id]; }
          delete page.sources[name];
          delete page.order[name];
          Edits.save();
          reload();
        }));
      }
      section.querySelector(".source-heading").after(box);
    }
  }

  // --- edit mode ---------------------------------------------------------------------------------
  const opener = element("button", "study-toggle edit-toggle", "✐ " + say("Edit", "Editar"));
  opener.type = "button";
  opener.title = say("Edit mode: rewrite, add, remove and reorder explanations, or add sources of your own; in this browser only — Shortcut: M",
                     "Modo edición: reescribe, añade, quita y reordena explicaciones, o añade fuentes propias; solo en este navegador — Atajo: tecla M");
  opener.setAttribute("aria-pressed", "false");
  (document.querySelector(".study-bar") || entry).append(opener);
  // ⇅ Data: everything of yours on this grammar point, to export, import or delete.
  const dataInput = element("input");
  dataInput.type = "file";
  dataInput.accept = "application/json,.json";
  dataInput.hidden = true;
  dataInput.addEventListener("change", async () => {
    const file = dataInput.files[0];
    dataInput.value = "";
    if (!file) return;
    try { await Transfer.importData(JSON.parse(await file.text())); setTimeout(() => location.reload(), 1200); }
    catch { toast(say("This file is not something exported from Shiori.", "Este archivo no es algo exportado desde Shiori."), [], 5000); }
  });
  const dataMenu = Transfer.menu("⇅ " + say("Data", "Datos"), () => {
    const notes = !!Study.get(key);
    const asked = Questions.of(key);
    const page = Edits.get(key);
    return [
      [say("Export everything of yours here", "Exportar todo lo tuyo de aquí"), () => Transfer.download(expression, {grammars: [key], questions: asked.map(q => q.id), pages: [Edits.page(key)]}),
       {disabled: !notes && !asked.length && !page, title: say("Your notes and marks, the questions and your edits of this grammar point", "Tus notas y marcas, las preguntas y tus ediciones de esta gramática")}],
      [say("Import…", "Importar…"), () => dataInput.click(), {title: say("Any file exported from Shiori", "Cualquier archivo exportado desde Shiori")}],
      [say("Delete your notes and marks here", "Eliminar tus notas y marcas de aquí"), () => Transfer.remove(say("Notes and marks deleted.", "Notas y marcas eliminadas."),
        () => { for (const [id] of Study.notesOn(key)) delete Study.data.entries[id]; delete Study.data.grammars[key]; Study.save(); }, "reload"), {danger: true, disabled: !notes}],
      [say(`Delete its questions (${asked.length})`, `Eliminar sus preguntas (${asked.length})`), () => Transfer.remove(say("Questions deleted.", "Preguntas eliminadas."),
        () => Questions.remove(asked.map(q => q.id)), "reload"), {danger: true, disabled: !asked.length}],
      [say("Undo all your edits here", "Deshacer todas tus ediciones de aquí"), () => Transfer.remove(say("Your edits of this page were undone.", "Se deshicieron tus ediciones de esta página."),
        () => { delete Edits.data.pages[Edits.page(key)]; Edits.save(); }, "reload"), {danger: true, disabled: !page}],
    ];
  }, "study-data");
  dataMenu.append(dataInput);
  (document.querySelector(".study-bar") || entry).append(dataMenu);
  const bar = element("div", "edit-bar");
  bar.hidden = true;
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", say("Edit mode", "Modo edición"));
  const status = element("span", "edit-status");
  status.setAttribute("aria-live", "polite");
  const ownSource = button("edit-action", "＋ " + say("Source of your own", "Fuente propia"), say("Add a source of your own to this grammar point", "Añadir una fuente propia a esta gramática"), newSource);
 // The heading: the description under the title and "Also found as".
  const headButton = button("edit-action", "✎ " + say("Heading", "Encabezado"), say("Change the description under the title and the “Also found as” forms", "Cambiar la descripción bajo el título y las formas de «También aparece como»"), () => headDialog());
  function sourceNames() {
    return [...content.querySelectorAll(".source-section[data-source]")].map(section => [section.dataset.source, section.querySelector(".source-heading h2")?.textContent.trim() || section.dataset.source]);
  }
  function headDialog() {
    if (open && !closeEditor()) return;
    const page = stored();
    const head = page.head || {};
    const current = Describe.choice(key);
    const choice = {mode: current.mode || "auto", source: current.source || "", text: current.text || ""};
    const box = element("form", "head-form");
    box.noValidate = true;
    // Description
    const fieldset = element("fieldset", "head-modes");
    fieldset.append(element("legend", "qe-label", say("Description under the title", "Descripción bajo el título")));
    const radio = (mode, label, extra = null) => {
      const row = element("label", "head-mode");
      const input = element("input");
      input.type = "radio";
      input.name = "head-mode";
      input.value = mode;
      input.checked = choice.mode === mode;
      input.addEventListener("change", () => { choice.mode = mode; draw(); });
      row.append(input, element("span", "", label));
      fieldset.append(row);
      if (extra) fieldset.append(extra);
    };
    const sources = element("select", "qe-input head-source");
    for (const [name, label] of sourceNames()) sources.append(Object.assign(element("option", "", label), {value: name}));
    if (choice.source && !sources.querySelector(`option[value="${CSS.escape(choice.source)}"]`)) sources.append(Object.assign(element("option", "", choice.source), {value: choice.source}));
    sources.value = choice.source || sources.options[0]?.value || "";
    sources.addEventListener("change", () => { choice.source = sources.value; choice.mode = "source"; fieldset.querySelector('input[value="source"]').checked = true; draw(); });
    const fixed = element("textarea", "qe-input head-text");
    fixed.rows = 2;
    fixed.value = choice.text;
    fixed.placeholder = say("Your description", "Tu descripción");
    fixed.addEventListener("input", () => { choice.text = fixed.value; choice.mode = "fixed"; fieldset.querySelector('input[value="fixed"]').checked = true; draw(); });
    const summary = Describe.plain((Study.get(key) || {}).summary);
    radio("auto", say("The site's", "La del sitio") + ` · «${Describe.plain(HeadState.meaning, 70)}»`);
    radio("mine", say("My summary", "Mi resumen") + " · " + (summary ? `«${Describe.plain(summary, 70)}»` : say("(you have none yet: the site's is shown)", "(aún no tienes: se muestra la del sitio)")));
    radio("source", say("The first explanation of a source", "La primera explicación de una fuente"), sources);
    radio("fixed", say("A text of mine", "Un texto mío"), fixed);
    // Scope
    const scope = element("fieldset", "head-scope");
    scope.append(element("legend", "qe-label", say("Use it", "Usarla")));
    let where = current.scope;
    for (const [value, label] of [["page", say("only on this grammar point", "solo en esta gramática")], ["default", say("by default, on every grammar point without its own", "por defecto, en todas las gramáticas sin una propia")]]) {
      const row = element("label", "head-mode");
      const input = element("input");
      input.type = "radio";
      input.name = "head-scope";
      input.value = value;
      input.checked = where === value;
      input.addEventListener("change", () => { where = value; draw(); });
      row.append(input, element("span", "", label));
      scope.append(row);
    }
    const scopeNote = element("p", "qe-help");
    const result = element("p", "head-result");
    // Also found as
    const original = HeadState.variants || "";
    const variants = element("textarea", "qe-input head-variants");
    variants.rows = 2;
    variants.lang = "ja";
    variants.value = typeof head.variants === "string" ? head.variants : original;
    variants.placeholder = say("Forms separated by commas (empty: not shown)", "Formas separadas por comas (vacío: no se muestra)");
    const variantsBox = element("label", "qe-field");
    const reset = button("notes-link", "↺ " + say("The site's", "Las del sitio"), original || say("(none)", "(ninguna)"), () => { variants.value = original; variants.dataset.reset = "1"; });
    variants.addEventListener("input", () => delete variants.dataset.reset);
    variantsBox.append(element("span", "qe-label", say("“Also found as”", "«También aparece como»")), variants);
    const variantsHelp = element("p", "qe-help");
    variantsHelp.append(say("Other forms of this grammar point, shown under the title. ", "Otras formas de esta gramática, bajo el título. "), reset);
    function textFor() {
      return Describe.text(choice, key, name => {
        const section = content.querySelector(`.source-section[data-source="${CSS.escape(name)}"]`);
        const first = section && [...section.querySelectorAll(":scope > .sense:not(.user-removed) .definition-field")].find(node => node.textContent.trim());
        return first ? first.innerHTML : "";
      }) || HeadState.meaning;
    }
    function draw() {
      sources.disabled = !sources.options.length;
      result.replaceChildren(element("span", "qe-label", say("It will read: ", "Se leerá: ")), document.createTextNode(textFor()));
      scopeNote.textContent = where === "default"
        ? (choice.mode === "source" ? say("Grammar points without that source show the site's description.", "Las gramáticas sin esa fuente muestran la descripción del sitio.")
                                    : choice.mode === "mine" ? say("Grammar points without a summary of yours show the site's description.", "Las gramáticas sin resumen tuyo muestran la descripción del sitio.")
                                                             : choice.mode === "fixed" ? say("The same text on every grammar point: usually you want this only here.", "El mismo texto en todas las gramáticas: normalmente lo quieres solo aquí.") : "")
        : (Prefs.get("summary") && Prefs.get("summary").mode !== "auto" ? say("Your default for the others stays as it is.", "Tu opción por defecto para las demás no cambia.") : "");
    }
    draw();
    const foot = element("div", "qe-foot");
    const ok = element("button", "qe-primary", say("Save", "Guardar"));
    ok.type = "submit";
    const cancel = button("qe-secondary", say("Cancel", "Cancelar"), "", () => close());
    foot.append(element("span", "qe-spacer"), cancel, ok);
    box.append(fieldset, scope, scopeNote, result, variantsBox, variantsHelp, foot);
    box.addEventListener("submit", event => {
      event.preventDefault();
      if (choice.mode === "fixed" && !choice.text.trim()) { fixed.focus(); return toast(say("Write the description, or choose another option.", "Escribe la descripción, o elige otra opción."), [], 3000); }
      const value = {mode: choice.mode, ...(choice.mode === "source" ? {source: choice.source || sources.value} : {}), ...(choice.mode === "fixed" ? {text: choice.text.trim().slice(0, 400)} : {})};
      const target = write();
      const next = {...(target.head || {})};
      if (where === "default") { Prefs.set("summary", value.mode === "auto" ? null : value); delete next.summary; }
      else next.summary = value;
      const list = variants.value.split(/[,、，\n]/).map(form => form.trim()).filter(Boolean).join(", ");
      if (variants.dataset.reset || list === original.split(/[,、，]/).map(form => form.trim()).filter(Boolean).join(", ")) delete next.variants;
      else next.variants = list;
      delete next.updated;
      if (Object.keys(next).length) target.head = {...next, updated: Date.now()}; else delete target.head;
      close();
      applyHead();
      save();
      counts();
    });
    let close = null;
    close = modal(say("Heading of this grammar point", "Encabezado de esta gramática"), box, {wide: true});
  }
  const restoreAll = button("edit-action", "↺ " + say("Restore all", "Restaurar todo"), say("Undo every change on this page: edits, additions, removals, order and your sources", "Deshacer todos los cambios de esta página: ediciones, añadidos, quitados, orden y tus fuentes"), () => {
    if (open && !closeEditor()) return;
    Transfer.remove(say("Every change on this page was undone.", "Se deshicieron todos los cambios de esta página."),
                    () => { delete Edits.data.pages[Edits.page(key)]; Edits.save(); }, "reload");
  });
  const done = button("edit-action primary", "✓ " + say("Done", "Listo"), say("Leave edit mode (M)", "Salir del modo edición (M)"), () => setMode(false));
  bar.append(element("span", "edit-label", say("Edit mode", "Modo edición")), status, element("span", "qe-spacer"), headButton, ownSource, restoreAll, done);
  document.body.append(bar);
  const hint = element("p", "edit-hint", say("Each explanation has its tools: ✎ opens it in an editor (title, level, texts, examples with furigana, pictures), ↑↓ reorder, ＋ adds one of your own, 🗑 removes. Everything is saved in this browser only, and the original can always be restored.",
                                             "Cada explicación tiene sus herramientas: ✎ la abre en un editor (título, nivel, textos, ejemplos con furigana, imágenes), ↑↓ la reordenan, ＋ añade una tuya, 🗑 la quita. Todo se guarda solo en este navegador y el original siempre se puede restaurar."));
  hint.hidden = true;
  (document.querySelector(".source-picker") || entry).after(hint);

  function counts() {
    const page = stored();
    const n = Object.keys(page.rows).filter(id => EditState.originals.has(id)).length + Object.keys(page.added).length +
              Object.keys(page.removed).length + Object.keys(page.order).length + Object.keys(page.sources).length +
              (page.head ? Object.keys(page.head).filter(part => part !== "updated").length : 0);
    opener.textContent = "✐ " + say("Edit", "Editar") + (n ? ` (${n})` : "");
    opener.classList.toggle("has-edits", n > 0);
    restoreAll.disabled = !n;
    status.textContent = n ? say(`${n} change${n === 1 ? "" : "s"} on this page`, `${n} cambio${n === 1 ? "" : "s"} en esta página`) : say("No changes yet", "Sin cambios todavía");
  }
  function setMode(on) {
    if (on === inMode()) return;
    if (!on && open && !closeEditor()) return;
    if (on) {
      document.dispatchEvent(new Event("bees:show-sources"));   // what is edited is there
      for (const sense of [...showingOriginal]) {
        showingOriginal.delete(sense);
        sense.classList.remove("showing-original");
        const row = stored().rows[sense.dataset.sourceRow];
        show(sense, row.html, row.level);
      }
    }
    document.body.classList.toggle("edit-mode", on);
    bar.hidden = hint.hidden = !on;
    opener.setAttribute("aria-pressed", String(on));
    for (const sense of content.querySelectorAll(".sense[data-source-row]")) {
      if (sense.classList.contains("user-removed")) sense.hidden = !on;
      decorate(sense);
    }
    sourceTools();
    headTools();
    counts();
    changed();
  }
  // In edit mode the heading has its own ✎, next to the description.
  function headTools() {
    document.querySelector(".head-edit")?.remove();
    if (!inMode()) return;
    const meaning = entry.querySelector(".entry-meaning");
    if (!meaning) return;
    const chip = button("edit-tool wide head-edit", "✎ " + say("Description and other forms", "Descripción y otras formas"), say("Change the description and “Also found as”", "Cambiar la descripción y «También aparece como»"), () => headDialog());
    meaning.after(chip);
  }
  opener.addEventListener("click", () => setMode(!inMode()));
  addEventListener("keydown", event => {
    if (document.querySelector(".runner, .modal-shade")) return;
    if (event.key.toLowerCase() !== "m" || event.ctrlKey || event.metaKey || event.altKey || event.repeat || typing()) return;
    event.preventDefault();
    setMode(!inMode());
  }, true);
  addEventListener("beforeunload", event => { if (open && open.dirty()) { event.preventDefault(); event.returnValue = ""; } });

  // Your versions were put in place by site.js; here they get their chips.
  for (const sense of content.querySelectorAll(".sense[data-source-row]")) decorate(sense);
  counts();
  let resume = null;
  try { resume = JSON.parse(sessionStorage.getItem(RESUME_KEY) || "null"); sessionStorage.removeItem(RESUME_KEY); } catch { /* ignore */ }
  if (resume && resume.key === key) {
    setMode(true);
    const sense = resume.open && find(resume.open);
    if (sense) openEditor(sense);
    const own = resume.addTo && Edits.ownSource(resume.addTo);
    if (own) startOwn(resume.addTo, own);
  }
})();
