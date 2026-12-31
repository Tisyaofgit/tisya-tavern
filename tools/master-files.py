"""Offline, reversible L14 source layout. Treat the archived compiler as plain text."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1] / 'masters'
MANIFEST_SHA = '470bd9764e4b1c6f5151841e14931d775a2afc1149c2ce5138dc574218133561'
REVISION = '586b1fcedc0a0d0b991403ef52528b8d67ffa156'
MASTER = '缇斯亚_未编译全配置提示词与路径.txt'
FORM = 'forms/缇斯亚_全表单未编译全览.txt'
BODY = 'prompts/缇斯亚_本体保全档_main原文与五套人格.txt'
PROMPTS = 'prompts/缇斯亚_提示词未编译全览.txt'
CONFIG = 'config/缇斯亚_配置未编译全览.txt'
LINES = {'字段注册', '公共字段', '原始运行表', '参数绑定'}
COMPILER = 'reference/compiler.txt'
MACROS = 'reference/macro-index.txt'
COVER = 'reference/cover.txt'
BASELINE = 'reference/product-baseline.txt'
VIEW = 'reference/forms-view.txt'
ORIGINAL = 'original.txt'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def unique(items):
    result = dict(items)
    require(len(items) == len(result), 'duplicate JSON key')
    return result


def parse(text):
    return json.loads(text, object_pairs_hook=unique)


def read(path):
    return path.read_bytes().decode('utf-8')


def validate(files):
    sums = files['SHA256SUMS']
    digest = lambda text: hashlib.sha256(text.encode('utf-8')).hexdigest()
    require(digest(sums) == MANIFEST_SHA, 'L14 manifest changed')
    for line in sums.splitlines():
        sha, path = line.split('  ')
        require(digest(files[path]) == sha, 'L14 mismatch ' + path)


# The two derived reading editions use the original renderer from
# templates/tisya-uncompiled at 586b1fce. Never execute the bundled compiler.
def show(obj):
    return json.dumps(obj, ensure_ascii=False, indent=1)


def render(book, extra, index):
    m = book['matrix']
    prompts = ['缇斯亚　未编译提示词全览', '编辑根母版中的对应路径，以本分册核对。所有位置保留模板与原标记。']
    def section(key, value):
        prompts.extend(['', '━━ '+key+' ━━', value if isinstance(value, str) else show(value)])
    for key, text in book['entry']['system'].items():
        section('/entry/system/'+key, text)
    for key in ('pact', 'scene'):
        section('/entry/'+key, book['entry'][key])
    for key, text in m['persona'].items():
        section('/matrix/persona/'+key, text)
    for n, key in enumerate(m['order'], 1):
        row = m['raw'][key]
        section('%03d　%s　/matrix/raw/%s' % (n, row['role'], key), row['content'])
    for key in ('sequence','cast','signature','contract','actions','registry','phoneRules','jobs','guides'):
        section('/'+key, book[key])
    for key, row in book['parts'].items():
        section('/parts/'+key+'　'+' '.join(row.get('macros',[])),row['text'])
    for key in ('status','extra'):
        section('/write/'+key, book['write'][key])
    config = ['缇斯亚　未编译配置全览',
              '原始默认 /defaults。参考组合 /chosen。联动、未启用项与各取向完整保留。',
              index.split('二　全部选择',1)[1].split('四　按表查字段。',1)[0].strip()]
    for key in ('defaults','chosen','multi','policy','options','guides','entry','format','reading',
                'roles','zones','history_mode','history_messages','daily','sheetIndex','jobs'):
        config.extend(['','━━ /'+key+' ━━',show(book[key])])
    for key in ('groups','chosen','affected','variants','merge_slots','preset'):
        config.extend(['','━━ /matrix/'+key+' ━━',show(m[key])])
    for key, value in extra.items():
        config.extend(['','━━ /备用配置/'+key+' ━━',value if isinstance(value,str) else show(value)])
    return {PROMPTS:'\n'.join(prompts)+'\n', CONFIG:'\n'.join(config)+'\n'}


def compact_rows(rows, *, sort=False):
    return '[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, sort_keys=sort,
                                       separators=(',', ':')) for row in rows) + '\n]'


def location(ref):
    name, _, key = ref.partition('#')
    require(re.fullmatch(r'[a-z][a-z0-9-]*\.(?:json|yaml)', name) and name != 'index.json',
            'invalid master file')
    return name, key


def walk(spec, leaf):
    if isinstance(spec, dict):
        return {key: walk(value, leaf) for key, value in spec.items()}
    return leaf(spec)


def collect(source, spec, files):
    """Project an authenticated historical edition into the declared layout."""
    if isinstance(spec, dict):
        require(list(source) == list(spec), 'unmapped or reordered section')
        for key, value in spec.items():
            collect(source[key], value, files)
    elif not spec.startswith('@'):
        name, key = location(spec)
        if key:
            dest = files.setdefault(name, {})
            require(key not in dest or dest[key] == source, 'inconsistent shared source')
            dest[key] = source
        else:
            require(name not in files, 'duplicate file binding')
            files[name] = source


def slot(tag):
    return '{{L14:' + tag + '}}'


def extract(text, tags):
    sections = {}
    for tag in tags:
        start, end = '\n〖' + tag + '起〗\n', '\n〖' + tag + '止〗'
        require(text.count(start) == text.count(end) == 1, 'section ' + tag)
        head, rest = text.split(start)
        sections[tag], tail = rest.split(end)
        text = head + start + slot(tag) + end + tail
    return text, sections


def fill(text, sections):
    pattern = r'\{\{L14:([^}\n]+)\}\}'
    require(sorted(re.findall(pattern, text)) == sorted(sections), 'invalid layout slots')
    return re.sub(pattern, lambda m: sections[m[1]], text)


def split(source, layout):
    edition = {p: read(source / p) for p in (MASTER, FORM, BODY, PROMPTS, CONFIG, 'SHA256SUMS')}
    validate(edition)
    cover, root = extract(edition[MASTER], ['L14 数据', 'L14 编译器', 'L14 本轮宏与选项', 'L14 备用配置'])
    view, sections = extract(edition[FORM], layout['forms'])
    files = {}
    collect(parse(root['L14 数据']), layout['data'], files)
    collect(parse(root['L14 备用配置']), layout['extra'], files)
    for tag, spec in layout['forms'].items():
        if isinstance(spec, dict) or not spec.startswith('@'):
            collect(parse(sections[tag]), spec, files)
    for name, obj in files.items():
        if name.endswith('.json'):
            # Keep one complete record per line for the largest registries.
            lines = name in ('forms.json', 'runtime-tables.json', 'bindings.json')
            files[name] = (compact_rows(obj) if lines else show(obj)) + '\n'
    header, end, baseline = cover.partition('〖L14 备用配置止〗\n')
    require(end, 'missing product baseline')
    files.update({COVER: header + end, BASELINE: baseline, VIEW: view, ORIGINAL: edition[BODY],
                  COMPILER: root['L14 编译器'] + '\n', MACROS: root['L14 本轮宏与选项'] + '\n',
                  'index.json': show(layout) + '\n', 'SHA256SUMS': edition['SHA256SUMS']})
    return files


def assemble(directory):
    layout = parse(read(directory / 'index.json'))
    require(layout['revision'] == REVISION, 'L14 revision')
    cache, used, resolved = {}, {}, {}

    def load(ref):
        if ref.startswith('@'):
            value = resolved
            for key in ref[1:].split('/'):
                value = value[key]
            return value
        name, key = location(ref)
        if name not in cache:
            path = directory / name
            require(not path.is_symlink(), 'linked master')
            cache[name] = parse(read(path)) if name.endswith('.json') else read(path)
        if key:
            used.setdefault(name, set()).add(key)
            return cache[name][key]
        return cache[name]

    prompts = load(layout['data']['matrix']['preset'])['prompts']
    by_id = {p['identifier']: p for p in prompts}
    require(len(by_id) == len(prompts), 'duplicate prompt identifier')
    resolved.update({'by-identifier': by_id, 'identifiers': list(by_id)})
    for key in ('data', 'extra', 'forms'):
        resolved[key] = walk(layout[key], load)
    for name, keys in used.items():
        require(keys == set(cache[name]), 'unmapped keys in ' + name)
    book, extra = resolved['data'], resolved['extra']
    require(not any(book[k] for k in ('history', 'records', 'evidence', 'statusPlans', 'snapshotCast'))
            and not book['scope']['cast'] and not book['scope']['involved']
            and not any(j['persons'] for j in book['jobs'].values()), 'bound session data')
    forms = {}
    for tag, value in resolved['forms'].items():
        if tag in LINES:
            forms[tag] = compact_rows(value, sort=True)
        else:
            forms[tag] = value if isinstance(value, str) else show(value)

    def raw(name):
        path = directory / name
        require(not path.is_symlink() and path.resolve().is_relative_to(directory.resolve()),
                'invalid reference path')
        return read(path)

    macros = raw(MACROS).removesuffix('\n')
    sections = {'L14 数据': show(book), 'L14 编译器': raw(COMPILER).removesuffix('\n'),
                'L14 本轮宏与选项': macros, 'L14 备用配置': show(extra)}
    files = {MASTER: fill(raw(COVER), sections) + raw(BASELINE), FORM: fill(raw(VIEW), forms),
             BODY: raw(ORIGINAL), 'SHA256SUMS': raw('SHA256SUMS'), **render(book, extra, macros)}
    validate(files)
    return files


def save_new(dest, files):
    dest.mkdir()
    for name, text in files.items():
        path = dest / name
        path.parent.mkdir(exist_ok=True)
        with path.open('xb') as stream:
            stream.write(text.encode('utf-8'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument('--check', action='store_true', help='verify all five original files (default)')
    action.add_argument('--export', type=Path, metavar='NEW_DIR')
    action.add_argument('--split', type=Path, nargs=2, metavar=('ORIGINAL_DIR', 'NEW_DIR'))
    action.add_argument('--audit', action='store_true', help='emit only the two verified inputs for master-forms')
    args = parser.parse_args()
    if args.split:
        source, dest = args.split
        save_new(dest, split(source, parse(read(ROOT / 'index.json'))))
        assemble(dest)
    else:
        files = assemble(ROOT)
        if args.audit:
            payload = [REVISION, files[MASTER], files[FORM]]
            sys.stdout.buffer.write(json.dumps(payload, ensure_ascii=False).encode('utf-8'))
            return
        if args.export:
            save_new(args.export, files)
    print('L14 verified 5/5', REVISION)


if __name__ == '__main__':
    try:
        main()
    except (KeyError, OSError, TypeError, ValueError, IndexError) as error:
        sys.exit('MASTER_FILES ' + str(error))
