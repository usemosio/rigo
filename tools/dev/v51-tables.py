# Markdown tables for docs/v51/REPORT.md from the audits and the range sweep (python3 -I tools/dev/v51-tables.py out/v51).
import json, sys, os
E = sys.argv[1]
S = json.load(open(f'{E}/summary.json'))
def objs(v): return {k: o for k, o in v['gate'].items() if k not in ('table', 'leftHandAll', 'rightHandAll')}
print('### Matriks enam konfigurasi (audit mesh yang dirender, 384 frame)\n')
print('| Konfigurasi | Gate | Langkah korektif | Min tangan (mm) | Celah maks saat dibawa (mm) | Galat IK maks (mm) | Posisi akhir (mm) | Slide (mm) | Min ke meja (mm) | Kontak ibu jari | Puncak pergelangan (°) | Kecepatan maks pergelangan / siku (m/s) | Peringatan |')
print('|---|---|---|---|---|---|---|---|---|---|---|---|---|')
for n in ['matrix/control', 'matrix/wardrobe', 'matrix/short', 'matrix/tall', 'matrix/shortArm', 'matrix/chibi']:
    v = S[n]; o = objs(v)
    warn = [x.rsplit(':', 1)[0] + ' ' + x.rsplit(':', 1)[1] + ' mm' for x in v['diag'] if x.startswith(('APPROACH_CLEARANCE', 'UNREACHABLE', 'BLOCKED', 'SUPPORT'))]
    print(f"| {n.split('/')[1]} | {'LULUS' if v['pass'] else 'GAGAL'} | {v['steps']} | {min(x['min_mm'] for x in o.values()):.3f} | {max(x['gap_mm'] or 0 for x in o.values()):.3f} | {max(x['ik_mm'] or 0 for x in o.values()):g} | {max(x['final_mm'] or 0 for x in o.values()):g} | {max(x['slide_mm'] or 0 for x in o.values()):g} | {v['gate']['table']['min_mm']:.2f} | {' / '.join(str((x.get('contact') or {}).get('thumb')) for x in o.values())} | {max(x['wrist'] or 0 for x in o.values()):.1f} | {v['motion']['wrist.L'][0]} / {v['motion']['elbow.L'][0]} | {'; '.join(warn) or '—'} |")
print('\n### Per objek, benchmark 36 s (864 frame)\n')
v = S['benchmark']
print('| Objek | Tangan | Frame dipegang | Min tangan (mm) @frame | Celah maks (mm) | IK (mm) | Akhir (mm) | Slide (mm) | Kontak telapak / f0–f3 / ibu jari | Puncak pergelangan (°) |')
print('|---|---|---|---|---|---|---|---|---|---|')
for k, o in objs(v).items():
    c = o.get('contact') or {}
    print(f"| {k} | {'kanan' if k == 'cangkir' else 'kiri'} | {o['held']} | {o['min_mm']} @{(o.get('worst') or {}).get('frame')} | {o['gap_mm']} | {o['ik_mm']} | {o['final_mm']} | {o['slide_mm']} | {c.get('palm')} / {c.get('f0')}, {c.get('f1')}, {c.get('f2')}, {c.get('f3')} / {c.get('thumb')} | {o['wrist']} |")
print(f"\nMeja: min {v['gate']['table']['min_mm']} mm. Gerak: " + ', '.join(f"{k} maks {m[0]} m/s (frame {m[1]}), akselerasi maks {m[2]} m/s²" for k, m in v['motion'].items()) + '.\n')
print('### Varian dan uji negatif\n')
print('| Kasus | Hasil audit | Catatan |')
print('|---|---|---|')
for n in ['variation', 'unreachable', 'unreachable-far', 'fault-release', 'fault-penetrate']:
    v = S[n]; o = objs(v)
    note = '; '.join(f"{k}: min {x['min_mm']} mm, dipegang {x['held']}, slide {x['slide_mm']}" for k, x in o.items())
    print(f"| {n} | {'LULUS' if v['pass'] else 'GAGAL (seharusnya)' if n.startswith('fault') else 'GAGAL'} | {note}; {', '.join(x for x in v['diag'] if not x.startswith('APPROACH_MARGIN'))} |")
print('\n### Sweep rentang (satu parameter, dari kontrol, adegan sama)\n')
print('| Parameter | Nilai | Hasil | Min tangan (mm) | Min meja (mm) | Min lengan baju (mm) | Langkah | Diagnostik |')
print('|---|---|---|---|---|---|---|---|')
for l in open(f'{E}/ranges.log'):
    d = json.loads(l)
    lab = {'pass': 'lulus', 'partial': 'sebagian (dilaporkan)', 'fail': 'GAGAL'}[d['handGate']]
    print(f"| {d['key']} | {d['value']} | {lab} | {d['minHand_mm']} | {d['table_mm']} | {d['minSleeve_mm']} | {d['steps']} | {', '.join(d['warnings']) or '—'} |")
