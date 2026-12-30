# Bee's Ultimate Grammar Dictionary — Source Inventory

Each edition of "Bee's Ultimate Grammar Dictionary" combines every grammar source
into one installable ZIP with unified lookup and per-source attribution. The
original and English editions are separately installable. Progressive disclosure: compact card + closed
`details` sections for the tail (readings, extra examples, provenance).

The English edition translates new text with **Claude Haiku 5.5** (`claude-haiku-5-5`),
as requested by the user once GPT-6 Luna was retired. Luna's earlier translations
are kept and stay credited to Luna. Historical
Kanban audit workers used `global.anthropic.claude-opus-5` through Bedrock; those
audit settings do not apply to the English translation build.

## Rebuilding from this repository

A fresh clone rebuilds the whole dictionary with `make acquire && make all`.
Every input is either committed or downloaded from a live public URL pinned in
its `SOURCE.lock.json`, and every byte is checked against the lock's SHA-256.
`make verify-rebuild` (and the weekly *Rebuild from sources* workflow) proves the
result matches the committed snapshot.

| Source | A fresh clone gets it from |
|---|---|
| AIUEO, Bunpro | Committed `extracted.json.gz`: the Anki packages were local exports and are no longer available |
| DoJG v1.01, 毎日のんびり日本語教師 | aiko-tanaka/Grammar-Dictionaries at a pinned commit (GitHub raw) |
| DOJG v2 | Committed: a local archive with no public download |
| Donna Toki | A pinned public mirror on GitHub (raw) |
| 絵でわかる日本語 | aiko-tanaka/Grammar-Dictionaries (text banks) and Salwynn's illustrated edition on Google Drive |
| HJGP | The `Nihongo-Bunkei-Jiten.zip` asset of HuangAntimony/Nihongo-Bunkei-Jiten release v0.1.0 |
| Yokubi | Morgawr/yokubi commit tarball, pinned commit |
| IMABI | Committed pages (WordPress API acquisition) |
| NINJAL | Committed (CC BY 4.0). The lock keeps NINJAL's repository URLs, which were returning 503 on 2026-11-08 |
| HJGP EN | Committed: a PyGlossary export with no public download |
| 日本語NET | Committed: a one-off scrape of a changing website |
| くらべてわかる | Committed: a local archive with no public download |
| 日本語の森 | Committed: a reviewed transcription handoff with no public download |
| All About Particles | Committed: a local archive with no public download |
| くらべてわかる 助詞辞典 | Committed: a reviewed transcription with no public download |

When a pinned download disappears, commit the locked file (it is already
verified by digest) and drop its `url`, rather than letting the rebuild break.

## Local Anki decks (no longer available; their extractions are committed)

