from __future__ import annotations

import copy
import json
import pathlib

import pytest

from bugd.banks import build_term_entry
from bugd.english import MODEL, PROMPT_VERSION, collect_requests, english_corpus, translation_key
from bugd.model import Example, GrammarPoint
from bugd.merge import MergedEntry
from bugd.pipeline import entry_to_json
from bugd.site_links import grammar_path, grammar_url
from bugd.unify import build_contribution, contribution_from_json, contribution_to_json, to_grammar_point
from bugd.website import build_site, point_page, prose
from bugd.keymap import primary_key


@pytest.fixture
def no_layouts(monkeypatch):
    """The records of the test stand for a source whose entries are not laid out."""
    from bugd import source_layout
    source_layout._page_of_record.cache_clear()
    monkeypatch.setattr(source_layout, '_layouts', {})
    yield
    source_layout._page_of_record.cache_clear()


def corpus():
    point = GrammarPoint(source='kurabete', source_id='1', row_uid='kurabete:1', expression='ながら',
                         meaning='二つの動作を同時に行う。', explanation='同じ人の動作に使う。',
                         examples=tuple(Example(f'例文{i}。') for i in range(9)),
                         provenance={'sourceLabel': '日本語文型辞典'})
    return {'sourceLabels': {'kurabete': 'くらべてわかる'},
            'entries': [entry_to_json(MergedEntry('ながら', contributions=[point]))]}


def translations(data):
    points = [p for entry in data['entries'] for p in entry['contributions']]
    return {'model': MODEL, 'promptVersion': PROMPT_VERSION,
            'translations': {key: 'Translated explanation.' if request['kind'] == 'definition' else 'An example sentence.'
                             for key, request in collect_requests(points).items()}}


def test_english_build_requires_every_translation_and_preserves_original_corpus():
    data = corpus()
    before = copy.deepcopy(data)
    cache = translations(data)
    output = english_corpus(data, cache)
    assert data == before
    point = output['entries'][0]['contributions'][0]
    assert point['meaning'] == 'Translated explanation.'
    assert point['examples'][0]['japanese'] == '例文0。'
    assert point['examples'][0]['english'] == 'An example sentence.'
    assert point['provenance']['englishTranslation']['original']['meaning'] == before['entries'][0]['contributions'][0]['meaning']
    assert point['provenance']['englishTranslation']['models'] == [MODEL]
    assert output['translationModels'] == [MODEL]
    del cache['translations'][translation_key('同じ人の動作に使う。')]
    with pytest.raises(ValueError, match='Missing English translation'):
        english_corpus(data, cache)


def test_authored_english_counterpart_is_kept():
    data = corpus()
    point = data['entries'][0]['contributions'][0]
    point['source'] = 'aiueo'
    point['meaning'] = 'while; at the same time'
    point['explanation'] = 'The source-authored English explanation.'
    point['explanation_ja'] = '日本語の説明。'
    output = english_corpus(data, translations(data))
    assert output['entries'][0]['contributions'][0]['explanation'] == point['explanation']


def test_bilingual_prose_and_ruby_survive_unified_round_trip():
    point = GrammarPoint(source='aiueo', source_id='1', row_uid='aiueo:1', expression='ながら',
                         explanation='While.', explanation_ja='同時。', nuance_ja='注意。',
                         examples=(Example('本。', japanese_html='<ruby>本<rt>ほん</rt></ruby>。'),))
    contribution = build_contribution('aiueo', entry_to_json(MergedEntry('ながら', contributions=[point]))['contributions'][0],
                                      canonical_key='ながら', source_label='AIUEO')
    restored = contribution_from_json(contribution_to_json(contribution))
    projected = to_grammar_point(restored, expression='ながら')
    assert projected.explanation_ja == point.explanation_ja
    assert projected.nuance_ja == point.nuance_ja
    assert projected.examples == point.examples


def test_site_and_dictionary_share_stable_links_and_full_examples(tmp_path, no_layouts):
    data = corpus()
    result = build_site(data, tmp_path, translations=translations(data))
    assert result['editions'] == 2
    original = (tmp_path / grammar_path('ながら') / 'index.html').read_text()
    english = (tmp_path / grammar_path('ながら', english=True) / 'index.html').read_text()
    for i in range(9):
        assert f'例文{i}。' in original
        assert f'例文{i}。' in english
    assert 'Read the original source text' in english
    assert '二つの動作を同時に行う。' in english
    row = build_term_entry(MergedEntry('ながら', contributions=[GrammarPoint('kurabete','1','ながら')]), 1)
    footer = row[5][0]['content']['content'][-1]
    assert footer['content']['href'] == grammar_url('ながら')
    search = json.loads((tmp_path / 'en' / 'search.json').read_text())
    assert search[0]['path'] == grammar_path('ながら', english=True)


def test_source_html_is_escaped_or_sanitized():
    assert '<script>' not in prose('A <script>alert(1)</script> example.')
    output = prose('<div onclick="alert(1)"><ruby>本<rt>ほん</rt></ruby></div>')
    assert 'onclick' not in output
    assert '<ruby>本<rt>ほん</rt></ruby>' in output


def test_website_keeps_every_sense_instead_of_the_popup_limit():
    data = corpus()
    entry = data['entries'][0]
    entry['contributions'] = [dict(entry['contributions'][0], source_id=str(i), row_uid=f'kurabete:{i+1}', notes=f'独立の用法{i}。') for i in range(7)]
    page = point_page(entry, data['sourceLabels'], entry, english=False)
    assert all(f'独立の用法{i}。' in page for i in range(7))


def test_alias_links_open_all_explanations_without_an_extra_click(tmp_path, no_layouts):
    data = corpus()
    alias = GrammarPoint('folded', 'alias', '〜ながら', provenance={'aliasOf': 'ながら'})
    data['entries'].append(entry_to_json(MergedEntry('〜ながら', contributions=[alias])))
    build_site(data, tmp_path, translations=translations(data))
    original = (tmp_path / grammar_path('〜ながら') / 'index.html').read_text()
    english = (tmp_path / grammar_path('〜ながら', english=True) / 'index.html').read_text()
    assert '二つの動作を同時に行う。' in original
    assert 'Translated explanation.' in english
    assert all(f'例文{i}。' in english for i in range(9))
    assert data['entries'][1]['contributions'][0]['meaning'] is None


