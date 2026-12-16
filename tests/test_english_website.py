from __future__ import annotations

import copy
import json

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


def corpus():
    point = GrammarPoint(source='hjgp', source_id='1', row_uid='hjgp:1', expression='ながら',
                         meaning='二つの動作を同時に行う。', explanation='同じ人の動作に使う。',
                         examples=tuple(Example(f'例文{i}。') for i in range(9)),
                         provenance={'sourceLabel': '日本語文型辞典'})
    return {'sourceLabels': {'hjgp': '日本語文型辞典'},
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


def test_site_and_dictionary_share_stable_links_and_full_examples(tmp_path):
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
    row = build_term_entry(MergedEntry('ながら', contributions=[GrammarPoint('hjgp','1','ながら')]), 1)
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
    entry['contributions'] = [dict(entry['contributions'][0], source_id=str(i), row_uid=f'hjgp:{i+1}', notes=f'独立の用法{i}。') for i in range(7)]
    page = point_page(entry, data['sourceLabels'], entry, english=False)
    assert all(f'独立の用法{i}。' in page for i in range(7))


def test_alias_links_open_all_explanations_without_an_extra_click(tmp_path):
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


def test_library_lists_each_grammar_point_once_with_its_spellings(tmp_path):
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
    assert together("とたん", "た途端に") and together("あげく", "挙句") and together("ご", "ご～")
    for a, b in [("そんな", "そんなに"), ("ばかり", "たばかり"), ("より", "寄り"), ("いく", "行く"),
                 ("以前", "依然"), ("ことがある", "たことがある"), ("つもり", "たつもり")]:
        assert not together(a, b), (a, b)