The packages below were local exports. They are gone, so each source
directory commits the extraction every release was built from
(`extracted.json.gz`, pinned by the lock's `extraction` entry), and `make
extract` uses it. To re-extract a source, put the package with the locked digest
back in its directory.

### Bunpro Grammar Reference.apkg  (`/home/skerraut/Documents/Bunpro Grammar Reference.apkg`, 257 MB)
- Notetype: `Bunpro Grammar Model Final V3`
- 964 notes / 964 cards  (large — media-heavy, 14,885 zip members)
- Fields: Grammar_Order, ID, Title, Meaning, JLPT, Structure, Nuance, Nuance_JP,
  Explanation, Explanation_JP, Rest_Examples_HTML, Front/Back (multiple cloze pairs),
  Add Reverse, Text, Back Extra, Occlusion, Image, Header
- Substantive EN + JP explanations, nuance, structure, many example sentences (Rest_Examples_HTML), images.
- User confirmed Bunpro is OK to use (prior session).

### Anki .apkg extraction notes
- `collection.anki21b` inside the .apkg is a **zstd-compressed** SQLite DB (new Anki export format).
  Decompress with python `zstandard` then open as sqlite3.
- New-Anki schema: notetypes in `notetypes` table, fields in `fields` table (ord/ntid),
  note field values in `notes.flds` split on `\x1f` (US, 0x1f).
- Media files are numbered members (`0`,`1`,...) mapped by the `media` JSON manifest member.

### 3. AIUEO JLPT Grammar.apkg
- Local input: `/home/bee/Downloads/AIUEO JLPT Grammar.apkg`, locked in `data/sources/aiueo/SOURCE.lock.json`.
- Notetype: `Aiueo-Grammar`.
- 3,806 notes: 3,805 sentence notes and one literal column-header note.
- Fields: GrammarPoint, JLPTLevel, Usage, Description, SentenceJP, SentenceEN, Audio.
- 761 grammar records, each with five Japanese examples and source-authored English translations.
- Identical headword, JLPT level, formation and bilingual description are grouped;
  different senses remain separate. HTML entity differences do not create duplicates.
- Description has Japanese prose and a `【Translation】` English counterpart. Both
  survive extraction and merge. Deck audio is not repackaged.

### English edition
- Monolingual source prose and examples without an authored English translation
  are translated in a separate corpus, by Claude Haiku 5.5 since 2026-11-28 and
  by GPT-6 Luna before then. Each translation keeps the model that made it.
- Translations are labelled per source and linked to the original wording on the
  English website. Existing source-authored English takes precedence.
- Translations are keyed by input text, record kind and prompt version; incomplete
  coverage prevents publication. Normal extraction/merge builds do not call models.

## Community Yomitan dictionaries (acquired or scraped)

### DoJG — 日本語文法辞典 (DOJG v2)
- Makino & Tsutsui, *A Dictionary of Basic Japanese Grammar* (2nd edition),
  *Intermediate* and *Advanced*. English, with paired Japanese/English examples.
- Since 2026.11.28 the text comes from **DOJG v2** (`data/sources/dojg/dojg_v2.zip`,
  revision `dojg-v2.0`, a local Yomitan archive received 2026-11-28 and committed):
  738 lookup rows over 634 entries, adding the rest of *Basic* 2nd edition, the
  authors' Notes, Related expressions, formation examples and page references.
- DOJG v1.01 (aiko-tanaka/Grammar-Dictionaries `dojg/`, pinned commit) built every
  release up to 2026.11.08.1 and is still read as the headword identity of the
  published alignment. 530 of its 535 rows carry v2's text under their published
  identity (`alignedAs`, `bugd.keymap.identity_hash`), mapped by the reviewed table
  `src/bugd/data/dojg_editions.json` (`scripts/map_dojg_editions.py`); the
  extractor fails if the banks drift from it. Basic たって, だい, そして, しい and
  より's space/time sense have no v2 entry and keep their v1.01 text. 216 further v2
  spellings are attach-only; 12 are skipped because the published entry already
  shows that text.
- v2's 注 boxes (12 corrections, 17 notes on dated examples, in 29 entries) were
  added by its compiler, not by Makino & Tsutsui. They follow the authors' Notes
  under their own heading saying so, and are listed in `provenance.editorialNotes`.
- The 14 figures are shown where they stood in the Notes on the website, and just
  before the Notes on cards (PNG on the website, lossless WebP on white in the
  dictionaries). They are listed in `provenance.illustrations`.
- Six English-titled entries (Relative Clause ×2, Imperative, Rhetorical Question,
  Vmasu, Vmasu as a Noun) name no Japanese form; `popup-overrides.json` gives them
  reviewed Japanese topic labels (関係節/連体修飾節, 命令形, 反語, 連用中止法/連用形,
  連用形名詞).
- On the website every entry is one card in the order of the books, 672 in all
  (`scripts/layout_dojg.py`): the 634 entries, the 33 front and back sections and the five
  v1.01 entries. The Spanish is the repository owner's own edition of the three books; what
  it has and v2 lacks (front matter, appendixes, some examples and notes) was translated
  into English. Where the two print different Japanese, the scanned books decided.
- Correction overlays A1 and A8 targeted v1.01 text that v2 replaced and are
  retired (`bugd.source_corrections.RETIRED`); overlays v2 makes redundant are
  superseded with v2's wording as evidence.

### HJGP — 日本語文型辞典 (monolingual)
- Source: HuangAntimony/Nihongo-Bunkei-Jiten, pinned commit `35308928ed5cffb3a8b2f2709a54b59b896748cf`
- A Handbook of Japanese Grammar Patterns — monolingual Japanese
- 1,245 Yomitan structured-content entries with rich furigana, data-role-annotated semantic blocks
- Direct Extractor (not CommunityBankExtractor) — walks the structured content JSON tree
- An entry's 基本情報 preface is parsed like its senses: patterns, explanation, examples
  and references. Up to v2026.11.28 each preface was flattened into one line of
  `meaning`, labels included, in 663 records (and was the headline of 316 cards). They
  are aligned on that published text (`alignedAs`), so re-reading them moved nothing.
- Extraction: 1,245 points, 10,697 examples (8,355 before the prefaces were parsed)
- Only the dictionaries show it. The website shows the book once, in the English edition, which has the same entries
  and examples and is newer and slightly fuller: its entry takes the place of the records of this one
  (`bugd.source_layout.SAME_BOOK`), whose pages and marks pass to it.

### HJGP EN — 日本語文型辞典 英語版
- Source: 日本語文型辞典 bilingual Yomitan banks (A Handbook of Japanese Grammar Patterns for Teachers and Learners)
- English edition with bilingual examples (Japanese + English translations)
- CommunityBankExtractor with line-based text parsing
- Extraction: 1,049 points, 932 with examples (all with English translations)
- On the website every entry is one card in the order of the book, 1,087 in all with 9,288 examples
  (`scripts/layout_hjgp.py`). They were checked on 2026-12-28 against the printed pages (くろしお出版, 2015), which are
  not committed: the numbering of the uses, the examples the records had lost and their misread characters come from the
  print. 116 entries only point to another one and have a page of their own. The record of the User's Guide is no entry:
  it keeps its published page and no list shows it (`bugd.source_layout.FRONT_MATTER`).

### NINJAL — 日本語文型データベース
- Source: NINJAL (National Institute for Japanese Language and Linguistics), version 2026.01.26,
  DOI 10.15084/0002000610, editors Prashant Pardeshi and Yuriko Sunakawa (CC BY 4.0).
- 800 sentence patterns, 958 senses, 1,988 connections and 9,552 examples, extracted directly
  from the committed official XML (`data/sources/ninjal_bunkei/nihongo_bunkei_database20260126.zip`).
- Since 2026.11.30.2, cards and website articles render the complete structured NINJAL layout
  inspired by `W1ght/ninjal-bunkei-yomitan`: furigana (`<ruby>`) across headings, explanations,
  metadata and examples; sense numbers, semantic categories (`SenceCategory`) and NINJAL
  difficulty stars (`Level` 1–5, never coerced onto JLPT); all sense fields (`Style` / 文体,
  `Usage`, `UsageNotes` / 使うときの注意, `CommonlyUsedWordsTogether` / よく一緒に使う言葉,
  `Orthography` / 表記, `AlternativeForm` / 別の形, `SimilarExpressions` / 似ている表現,
  `ContrastingExpression` / 対比表現); and per-connection (`接続型`) examples with
  `SceneDescription` and `ExampleNote`. The two upstream `</s/>` typos and the malformed title
  for `〜と言っても過言ではない` are repaired in the structured layout while preserving every
  published flat field and keymap identity. The single entry-level `Category` placeholder
  (`分類未定` on `〜といったら`) is recorded in provenance and omitted from display.
- Monolingual Japanese; prose fields (`SenceCategory`, `Style`, `Usage`, `UsageNotes`,
  `ConnectionType`, `SceneDescription`, `ExampleNote`) and all 9,552 examples are translated
  in the English edition while keeping Japanese lexical cross-references and furigana intact.

### 日本語NET — JLPT文法解説まとめ
- Source: scraped from nihongokyoshi-net.com (replaces aiko-tanaka/Grammar-Dictionaries `nihongo_kyoushi/` May 2022 data)
- JLPT grammar explanations with meaning, structure, examples, English translations
- Split one bank per JLPT level (N1–N5)

### 絵でわかる日本語
- Source: aiko-tanaka/Grammar-Dictionaries, `edewakaru/` (text banks v1.03), plus
  Salwynn's illustrated edition `edewakaru_v6 2024-11-30` (listed in
  MarvNC/yomitan-dictionaries), which adds each post's illustration
- Grammar explained through illustrations, Japanese
- Each post's illustration is shown on its website article (the original JPEG)
  and in its popup section (AVIF, quality 40). v6 repeats the v1.03 text; its
  自動詞・他動詞 posts are pictures without text and appear as picture-only entries
- Since 2026.11.30.1, 253 posts the section parser lost text from are read again from
  the producer's own line breaks (`parse_post`): 147 had no text at all, and 106 had
  lost examples, sections or cautions. Extraction compares every re-read post with
  its source line by line and fails if a line is still missing. The other 1,148
  records are extracted exactly as before, and reviewed corrections still apply.
- Re-read posts keep their published place (`alignedAs`). 15 that had collapsed into
  another post of the same headword, because neither had any text, are separate
  senses on the same pages again (だいたい has three).

### Donna Toki — どんなときどう使う 日本語表現文型辞典
- Source: donna_v1.04 Yomitan banks
- "When and How to Use" expression pattern dictionary, English/Japanese
- On the website every entry is one card in the order of the book, 633 in all with 2,725 examples
  (`scripts/layout_donna_toki.py`): the 631 of the dictionary and the two tables at its end that the entries cite, the
  conjugations and respectful language, which have a page of their own. The text was checked on 2026-12-28 against the
  pages of the book (友松悦子・宮本淳・和栗雅子, アルク), which are not committed: the numbered examples, the marked words,
  the wrong sentences, the diagrams and the usage labels come from there.
- The level is the one the book gives, of the former JLPT (4級-1級), and is shown as a label; it is not a level of the
  current test.
- The Chinese and Korean, which repeat the explanations, and the indexes are not included. A few misprints are
  corrected (暗くならならない, いたただいて, ～まい＋まいが for ～ない＋まいが).

### 毎日のんびり日本語教師 (Nihongo no Sensei)
- Source: aiko-tanaka/Grammar-Dictionaries, `nihongo_no_sensei/`
- Grammar explanations for Japanese teachers, Japanese/Chinese

### Yokubi
- Source: Morgawr/yokubi mdBook markdown
- The Common Grammar Guide (yoku.bi), English

### IMABI
- Source: imabi.org lesson pages
- Comprehensive Japanese grammar lessons (modern + classical), English

### くらべてわかる日本語表現文型辞典 (Kurabete)
- Source: local Yomitan archive `くらべてわかる日本語表現文型辞典-yomitan.zip`, revision
  `2026.10.20.2`, locked as `data/sources/kurabete/kurabete.zip`. Book: 大阪ＹＷＣＡ専門学校／
  岡本牧子・氏原庸子, Jリサーチ出版 2008; MDX by woodcube. The producer checked all 363 patterns
  against page images of the book. Non-commercial learning use only.
- 363 patterns under 1,070 lookup rows (one point per pattern; the other spellings are
  variants). Senses (意味), examples (例文), cautions (注意) and contrasts with similar
  patterns (対比, with ○/× sentences) are kept in full; diagram images are not packaged
  and their paths are recorded in provenance. Japanese.
- Attach-only in the keymap (`bugd.keymap.ATTACH_ONLY_SOURCES`): it joins a point only
  where the existing alignment is unambiguous, and never changes existing points.
- On the website the source is three books of the same publisher, one card per entry in the order of each, by level
  (`scripts/layout_kurabete.py`): 初級編 (entries 1-76) and 初中級編 (77-147), which compare
  two to four patterns each and have English, and the dictionary of 2008 (148-510, the 363 patterns above). The first two
  were transcribed from the printed pages, which are not committed; they are only on the website.
- The diagrams are tables or a line of text. The Vietnamese and the romaji, which repeat the text, the introductions and
  the indexes are not included. Misprints are corrected.

### 日本語の森 JLPT この一冊で合格する (Nihongo no Mori)
- Books: 『JLPT N1 この一冊で合格する』, 『JLPT N2 この1冊で合格する』 and 『JLPT N3
  この一冊で合格する』, 日本語の森 (https://nihongonomori.com/). Grammar chapters only.
- Input: a reviewed transcription handoff exported 2026-11-17 and received
  2026-11-28, committed in `data/sources/nihongo_no_mori/` and locked by digest:
  `N1/N2/N3-reviewed-grammar.jsonl`, `source-notes.json`, its `manifest.json` and
  `README.txt`. The page images (PDFs) are not committed.
- 375 printed entries (N1 130, N2 135, N3 110) with 1,125 examples, one point per
  entry (`source_id` = book level + printed number, e.g. `N3-01`). Meanings keep
  the printed sense distinctions; connection rules and formation examples form the
  structure, with struck-out characters as `<s>…</s>` (not literal parts of the
  formula). Example furigana come from the book's ruby; highlights from its
  emphasis. Page locators stay in provenance. Where the book's readings over
  neighbouring words merged into one box (ゆかいきわ over 愉快極), the reading is
  divided per kanji and per word the books read whole elsewhere (今日/きょう) when
  exactly one division fits; a box that also covers a number or Latin letter
  (10日間/とおかかん) gets no furigana rather than a wrong one.
- JLPT is the book's own level label, not an independent adjudication.
- The 22 original-source inconsistencies in `source-notes.json` (index number and
  page conflicts) are shown on the affected cards as transcription notes, not
  silently resolved. Japanese; translated in the English edition.
- Attach-only and publication-neutral in the keymap
  (`bugd.keymap.ATTACH_ONLY_ORDER`, `PUBLICATION_NEUTRAL_SOURCES`): it attaches
  after くらべてわかる, never moves an existing point, and may add lookup forms and
  redirect targets but never changes ones an earlier release published.
- The website lays the books out (`scripts/layout_nihongo_no_mori.py`): one card per entry, N3, then N2,
  then N1, each in the book's order with its chapter and section headings, which the transcription
  lacks. The furigana are
  the ones the books print (昨年 is read さくねん, printed きょねん). The formulas of N2-121 and N2-132
  and the table under N3-79 are laid out as printed, where the transcription has their pieces one after
  another. In Spanish the symbols of the formulas are spelled out and every short sample is translated.
  The books' exercises and their page of symbols are not included.

### 新完全マスター 文法 日本語能力試験 N4, N3, N2 and N1 (website only)
- Books: 『新完全マスター 文法 日本語能力試験 N4』, 『N3』, 『N2』 and 『N1』, スリーエーネットワーク.
- Only the website shows this source, in the original and Spanish editions (`bugd.source_layout.WEBSITE_ONLY`). It has
  no extractor and no records: it is not in the publication snapshot, the two Yomitan dictionaries or
  the English edition.
- Input: `data/layouts/shin_kanzen_entries.json`, transcribed on 2026-12-28 from scans of the printed pages. The
  scans are not committed.
- 614 entries (N4 108, N3 159, N2 185, N1 162) with 2,566 examples, one card per form, in the books'
  order with their part and lesson headings (`scripts/layout_shin_kanzen.py`). 32 pages about no single
  form (tables of forms by their origin, conjunctions, style) have a page of their own.
- The English the N4 and N3 books print is kept beside the Japanese. Their other translations, the exercises, the mock
  exams, the title pages of the parts, the drawings and the index are not included.
- JLPT is the level of the book.

### TRY! 日本語能力試験 文法から伸ばす日本語 N5, N4, N3, N2 and N1 (website only)
- Books: 『TRY! 日本語能力試験 文法から伸ばす日本語』 N5, N4, N3, N2 and N1, アスク出版.
- Only the website shows this source, in the original and Spanish editions, like 新完全マスター
  (`bugd.source_layout.WEBSITE_ONLY`).
- Input: `data/layouts/try_jlpt_entries.json`, transcribed on 2026-12-28 from scans of the printed pages. The
  scans are not committed.
- 534 entries (N5 61, N4 98, N3 113, N2 139, N1 123) with 2,490 examples, one card per numbered point, in the
  books' order with their chapters, importance stars and usage icons (`scripts/layout_try_jlpt.py`). The boxes and
  tables between the points are entries too; 6 about no grammar point have a page of their own.
- The English of the N5 to N2 books is kept beside the Japanese. The scan of N1 is the Chinese edition, whose
  Chinese repeats the text and is left out. The sample texts that open the chapters, the exercises, the mock
  exams, the drawings and the indexes are not included. The list of similar patterns of N2 is kept as references.
- One misprint is corrected: 消化器 for 消火器 in N1-60.
- JLPT is the level of the book.

### 日本語総まとめ 文法 N5, N4, N3, N2 and N1 (website only)
- Books: 『日本語総まとめ』 N5, N4, and 『日本語総まとめ 文法』 N3, N2 and N1, アスク出版.
- Only the website shows this source, in the original and Spanish editions, like 新完全マスター
  (`bugd.source_layout.WEBSITE_ONLY`).
- Input: `data/layouts/sou_matome_entries.json`, transcribed on 2026-12-28 from scans of the printed pages. The
  scans are not committed.
- 681 entries (N5 64, N4 87, N3 138, N2 199, N1 193) with 1,875 examples, one card per heading of the lessons, in the
  books' order with their weeks, days and usage marks (`scripts/layout_sou_matome.py`). The boxes of the seventh days
  (respectful language, conjunctions) are entries too; 2 about no grammar point have a page of their own.
- Of the N5 and N4 books only the grammar is included. The English, Chinese and Korean translations, which repeat the
  text, the exercises, the mock exams, the drawings and the indexes are not included. Week 3, day 2 of N5
  (printed pages 50 and 51), missing in the first scan, was added on 2026-12-29 from pictures of the pages.
- Two misprints of N1 are corrected: 休めると思ったが for 休める思ったが, and ついちゃった for ついちゃた.
- JLPT is the level of the book.

### GENKI I and II (website only)
- Books: Eri Banno et al., 『初級日本語 げんき』 *GENKI: An Integrated Course in Elementary Japanese* I and II, third
  edition, The Japan Times.
- Only the website shows this source (`bugd.source_layout.WEBSITE_ONLY`): the original in English and the Spanish
  edition, which follows the books' own Spanish translation with its misprints corrected and its gaps filled.
- Input: `data/layouts/genki_entries.json`, transcribed on 2026-12-28 from the pages of both editions, which are not
  committed.
- 204 entries (lessons 0-12 as N5, 13-23 as N4) with 648 examples, one card per point of the Grammar sections and per
  item of the Expression Notes, in the books' order (`scripts/layout_genki.py`), with the greetings, the numbers and the
  pages of useful expressions, kinship terms and gestures that the grammar index cites; 14 about no grammar point have
  a page of their own.
- The dialogues, vocabulary lists, exercises, readings, other culture notes, drawings, the reading and writing part and
  the indexes are not included. The romanization of lessons 1 and 2 is replaced by furigana.
- The books give no JLPT level; the site's is the usual equivalence.

### Tae Kim's Guide to Learning Japanese (website only)
- Author: Tae Kim. https://guidetojapanese.org/learn/grammar, licence CC BY-NC-SA 3.0 US
  (https://creativecommons.org/licenses/by-nc-sa/3.0/us/). The furigana and the Spanish translation are changes made
  here, under the same licence.
- Only the website shows this source (`bugd.source_layout.WEBSITE_ONLY`): the original in English and the Spanish
  edition. Each card links its lesson.
- Input: `data/layouts/tae_kim_entries.json`, made on 2026-12-29 from the site's pages.
- 56 lessons in the order of the guide's table of contents (`scripts/layout_tae_kim.py`), each one card, with their 974
  examples and dialogues, 3,125 vocabulary items, tables and summary boxes. The Chapter Overview is titled after the section
  it introduces, The Writing System.
- The videos, the recordings, the pages of exercises and the links that no longer work are not included. The kana
  charts, printed from right to left, are set from left to right.

### とびら 初級日本語 Tobira: Beginning Japanese (website only)
- Authors: Mayumi Oka, Junko Kondo, et al. Kurosio Publishers.
- Only the website shows this source (`bugd.source_layout.WEBSITE_ONLY`): the original in English and the Spanish
  edition. It is not on the web, so its cards have no link.
- Input: `data/layouts/tobira_beginning_entries.json`, transcribed on 2026-12-29 from the printed pages.
- 148 entries in the order of the books (`scripts/layout_tobira_beginning.py`): the grammar sections of volume I
  (lessons 1-10) and of volume II (lessons 11-20) with their Language Notes and Culture Notes. The Culture Note of
  lesson 18 is left out: it is an activity for listening to a song whose lyrics the book does not print.
- The dialogues, vocabulary, kanji, readings, activities and drawings are not included.
- The books give no JLPT level; the site's is the usual equivalence.

### All About Particles (Naoko Chino)
- Book: Naoko Chino, *All About Particles: A Handbook of Japanese Function Words*. English,
  with a translation for every example.
- Input: local Yomitan archive `All About Particles.zip`, revision `2026-01-09`, received
  2026-11-30 and committed as `data/sources/all_about_particles/all_about_particles.zip`.
- 69 numbered particles (the last 16 sentence-ending) with 279 senses and 634 examples,
  under 87 forms. The archive's index row (`!parti`) is not an entry; it supplies each
  particle's number and name, which head its section, because the book's notes refer to
  other particles by number ("#17, I-5"). The index and those references agree that
  だの is #45 and なり #46; the archive files them the other way round.
- Each sense keeps its own examples and notes in the book's order inside `explanation`:
  the notes refer to neighbouring examples, so the examples are not lifted into the
  `examples` list. Cards fold each sense's examples; articles show them open.
- Attach-only and publication-neutral, after 日本語の森. 27 particles join an existing
  point and 42 are separate senses on existing pages. Reviewed popup aliases cover the
  book's other forms; なぞ, なんぞ, ばかし, ばっかし, よりか and ねぇ are new headwords.
- The website lays the book out (`scripts/layout_all_about_particles.py`): one card per particle, under
  the book's number, with the text's page on https://ixrec.neocities.org/all-about-particles as its link.
  That page also has the preface and the introduction to the sentence-ending particles, which the
  archive lacks (cards 70 and 71), and the romanization of every example, against which the furigana
  was checked. Its wording is kept where the archive's differs (three notes) and its evident slips are
  corrected (a missing が and を that the romanization has, unclosed parentheses).

### くらべてわかる てにをは日本語助詞辞典 (Kurabete Joshi)
- Book: 佐伯玲子・影島充紀・井関幸・清島千春・氏原庸子,
  『くらべてわかる てにをは日本語助詞辞典』, Jリサーチ出版 (2024). Non-commercial learning use only.
- Input: a reviewed transcription of the book's 230 content pages (71 numbered TOC sections
  across 7 particle/affix groups plus 6 `授業用例文集` classroom-example collections), locked by
  digest in `data/sources/kurabete_joshi/` (`entries.jsonl` and `class-examples.jsonl`). The
  EPUB page images are not committed.
- 112 substantive entries (62 particles in Groups 1–5, 48 compound particles in Group 6 — the
  3 printed cross-reference-only stubs `67-1 〜ても`, `67-2 〜でも`, `67-4 〜のも` are skipped —
  and 2 affix pairs in Group 7) with 330 functions (`機能`), 496 rules (`公式`, with `○`/`×`
  judged pairs), 899 basic examples and 973 classroom examples (`授業用例文集`). Group 6 entries
  retain their `成分` breakdowns; `[接続]` formulas preserve struck-out characters as `<s>…</s>`.
  Japanese; translated in the English edition (with `○`/`×` judged Japanese sentences retained
  beside their English translations).
- Attach-only and publication-neutral, after All About Particles: 21 entries join an existing
  point, 70 are separate senses on existing pages, and 21 create new points (adding 15 compound-
  particle headwords: かと, かなあ, かね, かねえ, にさえ, にしか, にすら, にのみ, にばかり, ねえ,
  のね, のも, へと, よりは, をも). No published headword, URL or redirect changed.
- On the website each of the 112 entries is one card in the order of the book, with the class examples (授業用例文集) of
  the entry at its end (`scripts/layout_kurabete_joshi.py`). The text, the marks and the bold were checked against the printed
  pages; misprints are corrected (BWM, 子どもだけなく, 使われること多い…).

### Quartet 文型・表現ノート (Quartet)
- Books: 『Quartet: Intermediate Japanese Across the Four Language Skills』 1 and 2,
  The Japan Times. Non-commercial learning use only.
- Input: Markdown transcriptions of the grammar and expression notes (文型・表現ノート) of
  lessons 1–6 (`quartet1.md`) and 7–12 (`quartet2.md`), supplied by the repository owner and
  locked by digest in `data/sources/quartet/`.
- 140 grammar points (numbered points, or each of their uses) with 730 examples: the model
  dialogue keeps the book's English; the numbered examples are Japanese only and are translated
  in the English edition. Review sections, exercises and reading strategies are not extracted.
  English explanations.
- Attach-only and publication-neutral, after Kurabete Joshi: 75 points join an existing point,
  49 are separate senses on existing pages and 16 create new points. Reviewed library merges
  list ことになった, たうえで, のようだ and たとしても with ことになる, 上で, ようだ and としても.
- On the website every point of the transcription is one card in the book's order, 135 in
  all (`scripts/layout_quartet.py`); three that explain no grammar are listed without one. The Spanish edition leaves
  out the exercises about drawings or readings of the book (`bugd.practice`); the original keeps them.

### とびら 文法ノート (Tobira)
- Book: 『とびら：Gateway to Advanced Japanese — Learning through Content and Multimedia』,
  くろしお出版. Non-commercial learning use only.
- Input: a Markdown transcription of the grammar notes (文法ノート) of lessons 1–15, supplied
  by the repository owner and locked by digest in `data/sources/tobira/` (`tobira.md`).
- 247 grammar points (246 numbered points and 言語ノート14 助詞の省略) with 1,020 examples:
  English explanations and equivalents, formations, the lesson's reading quotes (本文) and
  Japanese-only examples, translated in the English edition.
- Attach-only and publication-neutral, after Quartet: 149 points join an existing point, 50
  are separate senses on existing pages and 48 create new points. Reviewed library merges
  list forms such as ことない, を中心とする and そう言えば with ことはない, を中心に and
  そういえば.
- On the website every note is one card in the book's order, 247 in all
  (`scripts/layout_tobira.py`).

### みんなの日本語 中級 文法解説 (Minna Chukyu)
- Books: 『みんなの日本語 中級 I・II 翻訳・文法解説 英語版』, スリーエーネットワーク.
  Non-commercial learning use only.
- Input: Markdown transcriptions of the grammar notes of lessons 1–12 (`chukyu1.md`) and
  13–24 (`chukyu2.md`), supplied by the repository owner and locked by digest in
  `data/sources/minna_chukyu/`.
- 226 grammar points with 733 examples: English explanations, formations and examples with the
  book's English translations; the 25 examples without one are translated in the English
  edition. In 中級 II a point's form is the words the book prints in bold.
- Attach-only and publication-neutral, after Tobira: 101 points join an existing point, 82
  are separate senses on existing pages and 43 create new points.
- On the website every point is one card in the books' order, 226 in all
  (`scripts/layout_minna.py`).

### みんなの日本語 初級 文法解説 (Minna Shokyu)
- Books: 『みんなの日本語 初級 I・II 翻訳・文法解説 スペイン語版』, スリーエーネットワーク.
  Non-commercial learning use only.
- Input: Markdown transcriptions of the Notas gramaticales of lessons 1–25 (`shokyu1.md`) and
  26–50 (`shokyu2.md`), supplied by the repository owner and locked by digest in
  `data/sources/minna_shokyu/`.
- 242 grammar points with 666 examples: Spanish explanations, formations and examples with the
  book's Spanish translations. The Spanish edition shows them as printed; the English edition
  translates the explanations from Spanish and the examples from Japanese. Points that are not
  grammar (numbers, demonstrative tables, word lists, set phrases such as そうですか) are not
  extracted.
- Attach-only and publication-neutral, after Minna Chukyu: 77 points join an existing point,
  100 are separate senses on existing pages and 65 create new points.
- The website does show the points left out of the dictionaries: every one is a card in the
  books' order, 253 in all (`scripts/layout_minna.py`); four (such as greetings) are listed
  without a grammar.
- Reviewed library merges for both books list forms such as じゃなくて, ってことだ, わけである
  and でしょうか with ではなくて, ということだ, わけだ and でしょう.

## Attribution
- Preserve per-source label on every merged entry: a statement is never detached
  from the source that made it.

## Reference data (validation gates, not dictionary content)

### KANJIDIC2 — per-kanji reading gate
- Source: KANJIDIC2, Electronic Dictionary Research and Development Group (EDRDG),
  licence CC BY-SA 4.0. https://www.edrdg.org/wiki/index.php/KANJIDIC_Project
- Used only by the reading gate (`src/bugd/readings.py`) to check that a
  contribution's `reading` is a structurally possible kana rendering of its own
  written form. It is NOT dictionary content and ships as a distilled asset, not
  the full XML.
- Distilled asset: `src/bugd/data/kanji_readings.json` (on/kun/nanori readings
  only, hiragana; 13,108 kanji). Its `_provenance` block pins the upstream XML.gz
  `sha256` and `databaseVersion`; the asset is byte-reproducible from that pinned
  source via `python scripts/distil_kanjidic.py <kanjidic2.xml.gz> src/bugd/data/kanji_readings.json`
  (stdlib-only, no third-party dependency).
- Pinned upstream: kanjidic2.xml.gz, sha256
  `dccb9cf78b3a56d139350939cec2afe4efd866eff213f9be8cd0dd5cbdcfead6`,
  database version `2026-251`.

### Headword readings — JMdict, SudachiDict, Jiten
- `website/data/headword-readings.json` gives a kana reading to each kanji
  headword that no source spells exactly. Popups print it as furigana and find
  the headword by it.
- Built by `scripts/resolve_headword_readings.py --jmdict JMdict_e.gz`, an
  acquisition step; normal builds only read the committed catalog. Each record
  keeps its evidence and the basis of its decision.
- Evidence, in order of trust: a reading the source prints beside the headword;
  JMdict's reading of the whole headword, chosen by the headword's own example
  sentences when JMdict lists several; agreement of Sudachi, Jiten and
  JMdict-per-token readings; then reviewed decisions in the script's `REVIEWED`.
- JMdict: Electronic Dictionary Research and Development Group, CC BY-SA 4.0,
  https://www.edrdg.org/jmdict/j_jmdict.html. Pinned `JMdict_e.gz` sha256
  `a84c95984295173c4a6dff2d37c16697aa7b42b469146bb0a55578d940076c5f`, created
  2026-10-07.
- SudachiPy 0.6.10 with SudachiDict-full 20260116 (Apache-2.0, Works Applications).
- Jiten (https://jiten.moe, Apache-2.0) `/api/vocabulary/parse` and word
  furigana; the responses used are committed in `data/readings/jiten-responses.json`.
- Every reading still passes the exact-spelling gate in `src/bugd/readings.py`.

### Reading corrections (UGD-11c-B)
- `data/corrections/readings.json` is an evidence-backed overlay correcting nine
  upstream publisher readings that are impossible/wrong for their written form.
  Applied deterministically at merge (contribution level, keymap-preserving),
  fail-closed if any correction matches no row. Each entry cites its evidence;
  none is invented. See the file's `_meta` block.