def test_library_lists_each_grammar_point_once_with_its_spellings(tmp_path, no_layouts):
    data = corpus()
    for form, source in (('〜ながら', 'folded'), ('乍ら', 'declared')):
        alias = GrammarPoint(source, form, form, provenance={'aliasOf': 'ながら'})
        data['entries'].append(entry_to_json(MergedEntry(form, contributions=[alias])))
    result = build_site(data, tmp_path, translations=translations(data))
    assert result['grammarForms'] == 3
    assert result['grammarEntries'] == 1
    for english in (False, True):
        base = tmp_path / ('en' if english else '')
        search = json.loads((base / 'search.json').read_text())
        assert [r['expression'] for r in search] == ['ながら']
        assert search[0]['forms'] == ['ながら', '乍ら', '〜ながら']
        home = (base / 'index.html').read_text()
        about = (base / 'about' / 'index.html').read_text()
        assert '1 grammar entries' in home and '>1</strong><span>grammar entries' in about
        # The introduction, figures and download live on the About page, below the library no more.
        assert 'id="download"' in about and 'id="download"' not in home and 'class="hero' not in home
        assert 'about/#download' in home and 'id="library"' not in about
        # Installed dictionaries link to every spelling: those pages keep all
        # explanations and point to the entry the library lists.
        spelling = (tmp_path / grammar_path('乍ら', english=english) / 'index.html').read_text()
        assert '<h1 lang="ja">乍ら</h1>' in spelling
        assert all(f'例文{i}。' in spelling for i in range(9))
        assert f'href="../../{"../" if english else ""}{grammar_path("ながら", english=english)}"' in spelling
        assert f'rel="canonical" href="{grammar_url("ながら", english=english)}"' in spelling
        main = (tmp_path / grammar_path('ながら', english=english) / 'index.html').read_text()
        assert 'class="main-entry"' not in main
        # Sources are chosen above the explanations, not listed in a sidebar.
        assert 'class="source-picker"' in main and 'entry-sidebar' not in main
        assert main.index('class="source-picker"') < main.index('class="source-section"')
        assert 'data-pick=' not in main and 'class="chip-solo"' not in main and 'class="chip-toggle"' in main and 'data-source=' in main
    sitemap = (tmp_path / 'sitemap.xml').read_text()
    assert grammar_url('ながら') in sitemap and grammar_url('乍ら') not in sitemap


def test_combined_affirmative_and_negative_heading_is_not_filed_as_the_affirmative():
    combined = primary_key({'expression': '〜に 値する・〜に 値しない'})
    assert combined != primary_key({'expression': 'に値する'})
    assert combined != primary_key({'expression': 'に値しない'})


def test_text_a_model_returned_unchanged_is_not_labelled_a_translation():
    data = corpus()
    point = data['entries'][0]['contributions'][0]
    point['structure'] = 'Ｖるようになる'
    cache = translations(data)
    cache['translations'][translation_key('Ｖるようになる')] = 'Ｖるようになる'
    for index in range(9):
        cache['translations'][translation_key(f'例文{index}。', 'sentence')] = f'例文{index}。'
    translated = english_corpus(data, cache)['entries'][0]['contributions'][0]
    assert translated['structure'] == 'Ｖるようになる'
    assert 'structure' not in translated['provenance']['englishTranslation']['original']
    assert translated['provenance']['englishTranslation']['exampleCount'] == 0
    assert all(example.get('english') is None for example in translated['examples'])
    # A contribution whose every requested text came back unchanged has no label.
    point['meaning'] = point['explanation'] = None
    untouched = english_corpus(data, cache)['entries'][0]['contributions'][0]
    assert 'englishTranslation' not in untouched.get('provenance', {})


def test_a_source_register_marking_is_shown_on_card_and_page():
    register = 'Used mainly in written language'
    point = GrammarPoint('dojg', '1', 'あたかも', row_uid='dojg:1', explanation='As if.',
                         provenance={'register': register, 'sourceLabel': 'DoJG'})
    row = build_term_entry(MergedEntry('あたかも', contributions=[point]), 1)
    assert register in json.dumps(row, ensure_ascii=False)
    assert '"register": ""' in json.dumps(row, ensure_ascii=False)
    data = {'sourceLabels': {'dojg': 'DoJG'}, 'entries': [entry_to_json(MergedEntry('あたかも', contributions=[point]))]}
    entry = data['entries'][0]
    page = point_page(entry, data['sourceLabels'], entry, english=False)
    assert f'<span class="register">{register}</span>' in page
    assert '1 source perspective</span>' in page


def test_prose_keeps_paragraphs_and_line_breaks_with_inline_html():
    rendered = prose("【機能1】見出し\n公式1：説明。\n\n○ 私は<s>私が</s>行った。\n× 誤用例。")
    assert rendered == (
        '<p>【機能1】見出し<br>公式1：説明。</p>'
        '<p>○ 私は<span class="omitted">私が</span>行った。<br>× 誤用例。</p>'
    )


def test_examples_the_explanation_already_contains_are_not_repeated():
    from bugd.website import repeated_examples
    point = {'explanation': '<p>例：<ruby>音楽<rt>おんがく</rt></ruby>を聞きながら勉強する。</p><p>What is the attribute form of について?</p>',
             'examples': [{'japanese': '音楽を聞きながら勉強する。'}, {'japanese': 'What is the attribute form of について?'},
                          {'japanese': '歩きながら話す。'}, {'japanese': 'まだまだ'}]}
    assert repeated_examples(point) == {0, 1}


def test_imabi_furigana_is_restored_only_from_the_same_lesson():
    import bugd.website as website
    website._IMABI_RUBY, website._IMABI_PATTERNS = {'7': {'圧制あっせい': '圧制<rt>あっせい</rt>', '日ひ': '日<rt>ひ</rt>'}}, {}
    try:
        assert website.restore_imabi_ruby('<p>自由と圧制あっせいについて</p>', 7) == \
            '<p>自由と<ruby>圧制<rt>あっせい</rt></ruby>について</p>'
        assert website.restore_imabi_ruby('<p>自由と圧制あっせいについて</p>', 8) == '<p>自由と圧制あっせいについて</p>'
        assert website.restore_imabi_ruby('<a title="圧制あっせい">x</a>', 7) == '<a title="圧制あっせい">x</a>'
    finally:
        website._IMABI_RUBY, website._IMABI_PATTERNS = None, {}



