"""The Spanish edition: which texts are translated, the checks, the corpus and the pages."""

from __future__ import annotations

import json

import pytest

from bugd.merge import MergedEntry
from bugd.model import Example, GrammarPoint
from bugd.pipeline import entry_to_json
from bugd.site_links import grammar_path
from bugd.spanish import (
    ALWAYS_REVIEW_CHARS, JA_DEFINITION, REVIEWER, TRANSLATOR, TRIAGE, collect_requests, english_lines, entry_problems, has_english, is_japanese_sentence,
    needs_review,
    problems,
    request_key, reviewed_by, spanish_corpus, text_hash,
)
from bugd import source_layout
from bugd.website import build_site


@pytest.fixture(autouse=True)
def no_layouts(monkeypatch):
    """The records of these tests stand for a source whose entries are not laid out."""
    source_layout._page_of_record.cache_clear()
    monkeypatch.setattr(source_layout, "_layouts", {})
    yield
    source_layout._page_of_record.cache_clear()

EXPLANATION = 'ながら attaches to the <i>ます</i> stem. 音楽を聞きながら勉強する is a typical use.'
SPANISH = {
    'while; at the same time': 'mientras; al mismo tiempo',
    '二つの動作を同時に行う。': 'Se hacen dos acciones a la vez.',
    EXPLANATION: 'ながら se une a la raíz <i>ます</i>. 音楽を聞きながら勉強する es un uso típico.',
}


def corpus():
    english = GrammarPoint(source='donna_toki', source_id='1', row_uid='donna_toki:1', expression='ながら',
                           meaning='while; at the same time', explanation=EXPLANATION,
                           examples=(Example('音楽を聞きながら勉強する。', english='I study while listening to music.'),))
    japanese = GrammarPoint(source='kurabete', source_id='2', row_uid='kurabete:2', expression='ながら',
                            meaning='二つの動作を同時に行う。')
    return {'sourceLabels': {'donna_toki': 'DOJG', 'kurabete': 'くらべてわかる'},
            'entries': [entry_to_json(MergedEntry('ながら', contributions=[english, japanese]))]}


def reviewed_cache(data, verdict='ok', japanese=False):
    points = [p for entry in data['entries'] for p in entry['contributions']]
    entries = {}
    for key, request in collect_requests(points).items():
        if request['kind'] == JA_DEFINITION and not japanese:
            continue  # Optional: the explanation stays in Japanese.
        text = SPANISH.get(request['text'], 'Estudio mientras escucho música.')
        entries[key] = {'text': text, 'translator': TRANSLATOR, 'review': {'model': REVIEWER, 'verdict': verdict}}
    return {'promptVersion': 1, 'entries': entries}


def test_english_and_japanese_texts_are_sent_as_their_own_kinds():
    assert has_english('Verb［て］+ Phrase', 'bunpro')
    assert has_english('Noun + しか\nNumber + counter + しか', 'nihongo_net')
    assert not has_english('「HelloとThank youしか知らない」ので、話せる程度はすごくない', 'edewakaru')
    assert not has_english('二つの動作を同時に行う。', 'kurabete')
    requests = collect_requests([p for e in corpus()['entries'] for p in e['contributions']])
    assert {(r['field'], r['kind']) for r in requests.values()} == {
        ('meaning', 'definition'), ('explanation', 'definition'), ('example:0', 'sentence'),
        ('meaning', 'ja-definition')}
    sentence = next(r for r in requests.values() if r['kind'] == 'sentence')
    assert sentence['context'] == '音楽を聞きながら勉強する。'


def test_checks_catch_lost_markup_changed_japanese_and_untranslated_english():
    assert problems(EXPLANATION, SPANISH[EXPLANATION]) == []
    assert 'HTML tags differ from the source' in problems(EXPLANATION, SPANISH[EXPLANATION].replace('<i>', '').replace('</i>', ''))
    assert any('Japanese' in p for p in problems(EXPLANATION, SPANISH[EXPLANATION].replace('聞きながら', '聞いて')))
    assert 'English prose left untranslated' in problems(EXPLANATION, EXPLANATION.replace('attaches', 'se une'))
    assert any(p.startswith('numbers differ from the source') for p in problems('Example (1) and (2) are the same.', 'Los ejemplos (1) y (3) son iguales.'))
    assert problems('x', '') == ['empty translation']


def test_spanish_corpus_needs_a_reviewed_translation_for_every_english_text():
    data = corpus()
    translated = spanish_corpus(data, reviewed_cache(data))
    english, japanese = translated['entries'][0]['contributions']
    assert english['meaning'] == 'mientras; al mismo tiempo'
    assert english['examples'][0]['english'] == 'Estudio mientras escucho música.'
    assert english['examples'][0]['japanese'] == '音楽を聞きながら勉強する。'
    assert english['provenance']['spanishTranslation']['original']['meaning'] == 'while; at the same time'
    assert japanese['meaning'] == '二つの動作を同時に行う。'
    assert data['entries'][0]['contributions'][0]['meaning'] == 'while; at the same time'
    with pytest.raises(ValueError, match='Missing reviewed Spanish translation'):
        spanish_corpus(data, reviewed_cache(data, verdict='rejected'))
    partial = spanish_corpus(data, {'promptVersion': 1, 'entries': {}}, partial=True)
    assert partial['spanishMissing'] == 3
    assert partial['entries'][0]['contributions'][0]['meaning'] == 'while; at the same time'


