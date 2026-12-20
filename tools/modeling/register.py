"""Validate GLBs and regenerate the local asset registry and runtime paths."""

import hashlib
import json
import re
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CAMPUSES = 'shouxi wenhuilu hehuachi yangzijin jiangyangbei jiangyangnan'.split()


def grade(b):
    name = b['名称']
    if (
        b['分类'] in ('图书馆与地标', '历史老楼')
        or b['风格'] in ('sports', 'library', 'republic', 'historic_grand', 'historic', 'crimson_historic')
        or re.search('老化学馆|虹桥专家楼|藤花馆|图书馆|大礼堂|校史馆|体育馆|文体馆', name)
    ):
        return 'S'
    if re.search('配电|门卫|仓库|泵房|车棚|垃圾|值班室|锅炉|传达室|厕所|公厕', name):
        return 'C'
    if b['分类'] == '教学办公' or re.search('食堂|学院|教学楼|实验楼|行政楼|医院', name):
        return 'A'
    return 'B'


def inspect_glb(path, row):
    data = path.read_bytes()
    magic, version, size, length, chunk = struct.unpack_from('<4sIII4s', data)
    if (magic, version, size, chunk) != (b'glTF', 2, len(data), b'JSON'):
        raise ValueError(path)
    gltf = json.loads(data[20 : 20 + length])
    count = 0
    height = 0
    for mesh in gltf['meshes']:
        for p in mesh['primitives']:
            if p.get('mode', 4) != 4:
                raise ValueError(f'{path}: expected triangles')
            position = gltf['accessors'][p['attributes']['POSITION']]
            height = max(height, position['max'][1])
            if row['id'] != 'yzu/37f700e4':
                for axis, coords in zip((0, 2), zip(*row['footprint'])):
                    if position['min'][axis] < min(coords) - 3 or position['max'][axis] > max(coords) + 3:
                        raise ValueError(f'GLB outside footprint bounds: {path}')
            count += gltf['accessors'][p.get('indices', p['attributes']['POSITION'])]['count'] // 3
    return dict(
        modelHeight=round(height, 3), bytes=size, triangles=count, sha256=hashlib.sha256(data).hexdigest()
    )


def scan(campus, b, manifest, reports):
    uid = b['OSMid']
    photo = b['实景图'].removeprefix('./')
    if photo and not (ROOT / photo).is_file():
        raise FileNotFoundError(photo)
    source = b['数据来源']
    entry = dict(
        id=uid,
        campus=campus,
        name=b['名称'],
        category=b['分类'],
        grade=grade(b),
        importance='core' if b['核心地标'] else 'standard',
        footprint=b['轮廓'],
        photo=photo,
        source=source,
        sourcePath=f'campuses/{campus}/campus.json',
        footprintEvidence='C' if '位置与层高估算' in source else 'B',
        height=b['高度米'],
        heightBasis='C 层高估算',
        floors=b['层数'],
        roofHint=b['屋顶'],
        styleHint=b['风格'],
        orientation=None,
        model=None,
        textures=[],
        triangles=None,
        bytes=None,
        lod='procedural',
        collision='legacy',
        visual='pending',
        functional='pending',
        missing=['入口方位、背立面和屋面资料', '实测高度'] + ([] if photo else ['正面照片']),
        issues=['原建筑待独立校准'],
        status='pending',
    )
    if uid in manifest:
        record = manifest[uid]
        stats = inspect_glb(ROOT / record['model'], entry)
        if record.get('sha256', stats['sha256']) != stats['sha256']:
            record.update(visual='pending')
            record.pop('functional', None)
        if campus == 'shouxi' and uid != 'yzu/37f700e4':
            render, walk = (report.get(uid, {}) for report in reports)
            required = ['pick', 'obstacle', 'fallback']
            required += ['walkNear', 'approach', 'wall', 'lighting'] if record.get('entry') else ['open']
            if uid in ('yzu/dabf85dc', 'yzu/8ced158e'):
                required.append('stairs')
            if uid in ('yzu/cd72efe9', 'yzu/a504161d', 'yzu/e8ed1f79', 'yzu/a02ffa7c'):
                required.append('columns')
            if uid == 'yzu/a02ffa7c':
                required.append('arch')
            verified = (
                all(walk.get(key) for key in required)
                and render.get('sha256') == walk.get('sha256') == stats['sha256']
                and walk.get('entry') == record.get('entry')
                and walk.get('failed') == []
                and all(render.get(key) for key in ('hidden', 'hit', 'listed', 'meshes'))
            )
            entry['functional'] = 'passed' if verified else 'pending'
            if not photo:
                record['visual'] = 'missing'
            record['collision'] = {
                'yzu/a02ffa7c': '分段拱廊与四柱',
                'yzu/0fdf3092': '门前旧阻挡仅回退时启用',
                'yzu/8ced158e': '18 级外梯、平台与侧墙',
                'yzu/dabf85dc': '20 级外梯、平台与护栏',
            }.get(uid, '开放车棚与棚柱' if not record.get('entry') else '沿用底图墙体')
            if uid in ('yzu/cd72efe9', 'yzu/a504161d', 'yzu/e8ed1f79'):
                record['collision'] = '底图墙体与门前双柱'
        record.update(stats)
        entry.update(record)
        accepted = entry['visual'] == entry['functional'] == 'passed'
        entry['status'] = 'accepted' if accepted else 'built'
    return entry


def write(name, data):
    path = HERE / name
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    tmp.replace(path)


def main():
    manifest = json.loads((HERE / 'build_manifest.json').read_text())
    reports = []
    for name in ('run', 'accept'):
        path = HERE / 'checks' / (name + '.json')
        report = json.loads(path.read_text()) if path.exists() else {}
        reports.append(report.get('results', {}) if not report.get('errors') else {})
    registry, seen = [], set()
    for campus in CAMPUSES:
        buildings = json.loads((ROOT / 'campuses' / campus / 'campus.json').read_text())['建筑']
        records = []
        for b in buildings:
            if not b['OSMid'] or b['OSMid'] in seen or len(b['轮廓']) < 3:
                raise ValueError(f'Invalid ID or footprint: {b["名称"]}')
            seen.add(b['OSMid'])
            records.append(scan(campus, b, manifest, reports))
        records.sort(key=lambda r: ('SABC'.index(r['grade']), r['importance'], r['name']))
        registry.extend(records)
        print(campus, len(records), 'with photo', sum(bool(r['photo']) for r in records))
    if set(manifest) - seen:
        raise ValueError(f'Orphan models: {set(manifest) - seen}')
    write('build_manifest.json', manifest)
    write('asset_registry.json', registry)
    models = {
        k: dict(path=v['model'], entry=v.get('entry')) for k, v in manifest.items() if k != 'yzu/37f700e4'
    }
    (ROOT / 'src/models.js').write_text(
        '// Generated by tools/modeling/register.py\nexport const models = '
        + json.dumps(models, ensure_ascii=False, indent=2)
        + ';\n'
    )


if __name__ == '__main__':
    main()