def test_merge_grammar_lists_one_entry_with_every_explanation_and_keeps_each_form():
    from bugd.website import merge_grammar
    point = lambda source, uid: {"source": source, "row_uid": uid}
    groups = {"とたん": {"expression": "とたん", "variants": ["～とたん"], "contributions": [point("a", 1), point("b", 2)]},
              "途端に": {"expression": "途端に", "variants": [], "contributions": [point("c", 3), point("a", 1)]},
              "ながら": {"expression": "ながら", "variants": [], "contributions": [point("a", 4)]}}
    main_of = merge_grammar(groups, {form: form for form in groups}, [["とたん", "途端に", "missing"]])
    assert main_of == {"とたん": "とたん", "途端に": "とたん", "ながら": "ながら"}
    assert [p["row_uid"] for p in groups["とたん"]["contributions"]] == [1, 2, 3]
    assert groups["とたん"]["variants"] == ["～とたん", "途端に"]
    assert [p["row_uid"] for p in groups["途端に"]["contributions"]] == [3, 1]


def test_reviewed_grammar_merges_keep_different_grammar_apart():
    import json
    from bugd.website import GRAMMAR_MERGES
    groups = json.loads(GRAMMAR_MERGES.read_text(encoding="utf-8"))["groups"]
    together = lambda a, b: any(a in g and b in g for g in groups)
    assert together("とたん", "た途端に") and together("あげく", "挙句") and together("ご", "ご～") and together("ばかり", "ばっかり") and together("その上", "そのうえ") and together("きり", "たきり")
    for a, b in [("そんな", "そんなに"), ("ばかり", "たばかり"), ("より", "寄り"), ("いく", "行く"),
                 ("以前", "依然"), ("ことがある", "たことがある"), ("つもり", "たつもり"), ("そうです", "そうです（伝聞）"), ("よう", "よう（様子）"), ("まま", "ままに"), ("あまり", "あまり〜ない"), ("もの", "ものの"), ("まい", "毎"), ("ようとする", "ようともしない")]:
        assert not together(a, b), (a, b)


def lessons_script(name='layout_yokubi'):
    import importlib.util
    path = pathlib.Path(__file__).resolve().parents[1] / 'scripts' / f'{name}.py'
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_a_laid_out_lesson_keeps_its_source_order():
    from bugd.source_layout import layouts, plain_text
    script = lessons_script()
    title, blocks = script.markdown_blocks(
        '# T\n\nOne **big** thing.\n\n<pre>\n人<b>だ</b>\nIt is a person.\n\nはい\n</pre>\n\nTwo:\n- a\n- b\n\n'
        '| Plain | Past |\n|---|---|\n| 見**る** | 見**た** |\n<div class="warning">\nCareful.\n</div>\nSee [Lesson 3](./Lesson3.md).\n')
    assert title == 'T'
    assert blocks == [{'p': 'One **big** thing.'}, {'examples': [{'ja': '人**だ**', 'tr': 'It is a person.'}, {'ja': 'はい'}]},
                      {'p': 'Two:'}, {'list': ['a', 'b']}, {'table': {'head': ['Plain', 'Past'], 'rows': [['見**る**', '見**た**']]}},
                      {'note': 'Careful.'}, {'p': 'See [Lesson 3](lesson:3).'}]
    assert script.with_readings('人**だ**', {'人だ': '{人|ひと}だ'}, set(), whole=True) == '{人|ひと}**だ**'
    # All 64 lessons, and the Spanish version has every example, in the same order.
    yokubi = {key: layout for key, layout in layouts().items() if key.startswith('yokubi:')}
    assert [layout['number'] for layout in yokubi.values()] == list(range(64))
    examples = lambda version: [plain_text(item['ja']) for block in version['blocks']  # noqa: E731
                                for item in block.get('examples', []) if 'ja' in item]
    for key, layout in yokubi.items():
        original = [text.replace('<verb>', '<verbo>').replace('<noun>', '<sustantivo>').replace(' or ', ' / ')
                    for text in examples(layout['source'])]
        assert examples(layout['es']) == original, key


def test_every_card_is_in_the_list_of_its_source():
    """Also those filed under a form that the merges joined to another entry (`ばあいは` to `場合`)."""
    from bugd.source_layout import layouts, one_card_per_lesson
    from bugd.website import grouped_entries, main_entries, merge_grammar, source_entries
    forms = dict.fromkeys(form for layout in layouts().values() for form in layout['grammar'])
    lessons = {key.split(':')[0]: key.split(':')[0] for key in layouts()}
    corpus = {'entries': [{'expression': form, 'contributions': [
        {'source': 'dojg', 'source_id': form, 'row_uid': f'dojg:{form}', 'explanation': 'x', 'examples': []}]} for form in forms]}
    corpus['entries'][0]['contributions'] += [{'source': source, 'source_id': 'old', 'row_uid': f'{source}:old', 'examples': []}
                                              for source in lessons]  # the site lays out the sources it has
    groups = grouped_entries(one_card_per_lesson(corpus))
    main_of = merge_grammar(groups, main_entries(groups))
    rows = source_entries(groups, main_of, lessons)
    listed = [row['u'] for source in lessons for row in rows[source]]
    assert sorted(listed) == sorted(layouts()) and len(listed) == len(set(listed))


def test_a_lesson_is_one_explanation_on_the_grammar_it_explains():
    from bugd.source_layout import layouts, one_card_per_lesson
    from bugd.website import grouped_entries, main_entries, point_page, source_entries
    record = lambda form, uid: {'source': 'yokubi', 'source_id': f'lesson-36:{form}', 'row_uid': uid,  # noqa: E731
                                'explanation': 'old', 'examples': []}
    other = {'source': 'ninjal_bunkei', 'source_id': '1', 'row_uid': 'ninjal_bunkei:1', 'explanation': 'other', 'examples': []}
    corpus = {'entries': [{'expression': form, 'contributions': points} for form, points in [
        ('や', [record('や', 'yokubi:53')]), ('とか', [record('とか', 'yokubi:54')]), ('い', [other, record('い', 'yokubi:7')])]]}
    laid = one_card_per_lesson(corpus)
    groups = grouped_entries(laid)
    rows = source_entries(groups, main_entries(groups), {'yokubi': 'Yokubi'})['yokubi']
    assert [(row['n'], row['u'], [place[0] for place in row['g']]) for row in rows] == [(36, 'yokubi:lesson-36', ['や', 'とか'])]
    assert [point['source'] for point in groups['い']['contributions']] == ['ninjal_bunkei']
    page = point_page(groups['や'], {'yokubi': 'Yokubi'}, groups['や'], english=False)
    assert page.count('data-source-row=') == 1 and page.index('スプーン') < page.index('サンドイッチ')
    books = ('quartet:', 'tobira:', 'minna_shokyu:', 'minna_chukyu:', 'tobira_beginning:', 'dojg:', 'nihongo_no_mori:', 'shin_kanzen:', 'try_jlpt:', 'sou_matome:', 'genki:', 'hjgp_en:', 'donna_toki:', 'kurabete:', 'kurabete_joshi:')   # these have no site; three pages of others are no longer on theirs
    addresses = [layout['url'] for key, layout in layouts().items() if layout['url'] and not key.startswith(books)]
    assert len(set(addresses)) == len(addresses) >= sum(not key.startswith(books) for key in layouts()) - 3
    # A form left with no explanation would break its published page.
    import pytest
    with pytest.raises(ValueError):
        one_card_per_lesson({'entries': [{'expression': 'unlisted', 'contributions': [record('x', 'yokubi:1')]}]})