def test_a_translation_that_fails_the_checks_is_never_published():
    data = corpus()
    cache = reviewed_cache(data)
    key = request_key('definition', EXPLANATION)
    cache['entries'][key]['text'] = SPANISH[EXPLANATION].replace('<i>', '')
    translated = spanish_corpus(data, cache, partial=True)
    assert translated['entries'][0]['contributions'][0]['explanation'] == EXPLANATION
    assert translated['spanishMissing'] == 1


def test_spanish_edition_pages_search_and_links(tmp_path):
    data = corpus()
    result = build_site(data, tmp_path, spanish=reviewed_cache(data))
    assert result['editions'] == 2 and result['spanishUntranslated'] == 0
    page = (tmp_path / grammar_path('ながら', spanish=True) / 'index.html').read_text(encoding='utf-8')
    assert '<html lang="es">' in page and 'data-edition="es"' in page
    assert 'mientras; al mismo tiempo' in page and 'Estudio mientras escucho música.' in page
    assert '二つの動作を同時に行う。' in page  # Japanese explanations stay Japanese.
    assert 'Traducción al español ·' not in page  # no per-section model credit
    assert 'revisada por' not in page  # pages do not say which model checked each text
    assert 'Leer el texto original de la fuente' not in page and 'I study while listening to music.' not in page
    assert '← Volver a la biblioteca' in page and 'Significado' in page
    assert f'href="../../../{grammar_path("ながら")}"' in page  # back to the original edition
    original = (tmp_path / grammar_path('ながら') / 'index.html').read_text(encoding='utf-8')
    assert f'href="../../{grammar_path("ながら", spanish=True)}" hreflang="es"' in original
    assert 'Traducción' not in original and 'while; at the same time' in original
    search = json.loads((tmp_path / 'es' / 'search.json').read_text(encoding='utf-8'))
    assert search[0]['path'] == grammar_path('ながら', spanish=True)
    home = (tmp_path / 'es' / 'index.html').read_text(encoding='utf-8')
    assert '1 entradas gramaticales' in home and 'Leer explicaciones' in home
    assert (tmp_path / 'es' / 'sources' / 'index.html').is_file()
    assert 'es/sources/' in (tmp_path / 'sitemap.xml').read_text()


def screened_cache(data, verdict='ok'):
    """Every text passed (or flagged) by the screen only, with no reviewer verdict."""
    cache = reviewed_cache(data)
    for entry in cache['entries'].values():
        del entry['review']
        entry['triage'] = {'model': TRIAGE, 'verdict': verdict, 'issues': '', 'textHash': text_hash(entry['text'])}
    return cache


def test_screen_decides_what_the_reviewer_checks():
    short = {'id': '0' * 64, 'text': 'x' * 50}  # id in the audit sample
    other = {'id': 'f' * 64, 'text': 'x' * 50}
    long = {'id': 'f' * 64, 'text': 'x' * (ALWAYS_REVIEW_CHARS + 1)}
    ok = {'text': 'y', 'triage': {'verdict': 'ok', 'textHash': text_hash('y')}}
    flag = {'text': 'y', 'triage': {'verdict': 'flag', 'textHash': text_hash('y')}}
    assert not needs_review(other, ok) and needs_review(other, flag)
    assert needs_review(short, ok) and needs_review(long, ok)
    assert not needs_review(other, dict(flag, review={'verdict': 'ok'}))
    assert reviewed_by(ok) == TRIAGE and reviewed_by(flag) is None
    assert reviewed_by(dict(ok, text='changed')) is None  # the verdict was for other wording
    assert reviewed_by(dict(ok, review={'model': REVIEWER, 'verdict': 'fixed'})) == REVIEWER
    assert reviewed_by(dict(ok, review={'model': REVIEWER, 'verdict': 'rejected'})) is None


def test_screened_translations_are_published(tmp_path):
    data = corpus()
    with pytest.raises(ValueError, match='Missing reviewed Spanish translation'):
        spanish_corpus(data, screened_cache(data, verdict='flag'))
    translated = spanish_corpus(data, screened_cache(data))
    assert translated['entries'][0]['contributions'][0]['provenance']['spanishTranslation']['reviewers'] == [TRIAGE]
    build_site(data, tmp_path, spanish=screened_cache(data))
    page = (tmp_path / grammar_path('ながら', spanish=True) / 'index.html').read_text(encoding='utf-8')
    assert 'Traducción al español ·' not in page


def test_without_a_spanish_cache_the_other_editions_do_not_link_to_one(tmp_path):
    build_site(corpus(), tmp_path)
    original = (tmp_path / grammar_path('ながら') / 'index.html').read_text(encoding='utf-8')
    assert 'hreflang="es"' not in original and not (tmp_path / 'es').exists()


