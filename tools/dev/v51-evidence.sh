#!/usr/bin/env bash
# Rebuilds the pages from dist and re-runs every browser audit of the V5.1 evidence (final engine).
set -euo pipefail
E=${1:-out/v51}; T=examples/handling/pak-arif/tools
npm run -s build:lib
node examples/handling/pak-arif/build.ts $E/Pak-Arif-Engine.html >/dev/null
node examples/handling/pak-arif/build.ts $E/Pak-Arif-Benchmark.html examples/handling/pak-arif-benchmark benchmark.wav >/dev/null
for c in control wardrobe short tall shortArm chibi; do node $T/audit.ts $E/Pak-Arif-Engine.html $E/matrix/$c.json examples/handling/pak-arif/variants/matrix/$c.json >/dev/null; echo "matrix $c done"; done
for v in variation unreachable unreachable-far; do node $T/audit.ts $E/Pak-Arif-Engine.html $E/audit-$v.json examples/handling/pak-arif/variants/$v.json >/dev/null; echo "$v done"; done
for f in release penetrate; do node $T/audit.ts $E/Pak-Arif-Engine.html $E/audit-fault-$f.json - $f >/dev/null || true; echo "fault $f done"; done
node $T/audit.ts $E/Pak-Arif-Benchmark.html $E/audit-benchmark.json >/dev/null; echo "benchmark done"