def test_every_edewakaru_post_is_laid_out_in_both_editions():
    import re
    from bugd.source_layout import blocks_html, layout_key, layouts, plain_text
    posts = {key: layout for key, layout in layouts().items() if key.startswith('edewakaru:')}
    assert [layout['number'] for layout in posts.values()] == list(range(1, 970))
    for key, layout in posts.items():
        ours, theirs = layout['source']['blocks'], layout['es']['blocks']
        assert layout['grammar'] and layout['illustration'] and layout['url'].endswith(f"/archives/{key.split('-')[1]}.html")
        # The Spanish has the same examples and lists in the same order; it only leaves out text that announced lost links.
        assert [list(block) for block in ours if 'p' not in block and 'sub' not in block] == [
            list(block) for block in theirs if 'p' not in block and 'sub' not in block], key
        assert len(theirs) <= len(ours)
        sentence = lambda text: re.sub(r'\s*(?:（\{復習\|ふくしゅう\}：.*?）(?=\n|$|【)|\{復習\|ふくしゅう\}.*)', '', text, flags=re.S)  # noqa: E731
        for kind in ('examples', 'list', 'forms', 'sense'):
            for mine, its in zip([b[kind] for b in ours if kind in b], [b[kind] for b in theirs if kind in b]):
                assert len(mine) == len(its), key
                if kind == 'examples':
                    assert [sentence(item['ja'])[:12] for item in mine] == [sentence(item['ja'])[:12] for item in its], key
        # Every reference left in the Spanish goes to a page of the library.
        assert not re.search(r'\(Repaso: (?!\[)', str(theirs)) and layout['url'] not in str(ours) + str(theirs), key
        for version in (ours, theirs):
            text = blocks_html(version, 'es', lambda number: f'post-{number}')
            assert '{' not in text and '**' not in text and '](' not in text, key
        assert all(f'edewakaru:post-{number}' == layout_key('edewakaru', number) and f'edewakaru:post-{number}' in posts
                   for number in re.findall(r'\(lesson:(\d+)\)', str(ours)))
    # Furigana is not added where the post gives the reading itself.
    script = lessons_script('layout_edewakaru')
    readings = {'文型（ぶんけい）と母': '{文型|ぶんけい}（ぶんけい）と{母|はは}'}
    assert script.with_readings('文**型**（ぶんけい）と**母**', readings, set(), whole=True) == '文**型**（ぶんけい）と**{母|はは}**'
    assert plain_text('**{母|はは}**') == '母'


def test_every_nihongo_net_post_is_laid_out_in_both_editions():
    import json
    import re
    from bugd.source_layout import blocks_html, layouts, plain_text
    root = pathlib.Path(__file__).resolve().parents[1]
    posts = {key: layout for key, layout in layouts().items() if key.startswith('nihongo_net:')}
    source = json.loads((root / 'data/layouts/nihongo_net_posts.json').read_text(encoding='utf-8'))
    assert len(posts) == 505 and list(posts) == [f'nihongo_net:post-{number}' for number in source]
    sentences = lambda blocks: [item['ja'] for block in blocks for item in block.get('examples', [])]  # noqa: E731
    for key, layout in posts.items():
        ours, theirs = layout['source']['blocks'], layout['es']['blocks']
        assert layout['grammar'] and re.fullmatch('N[1-5]', layout['level'])
        # Nothing the site says is lost or moved: only furigana is added.
        original = source[key.split('-')[1]]
        assert plain_text(str(sentences(ours))) == plain_text(str(sentences(original['blocks'])))
        # A sentence that the site prints twice in one group appears once in Spanish; a dialogue may repeat a line.
        once = [item['ja'] for block in ours for n, item in enumerate(block.get('examples', []))
                if '：' in item['ja'] or item['ja'] not in [other['ja'] for other in block['examples'][:n]]]
        assert once == sentences(theirs) and all(item['tr'] for block in theirs for item in block.get('examples', [])), key
        forms = lambda blocks: sum(len(block.get('forms', [])) for block in blocks)  # noqa: E731
        assert forms(theirs) <= forms(ours) <= forms(theirs) + sum('note' in block for block in theirs), key   # their notes stand apart
        assert 'Significado' in [block.get('h') for block in theirs], key
        for version, lang in ((ours, 'ja'), (theirs, 'es')):
            text = blocks_html(version, lang, lambda number: f'post-{number}')
            assert not re.search(r'\{|\*\*|~~|\]\(', text), key
        for number in re.findall(r'\(lesson:(\d+)\)', str(ours) + str(theirs)):
            assert f'nihongo_net:post-{number}' in posts


def test_a_japanese_source_marks_what_it_says_in_english():
    from bugd.source_layout import blocks_html
    html = blocks_html([{'h': '英訳'}, {'p': '"even if 〜"'}, {'sense': ['〜しても', 'Used to say that']},
                        {'forms': ['V~~ます~~ + ながら']}, {'examples': [{'ja': '私', 'tr': 'I am here.'}]}], 'ja')
    assert '<p><span lang="en">"even if <span class="ja-term" lang="ja">〜</span>"</span></p>' in html
    assert '<li>〜しても</li><li><span lang="en">Used to say that</span></li>' in html
    assert 'V<s>ます</s> + ながら' in html and '<p class="example-english" lang="en">I am here.</p>' in html


