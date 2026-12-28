"""Read a trusted template snapshot, check the shared definitions and reproduce the two indexes."""
from pathlib import Path
import argparse
import hashlib
import json
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / '缇斯亚_未编译全配置提示词与路径.txt'
FORM = ROOT / 'forms/缇斯亚_全表单未编译全览.txt'
BODY = ROOT / 'prompts/缇斯亚_本体保全档_main原文与五套人格.txt'
PROMPTS = ROOT / 'prompts/缇斯亚_提示词未编译全览.txt'
CONFIG = ROOT / 'config/缇斯亚_配置未编译全览.txt'


def require(condition, cause):
    if not condition:
        raise ValueError(cause)


def part(text, key):
    start = '\n〖' + key + '起〗\n'
    end = '\n〖' + key + '止〗'
    require(text.count(start) == text.count(end) == 1, key)
    return text.split(start, 1)[1].split(end, 1)[0]


def manifest():
    files = sorted([MASTER, FORM, BODY, PROMPTS, CONFIG])
    return ''.join(hashlib.sha256(f.read_bytes()).hexdigest() + '  ' +
                   f.relative_to(ROOT).as_posix() + '\n' for f in files)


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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--refresh', action='store_true', help='regenerate derived views and checksums')
    args = parser.parse_args()
    source = MASTER.read_text(encoding='utf8')
    version = re.search(r'^〖(L\d+) 数据起〗$',source,re.M)[1]
    book = json.loads(part(source, version+' 数据'))
    extra = json.loads(part(source, version+' 备用配置'))
    for key in ('history','records','evidence','statusPlans','snapshotCast'):
        require(not book[key], 'unexpected session contents in '+key)
    require(not book['scope']['cast'] and not book['scope']['involved'], 'cast')
    require(not any(j['persons'] for j in book['jobs'].values()), 'bound participants')
    require(not any(k.startswith('状态.') for k in book['parts']), 'bound status')
    require(not re.search(r'【奇[0-9a-f]{12}】', source), 'instance code')
    require(hashlib.sha256(BODY.read_bytes()).hexdigest()==extra['本体恢复']['原件SHA256'],'body file')
    forms = FORM.read_text(encoding='utf8')
    for tag, key in [('填写模板注册','write'),('表单路由','sheetIndex'),('字段注册','fields')]:
        require(json.loads(part(forms,tag))==book[key],tag)
    aligned = re.findall(r'^键 \d{4}　.*?　([^　\n]+)\n　填写模板　([^\n]+)$',forms,re.M)
    require(len(aligned)==len(book['fields']) and dict(aligned)==book['write']['templates'],'inline fields')
    for key in book['sheetIndex']:
        require('\n写模板\n'+book['parts'][key]['text']+'\n' in forms,key)
    require(set(book['options'])=={i['id'] for g in book['matrix']['groups']for i in g['options']},'options')
    require(all(len(g['choices'])==3 and all(v['question'] and v['purpose'] for v in g['choices'])
                for g in book['guides'].values()),'directions')
    views = render(book,extra,part(source,version+' 本轮宏与选项'))
    # Run only the compiler from a trusted, reviewed master. All outputs are temporary.
    with tempfile.TemporaryDirectory() as work:
        root=Path(work)
        code=root/'compiler.py'
        code.write_text(part(source,version+' 编译器'),encoding='utf8')
        for name, cfg in [('empty',{'cast':[],'routes':{}}),
                          ('primary',{'cast':[],'routes':{},'enabled':['正文']})]:
            request=root/'request.json'
            request.write_text(show(cfg),encoding='utf8')
            subprocess.run([sys.executable,'-I',str(code),str(MASTER),str(request),str(root/name)],check=True)
            payload=json.loads((root/name/'0.json').read_text(encoding='utf8'))
            require(payload[0]['content'].startswith('</clear>\n'),'entry')
            require(not any('[PREVIOUS_REPLY_BODY]'in x['content'].splitlines() for x in payload),'history')
    for path, text in views.items():
        if args.refresh:
            path.write_bytes(text.encode('utf8'))
        require(path.read_text(encoding='utf8')==text,str(path.name))
    sums=ROOT/'SHA256SUMS'
    if args.refresh:
        sums.write_bytes(manifest().encode('utf8'))
    require(manifest()==sums.read_text(encoding='utf8'),'SHA256SUMS')
    print(version,'slots',len(book['matrix']['order']),'groups',len(book['defaults']),
          'options',len(book['options']),'guides',len(book['guides']),'fields',len(aligned),
          'sheets',len(book['sheetIndex']),'verified')


if __name__=='__main__':
    main()