def test_glossary_kana_and_accepted_false_positives():
    assert not problems('Use the te-form here.', 'Usa la forma て aquí.')
    assert not problems('<i>Na</i>-adjectives cannot precede it.', 'Los adjetivos-<i>な</i> no pueden precederlo.')
    assert problems('Use the form here.', 'Usa la forma て aquí.')  # no romanized term: the kana is an addition
    source = 'Everyone wants The Legend of Zelda: Breath of the Wild, right?'
    entry = {'text': 'Todos quieren The Legend of Zelda: Breath of the Wild, ¿verdad?',
             'review': {'verdict': 'ok', 'allowedChecks': ['English prose left untranslated']}}
    assert problems(source, entry['text']) and not entry_problems(source, entry)
    assert entry_problems(source, dict(entry, review={'verdict': 'ok'}))


def test_english_lines_inside_japanese_are_found_but_romaji_is_not():
    text = ('<p>掃除をすればするほど、部屋が綺麗になっていく。<br>The more you clean, the cleaner your room will get.</p>'
            '<p>Kitaku ga osoku nattari shimasu ga, zangyō ka to omoimasu.</p><p>注意点</p>')
    assert english_lines(text) == [('The more you clean, the cleaner your room will get.',
                                    '掃除をすればするほど、部屋が綺麗になっていく。')]
    assert english_lines('音楽を聞きながら勉強する。') == []


def test_japanese_explanations_show_the_spanish_and_the_original_edition_keeps_the_japanese(tmp_path):
    data = corpus()
    build_site(data, tmp_path, spanish=reviewed_cache(data, japanese=True))
    page = (tmp_path / grammar_path('ながら', spanish=True) / 'index.html').read_text(encoding='utf-8')
    assert 'Se hacen dos acciones a la vez.' in page and '二つの動作を同時に行う。' not in page.split('<article')[1]
    assert 'Leer el original' not in page
    other = (tmp_path / grammar_path('ながら') / 'index.html').read_text(encoding='utf-8')
    assert 'Se hacen dos acciones' not in other and '二つの動作を同時に行う。' in other  # the original edition is unchanged


def test_checks_of_japanese_explanations():
    check = lambda source, spanish: problems(source, spanish, JA_DEFINITION)  # noqa: E731
    assert check('V（ます形）＋ながら', 'V（forma ます）＋ながら') == []
    assert check('か + い', 'か + い') == []  # a bare formula has nothing to translate
    assert any('untranslated' in p for p in check('同時に行う。', '同時に行う。'))
    judged = '違いがある。\n○京都へ行った。\n×壁へもたれた。'
    assert check(judged, 'Hay una diferencia.\n○京都へ行った。 — Fui a Kioto.\n×壁へもたれた。 — Me apoyé en la pared.') == []
    assert any('judged' in p for p in check(judged, 'Hay una diferencia.\n○ Fui a Kioto.\n× Me apoyé en la pared.'))
    assert any('line count' in p for p in check(judged, 'Hay una diferencia.'))
    assert any('numbers' in p for p in check('意味４（P.27）を見る。', 'Véase el significado 4.'))


def test_japanese_a_spanish_reader_is_left_with_goes_back_to_the_translator():
    import pathlib
    import sys
    sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'scripts'))
    from translate_spanish import unexplained
    check = lambda field, text, source='意味': unexplained(  # noqa: E731
        {'kind': JA_DEFINITION, 'field': field, 'text': source}, text)
    assert check('meaning', '～を手段として') and not check('meaning', 'por medio de 〜')
    assert check('meaning', '"〜について"\nExpresión para explicar algo.')
    assert not check('meaning', '→【ものの】2', '→【ものの】2')
    assert not check('structure', 'Nの折')
    assert check('explanation', '公式1: Según el caso') and not check('explanation', 'Regla 1: Según el caso')
    assert check('notes', '「Ａの限り」の形でよく使われる。 — Se usa en la forma 「Ａの限り」.')
    assert not check('notes', '○この言葉はよく使われる。 — Esta palabra se usa mucho.')


def test_japanese_sentences_may_keep_only_the_words_they_quote():
    source = 'ご飯を食べるとき、「いただきます」といいます。'
    assert problems(source, 'Antes de comer se dice 「いただきます」.') == []
    assert problems(source, source) and problems(source, 'ご飯を食べるとき, se dice «itadakimasu».')


def test_dialogues_and_paraphrases_are_sentences_but_tables_of_forms_are_not():
    assert is_japanese_sentence('A：もう映画始まった？\nB：ううん、今から始まるところだよ。')
    assert is_japanese_sentence('スマホが壊れている\n→スマホが壊れて、今もその状態のままだ')
    assert is_japanese_sentence('読んでいる → 読んでる')
    assert is_japanese_sentence('以下同文。')
    assert not is_japanese_sentence('人部')
    assert not is_japanese_sentence('久方之 天芳山 此夕 霞霏微 春立下')
    assert not is_japanese_sentence('What is the meaning of this form and how is it used?')