def test_forms_folded_into_another_grammar_go_back_to_their_own():
    from bugd.source_layout import one_card_per_lesson
    record = lambda source, uid, **more: {'source': source, 'source_id': uid, 'row_uid': uid, 'examples': [], **more}  # noqa: E731
    url = 'https://nihongokyoshi-net.com/2019/02/14/jlptn1-grammar-tsu-tsu/'
    corpus = {'entries': [
        {'expression': 'つつ', 'contributions': [record('dojg', 'dojg:259'), record('hjgp_en', 'hjgp_en:410'),
                                                 record('nihongo_net', 'nihongo_net:31', provenance={'producerLinks': [url]})]},
        {'expression': 'つ〜つ', 'contributions': [record('folded', '', provenance={'aliasOf': 'つつ'})]},
        {'expression': 'つ…つ', 'contributions': [record('folded', '', provenance={'aliasOf': 'つつ'})]}]}
    now = {entry['expression']: entry['contributions'] for entry in one_card_per_lesson(corpus)['entries']}
    assert 'hjgp_en:410' not in [point['row_uid'] for point in now['つつ']]
    assert [point['row_uid'] for point in now['つ〜つ']] == ['hjgp_en:post-414', 'nihongo_net:post-6501']
    assert now['つ…つ'][0]['provenance']['aliasOf'] == 'つ〜つ'


def test_the_cards_of_an_edewakaru_post_are_links_where_the_blog_has_them():
    """The dictionary of the source lost the cards for other posts; they come from edewakaru_cards.json."""
    from bugd.source_layout import blocks_html, layouts
    for version, caption, label in (('source', '【「なり」がつく{文型|ぶんけい}】', '復習'), ('es', 'Estructuras con 「なり」', 'Repaso')):
        blocks = layouts()['edewakaru:post-27198426'][version]['blocks']   # 〜なりとも
        assert blocks[-2] == {'sub': caption}
        assert [link.rsplit(':', 1)[1] for link in blocks[-1]['list']] == ['20709252)', '20709273)', '11384883)', '22134591)']
        assert '(lesson:24214805)' in blocks[-4]['see'][0]
        examples = next(block['examples'] for block in blocks if 'examples' in block)
        assert ['see' in item for item in examples] == [True, False, True, True, False]
        page = blocks_html(blocks, 'es' if version == 'es' else 'ja', lambda target: f'post-{target}')
        assert 'class="example-see"' in page and 'class="layout-see"' in page and f'{label}</span>' in page
        assert 'href="post-16533054"' in page
    # A title with no card under it in the blog is a heading, not a link.
    assert {'sub': 'めったに〜ない'} in layouts()['edewakaru:post-13025346']['es']['blocks']


def test_references_are_on_a_line_of_their_own_and_a_series_is_a_block():
    import re
    from bugd.source_layout import blocks_html, layouts, without_references
    one, two = '[〜てくる](lesson:1)', '[〜でも](entry:でも)'
    assert without_references(f'→ ¿Comemos? (Repaso: {one}) (Repaso: {two})', spanish=True) == ('→ ¿Comemos?', [one, two])
    assert without_references(f'Igual que 「ない」 (Repaso: {one}) y 「だ」.', spanish=True) == ('Igual que 「ない」 y 「だ」.', [one])
    assert without_references(f'* 「もう〜」 (Repaso: {one})', spanish=True) == ('', [one])
    # The original keeps the references that are inside a sentence.
    assert without_references(f'これ（復習：{one}）です', spanish=False) == (f'これ（復習：{one}）です', [])
    assert without_references(f'これです\n（{{復習|ふくしゅう}}：{one}）', spanish=False) == ('これです', [one])
    page = blocks_html([{'examples': [{'ja': 'あ', 'tr': f'A (Repaso: {one})', 'see': [one, two]}]}, {'p': f'(Repaso: {two})'},
                        {'sub': '【「こと」シリーズ】'}, {'list': [one, two]}, {'list': ['uno', one]}], 'es', lambda target: f'p-{target}')
    assert page.count('class="see-label"') == 1 and page.count('href="p-1"') == 3 and page.count('layout-series') == 1
    assert '<h5 class="series-title">' in page and '【' not in page and 'layout-list' in page
    for key, layout in layouts().items():
        if key.startswith('edewakaru:'):
            blocks = layout['es']['blocks']
            page = blocks_html(blocks, 'es', lambda target: f'p-{target}')
            assert '(Repaso' not in page and {f'p-{t}' for t in re.findall(r'\]\((?:lesson|entry):([^)]+)\)', str(blocks))} == set(
                re.findall(r'href="(p-[^"]+)"', page)), key


def test_the_editor_knows_every_block_and_standard_heading():
    """blocks.js reads and writes what blocks_html prints; a new block or heading has to be added there too."""
    import re
    from bugd.source_layout import STANDARD_HEADINGS, blocks_html
    from bugd.website import ASSETS_DIR, shell
    script = (ASSETS_DIR / 'blocks.js').read_text(encoding='utf-8')
    names = set(re.findall(r'"([^"]+)"', script.split('const STANDARD = new Set([', 1)[1].split('])', 1)[0]))
    assert names == set(STANDARD_HEADINGS) | set(STANDARD_HEADINGS.values())
    link = '[〜でも](entry:でも)'
    page = blocks_html([{'p': 'a'}, {'h': 'a'}, {'sub': 'a'}, {'list': ['a', f'b (Repaso: {link})']}, {'list': [link]}, {'note': 'a'}, {'see': [link]},
                        {'forms': ['a']}, {'sense': ['a']}, {'examples': [{'ja': 'あ', 'tr': 'a\n→ b', 'see': [link]}]},
                        {'table': {'head': ['a'], 'rows': [['b']]}}], 'es', lambda target: 'x')
    for name in set(re.findall(r'class="([a-z-]+)', page)) - {'ja-term', 'cell-gloss', 'layout-table'}:
        assert name in script or name.replace('layout-', 'l-') in script, name
    html = shell('T', '', root='', path='', alternate='', english=False)
    assert html.index('quiz.js') < html.index('blocks.js') < html.index('edit.js')


