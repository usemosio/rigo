# Summarises the V5.1 browser audits into one table (python3 -I tools/dev/v51-summary.py out/v51 > out.json).
import json, sys, os
E = sys.argv[1]
files = [('matrix/' + c, f'{E}/matrix/{c}.json') for c in ['control', 'wardrobe', 'short', 'tall', 'shortArm', 'chibi']]
files += [(v, f'{E}/audit-{v}.json') for v in ['variation', 'unreachable', 'unreachable-far', 'fault-release', 'fault-penetrate', 'benchmark']]
out = {}
for name, f in files:
    if not os.path.exists(f): continue
    d = json.load(open(f))
    g = {}
    for k, o in d['gate'].items():
        g[k] = {x: o.get(y) for x, y in [('pass', 'pass'), ('reachable', 'reachable'), ('min_mm', 'min_hand_signed_distance_mm'), ('worst', 'worst_hand_frame'), ('gap_mm', 'max_nearest_hand_point_held_mm'), ('ik_mm', 'max_grip_target_error_mm'), ('final_mm', 'final_offset_mm'), ('slide_mm', 'slide_while_held_mm'), ('held', 'heldFrames'), ('wrist', 'peak_wrist_deg'), ('contact', 'contact_fraction_while_held')]}
        if 'min_signed_distance_mm' in o: g[k]['min_mm'] = o['min_signed_distance_mm']
    out[name] = {'pass': d['pass'], 'steps': len(d.get('steps') or []), 'diag': [x['code'] + ':' + str(x.get('target')) + ':' + str(x.get('observed')) for x in d['diagnostics']], 'gate': g, 'extra': d.get('extraPenetrations'), 'motion': {k: [v['max_speed_ms'], v['at'], v['max_accel_ms2']] for k, v in d.get('motion', {}).items()}, 'pageErrors': d['pageErrors']}
print(json.dumps(out, indent=1))