def test_an_edewakaru_post_is_one_explanation_and_its_spellings_keep_it():
    from bugd.source_layout import one_card_per_lesson
    from bugd.website import grouped_entries, point_page
    url = 'https://www.edewakaru.com/archives/27189434.html'   # 〜に至る
    record = lambda form, uid: {'source': 'edewakaru', 'source_id': form, 'row_uid': uid, 'reading': 'にいたる',  # noqa: E731
                                'explanation': 'old', 'examples': [], 'provenance': {'producerLinks': [url]}}
    other = {'source': 'ninjal_bunkei', 'source_id': '1', 'row_uid': 'ninjal_bunkei:1', 'explanation': 'other', 'examples': []}
    corpus = {'entries': [{'expression': 'に至る', 'contributions': [record('に至る', 'edewakaru:1'), record('に至る', 'edewakaru:2')]},
                          {'expression': 'にいたる', 'contributions': [record('にいたる', 'edewakaru:3')]},
                          {'expression': 'ない', 'contributions': [other, record('ない', 'edewakaru:4')]}]}
    laid = one_card_per_lesson(corpus, spanish=True)
    shown = {entry['expression']: [point['row_uid'] for point in entry['contributions']] for entry in laid['entries']}
    assert shown.pop('よう（様子）') == ['edewakaru:post-24338659']   # a grammar point of ours has its page even when the corpus lacks it
    assert shown == {'に至る': ['edewakaru:post-27189434'], 'にいたる': ['edewakaru:post-27189434'], 'ない': ['ninjal_bunkei:1']}
    assert laid['entries'][0]['contributions'][0]['reading'] == 'にいたる'
    group = grouped_entries(laid)['に至る']
    page = point_page(group, {'edewakaru': '絵でわかる日本語'}, group, english=False, spanish=True)
    assert 'class="layout-sense"' in page and 'class="layout-forms"' in page and 'class="example-aside"' in page
    # Its English translation is only in the old records, so the English edition keeps them.
    assert one_card_per_lesson(corpus, english=True) == corpus


def test_the_english_edition_is_built_but_not_offered():
    from bugd import website
    assert not website.ENGLISH_LISTED
    page = lambda **k: website.shell('T', '', root='../', path=k.pop('path'), alternate='../', **k)  # noqa: E731
    spanish = page(path='es/notes/', english=False, spanish=True)
    original = page(path='notes/', english=False, spanish_page='../es/notes/')
    for html in (spanish, original, website.help_page(root='../', english=False, spanish=False, spanish_page=True),
                 website.help_page(root='../../', english=False, spanish=True, spanish_page=True)):
        assert 'en/' not in html.replace('/shiori/', '') .split('<body', 1)[1]
        assert 'noindex' not in html
    assert 'Fuentes originales' in spanish and 'Edición en español' in original
    # Installed dictionaries link to it, so it stays reachable; search engines are told to skip it.
    assert 'noindex' in page(path='en/notes/', english=True, spanish_page='../../es/notes/')


def test_standard_sections_have_one_name_and_look():
    from bugd.source_layout import blocks_html, layouts, standard_heading
    from bugd.website import FIELD_LABELS, tr
    assert standard_heading('【余裕のある人へ】') == standard_heading('［余裕がある人へ］') == 'Para quienes quieran ir más allá'
    assert standard_heading('{接続|せつぞく}') == tr(FIELD_LABELS['structure'], True) == 'Cómo se forma'
    assert standard_heading('Ejemplos') == tr('In context', True) and standard_heading('Dónde se colocan') is None
    assert 'class="layout-heading is-standard"' in blocks_html([{'h': 'Significado'}], 'es')
    assert 'class="layout-heading"' in blocks_html([{'h': 'Dónde se colocan'}], 'es')
    names = {}
    for key, layout in layouts().items():
        # 対比 there is a meaning of は, the contrast, not a section that compares patterns.
        if 'blocks' not in layout['source'] or layout.get('language') != 'ja' or key == 'nihongo_net:post-7878':
            continue
        for kind in ('h', 'sub'):
            ours, theirs = ([block[kind] for block in layout[version]['blocks'] if kind in block] for version in ('source', 'es'))
            if len(ours) == len(theirs):
                for japanese, spanish in zip(ours, theirs):
                    assert names.setdefault(japanese, spanish) == spanish


def test_every_bunpro_point_is_laid_out_in_both_editions():
    import gzip
    import re
    from bugd.source_layout import blocks_html, layouts, one_card_per_lesson, plain_text
    root = pathlib.Path(__file__).resolve().parents[1]
    points = {key: layout for key, layout in layouts().items() if key.startswith('bunpro:')}
    source = json.loads(gzip.decompress((root / 'data/layouts/bunpro_points.json.gz').read_bytes()))
    assert len(points) == 979 and list(points) == [f'bunpro:post-{number}' for number in source]
    script = lessons_script('layout_bunpro')
    pasted = lambda text: plain_text(script.furigana(text, {}, set()))  # noqa: E731
    sentences = lambda blocks: [item['ja'] for block in blocks for item in block.get('examples', [])]  # noqa: E731
    for key, layout in points.items():
        ours, theirs = layout['source']['blocks'], layout['es']['blocks']
        # Every point links to its own page of Bunpro.
        assert layout['grammar'] and layout['url'].startswith('https://bunpro.jp/grammar_points/')
        kinds = lambda blocks: [next(iter(block)) for block in blocks]  # noqa: E731
        shown = theirs[1:]   # the Spanish names the first block, and leaves out the explanation in Japanese
        assert theirs[0] == {'h': 'Significado'} and kinds(ours)[:len(shown)] == kinds(shown), key
        assert ours[len(shown):] == [] or plain_text(ours[len(shown)]['h']) == '説明', key
        original = sentences(source[key.split('-')[1]]['blocks'])
        assert [plain_text(text) for text in sentences(ours[:len(shown)])] == [pasted(text) for text in original], key
        assert len(sentences(theirs)) == len(original), key
        for mine, its in zip(ours, shown):
            for kind in ('list', 'forms'):
                assert len(mine.get(kind, [])) == len(its.get(kind, [])), key
        for version in (ours, theirs):
            text = blocks_html(version, 'es', lambda number: f'post-{number}')
            assert '{' not in text and '**' not in text and '](' not in text, key
        assert all(f'bunpro:post-{number}' in points for number in re.findall(r'\(lesson:(\d+)\)', str(ours)))
    # A page that had only a record of Bunpro shows the point that replaces it.
    record = {'source': 'bunpro', 'source_id': '778', 'row_uid': 'bunpro:5', 'explanation': 'old', 'examples': []}
    laid = one_card_per_lesson({'entries': [{'expression': 'Verb[ないで]', 'variants': [], 'contributions': [record]}]})
    entries = {entry['expression']: [point['row_uid'] for point in entry['contributions']] for entry in laid['entries']}
    assert entries['Verb[ないで]'] == ['bunpro:post-778'] and entries['って感じ'] == ['bunpro:post-1105']


def test_compared_grammar_is_a_card_each():
    from bugd.source_layout import blocks_html, is_relations
    items = ['**[だ](lesson:1)**: Ser, Es\nだ es informal.', '**[である](lesson:436)**: Cópula']
    page = blocks_html([{'h': 'Sinónimos'}, {'list': items}], 'es', lambda number: f'#{number}')
    assert page.count('class="relation-head"') == 2 and page.count('class="relation-text"') == 1
    assert '<span class="relation-meaning">Ser, Es</span>' in page and 'layout-list' not in page
    assert not is_relations(['**[だ](lesson:1)**: Ser', 'otra cosa']) and not is_relations([])


def test_every_source_with_layouts_is_numbered_from_its_first_page():
    """The numbers are places in the source's own order, not the ids of its blog."""
    from bugd.source_layout import layouts
    numbers = {}
    for key, layout in layouts().items():
        numbers.setdefault(key.split(':')[0], []).append(layout['number'])
    for source in ('nihongo_net', 'nihongo_no_sensei', 'imabi', 'aiueo'):
        assert sorted(numbers[source]) == list(range(1, len(numbers[source]) + 1)), source
    assert layouts()['nihongo_no_sensei:post-' + (pathlib.Path(__file__).resolve().parents[1] / 'data/layouts/nihongo_no_sensei_order.txt').read_text().split()[0]]['number'] == 1


def test_every_nihongo_no_sensei_page_is_laid_out_without_its_chinese():
    import re
    from bugd.source_layout import blocks_html, layouts, one_card_per_lesson, plain_text
    pages = {key: layout for key, layout in layouts().items() if key.startswith('nihongo_no_sensei:')}
    # One page is only in the package of 2023, which `make acquire` downloads and the repository does not hold.
    if not (pathlib.Path(__file__).resolve().parents[1] / 'data/sources/nihongo_no_sensei/term_bank_1.json').is_file():
        pytest.skip('source inputs not acquired')
    script = lessons_script('layout_nihongo_no_sensei')
    source, table = script.read(), script.chinese()
    assert len(pages) == 828 and list(pages) == [f'nihongo_no_sensei:post-{number}' for number in source]
    simplified = re.compile('[为这过们说还个么样总从东对时应该处虽难题办据头见认吗呢吧啊让给请谁于无动词爱很]')
    for key, layout in pages.items():
        number = key.split('-')[1]
        ours, theirs = layout['source']['blocks'], layout['es']['blocks']
        # The address of today; one page of 2023 is no longer on the site.
        assert layout['grammar'] and (layout['url'].startswith('https://mainichi-nonbiri.com/') if number != '19728' else not layout['url'])
        text = plain_text(re.sub(r'\|[^{}|]+\}', '}', str(ours) + str(theirs)))
        assert not simplified.search(text), key
        # Every sentence of the page is there, in its order, and every one has its Spanish.
        given = [item['ja'] for block in source[number]['blocks'] for item in block.get('examples', [])]
        for old, new in table:
            given = [sentence.replace(old, new) for sentence in given]
        sentences = [[plain_text(item['ja']) for block in blocks for item in block.get('examples', [])] for blocks in (ours, theirs)]
        assert sentences[0] == sentences[1] == [plain_text(sentence.strip()) for sentence in given], key
        assert all(item['tr'] for block in theirs for item in block.get('examples', []))
        # The Spanish has the same blocks, without the notes that only say 特になし.
        kinds = [next(iter(block)) for block in ours]
        nothing = [n for n, block in enumerate(ours) if plain_text(block.get('p', '')) == '特になし']
        assert [kind for n, kind in enumerate(kinds) if n not in nothing and n + 1 not in nothing] == [next(iter(block)) for block in theirs], key
        for ja, es in zip([b for b in ours if 'sense' in b], [b for b in theirs if 'sense' in b]):
            assert len(ja['sense']) == len(es['sense'])
        assert all(f'nihongo_no_sensei:post-{target}' in pages for target in re.findall(r'\(lesson:(\d+)\)', str(ours) + str(theirs)))
        for version, lang in ((ours, 'ja'), (theirs, 'es')):
            assert not re.search(r'\{|\*\*|~~|\]\(', blocks_html(version, lang, lambda target: f'post-{target}')), key
    # In a series, the page itself is in bold, without a link; each group is a list with its title.
    page = blocks_html(pages['nihongo_no_sensei:post-17745']['es']['blocks'], 'es', lambda target: f'#post-{target}')
    assert '#post-30487' in page and '#post-17745' not in page and '<strong>' in page
    # The level has a column of its own, in a table as in a list.
    assert '<td class="series-level">N1</td>' in page and '<caption class="series-title">' in page
    page = blocks_html(pages['nihongo_no_sensei:post-19969']['es']['blocks'], 'es', lambda target: f'#post-{target}')
    assert page.count('layout-series') == 1 and page.count('is-here') == 1 and '#post-19973' in page and '#post-19969' not in page
    assert all(f'<li class="series-group">{title}</li>' in page for title in ('Traslado de objetos', 'Dirección de la acción'))
    assert all(f'(lesson:{key.split("-")[1]})' not in str(layout['es']['blocks']) for key, layout in pages.items())
    # Its numbers are not the ones of 絵でわかる日本語, so a record finds only its own page.
    record = {'source': 'nihongo_no_sensei', 'source_id': '1', 'row_uid': 'nihongo_no_sensei:1', 'explanation': 'old', 'examples': [],
              'provenance': {'producerLinks': ['https://nihongonosensei.net/?p=4097']}}
    entries = {entry['expression']: [point['row_uid'] for point in entry['contributions']]
               for entry in one_card_per_lesson({'entries': [{'expression': 'があっての', 'contributions': [record]}]}, spanish=True)['entries']}
    assert entries['があっての'] == ['nihongo_no_sensei:post-4097'] and entries['お〜なさる'] == ['nihongo_no_sensei:post-20360']


def test_every_imabi_lesson_is_laid_out_in_both_editions():
    import collections
    import gzip
    import json
    import re
    from bugd.source_layout import blocks_html, layouts, one_card_per_lesson, plain_text
    pages = {key: layout for key, layout in layouts().items() if key.startswith('imabi:')}
    source = json.loads(gzip.decompress((pathlib.Path(__file__).resolve().parents[1] / 'data/layouts/imabi_pages.json.gz').read_bytes()))
    script = lessons_script('layout_imabi')
    assert len(pages) == 493 and list(pages) == [f'imabi:post-{number}' for number in source['order']]
    assert [layout['number'] for layout in pages.values()] == list(range(1, 494))
    letters = lambda text: collections.Counter(re.sub(r'[\W_0-9a-d]', '', text))   # an example is numbered once

    def texts(blocks):
        for block in blocks:
            (kind, value), = block.items()
            if kind == 'examples':
                yield from (part for item in value for part in item.values())
            elif kind == 'table':
                yield from (cell for row in [value['head'], *value['rows']] for cell in row)
            else:
                yield from value if isinstance(value, list) else [value]
    for key, layout in pages.items():
        page = source['pages'][key.split('-')[1]]
        ours, theirs = layout['source']['blocks'], layout['es']['blocks']
        assert layout['grammar'] and layout['es']['title'] and layout['url'] == page['url']
        # Every letter of the page is there, apart from its title and the two buttons at its end.
        there = letters(''.join(re.sub(r'\{([^{}|]+)\|([^{}|]+)\}', r'\1\2', text) for text in texts(ours)))
        given = letters(''.join(piece.text for pieces in script.parse(page['html'])[1] for piece in pieces))
        assert sum((given - there).values()) <= len(page['title']) + 45, key
        # The Spanish says the same in the same blocks, with every example and row.
        assert [next(iter(block)) for block in ours] == [next(iter(block)) for block in theirs], key
        for en, es in zip(ours, theirs):
            if 'examples' in en:
                assert [(item.get('n'), set(item)) for item in en['examples']] == [(item.get('n'), set(item)) for item in es['examples']], key
                assert all(item.get('ja') or item.get('tr') for item in es['examples'])
            elif 'table' in en:
                assert [len(row) for row in en['table']['rows']] == [len(row) for row in es['table']['rows']] and len(en['table']['head']) == len(es['table']['head'])
        linked = re.findall(r'\(lesson:(\d+)\)', str(ours) + str(theirs))
        assert all(f'imabi:post-{target}' in pages and f'post-{target}' != key.split(':')[1] for target in linked), key
        for version, lang in ((ours, 'en'), (theirs, 'es')):
            shown = blocks_html(version, lang, lambda target: f'post-{target}')
            assert not re.search(r'\*\*|~~|\^[\[{]|_\{|!\[|\\[*_~]|\{[^{}]*\|', re.sub('<[^>]+>', '', shown)), key
    assert plain_text(r'10^{8} \* H_{2}O^[3] ![20](https://a.b/c.png)').strip() == '108 * H2O'
    page = blocks_html([{'p': 'a^{2} b_{i} c^[3] ![20](https://a.b/c_d.png)'}, {'examples': [{'n': '8a', 'ja': '犬', 'tr': 'Perro'}]}], 'es')
    assert '<sup>2</sup>' in page and '<sub>i</sub>' in page and '<sup class="note-mark">3</sup>' in page
    assert 'src="https://a.b/c_d.png"' in page and '<span class="example-number">8a</span>' in page
    # An old copy of a lesson that the site still serves shows the lesson.
    record = {'source': 'imabi', 'source_id': '294', 'row_uid': 'imabi:7', 'explanation': 'old', 'examples': [], 'provenance': {}}
    corpus = {'entries': [{'expression': 'x', 'contributions': [record]}]}
    entries = {entry['expression']: [point['row_uid'] for point in entry['contributions']] for entry in one_card_per_lesson(corpus, spanish=True)['entries']}
    assert entries['x'] == ['imabi:post-300'] and entries['なり（断定）'] and entries['ぬ（完了）']


def test_every_aiueo_entry_is_laid_out_in_both_editions():
    import gzip
    import json
    import re
    from bugd.source_layout import blocks_html, layouts, one_card_per_lesson, plain_text
    pages = {key: layout for key, layout in layouts().items() if key.startswith('aiueo:')}
    source = json.loads(gzip.decompress((pathlib.Path(__file__).resolve().parents[1] / 'data/layouts/aiueo_pages.json.gz').read_bytes()))
    # In the order of the site's own list; the two entries that it has withdrawn come last, without a link.
    assert len(pages) == 759 and list(pages) == [f'aiueo:post-{number}' for number in [*source['order'], 212, 464]]
    assert [key for key, layout in pages.items() if not layout['url']] == ['aiueo:post-212', 'aiueo:post-464']
    slips = lessons_script('layout_aiueo').SLIPS
    examples = lambda blocks: [item for block in blocks for item in block.get('examples', [])]
    for key, layout in pages.items():
        number = key.split('-')[1]
        ours, theirs = layout['source']['blocks'], layout['es']['blocks']
        assert layout['grammar'] and len(layout['source']['tags']) == len(layout['es']['tags']) and re.fullmatch('N[1-5]', layout['level'])
        kinds = [next(iter(block)) for block in ours]
        kinds.pop(kinds.index('p'))   # the explanation is in Japanese and in English; the Spanish says it once
        assert kinds == [next(iter(block)) for block in theirs], key
        assert [item['ja'] for item in examples(ours)] == [item['ja'] for item in examples(theirs)]
        assert all(item['ja'] and item['tr'] for item in examples(ours) + examples(theirs)), key
        if number in source['pages'] and number not in slips:
            page = source['pages'][number]
            said = [block['p'] for block in ours if 'p' in block]
            assert [plain_text(text) for text in said] == [plain_text(page["ja"]), plain_text(page["en"]).replace("beacuse", "because")], key
            assert [plain_text(item['ja']) for item in examples(ours)] == [plain_text(item['ja']) for item in page['examples']], key
            assert len(next((block['forms'] for block in theirs if 'forms' in block), [])) == len(page['forms'])
        linked = re.findall(r'\(lesson:(\d+)\)', str(ours) + str(theirs))
        assert all(f'aiueo:post-{target}' in pages and target != number for target in linked), key
        for version, lang in ((ours, 'en'), (theirs, 'es')):
            shown = blocks_html(version, lang, lambda target: f'post-{target}')
            assert not re.search(r'\*\*|~~|\{[^{}]*\||\]\(', re.sub('<[^>]+>', '', shown)), key
    # The records number the rows of a deck: each finds its page, and a repeated row the page it repeats.
    records = [record for layout in pages.values() for record in layout['records']]
    assert len(records) == len(set(records)) == 761
    record = {'source': 'aiueo', 'source_id': '1700000000000', 'row_uid': pages['aiueo:post-278']['records'][1], 'explanation': 'old', 'examples': [], 'provenance': {}}
    corpus = {'entries': [{'expression': 'x', 'contributions': [record]}]}
    found = {entry['expression']: entry['contributions'] for entry in one_card_per_lesson(corpus, spanish=True)['entries']}['x']
    assert [point['row_uid'] for point in found] == ['aiueo:post-278']
    # Its themes and how often it is used are shown beside the level.
    assert found[0]['provenance']['register'].endswith(pages['aiueo:post-278']['es']['tags'][-1]) and found[0]['jlpt'] == 'N3'
