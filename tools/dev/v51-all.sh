#!/usr/bin/env bash
# Every V5.1 evidence artefact from the current source: audits, film + determinism, slow-motion clips,
# sheets, consumer run (pack → clean install → validate + render). Range sweep separately (tools/dev/ranges.ts).
set -euo pipefail
E=${1:-out/v51}; T=examples/handling/pak-arif/tools
tools/dev/v51-evidence.sh $E
node $T/export.ts $E/Pak-Arif-Benchmark.html $E/Pak-Arif-Benchmark.mp4 articulated 0 examples/handling/pak-arif-benchmark/assets/benchmark.wav > $E/export-benchmark.log
node $T/slowmo.ts $E/Pak-Arif-Benchmark.html $E/Pak-Arif-SlowMo-Hands.mp4 '15.1:16.4:4;19.6:20.9:4;24.0:25.6:4;28.7:30.9:4:0.6;12.2:14.4:4;6.3:7.6:2' > $E/slowmo-hands.log
node $T/slowmo.ts $E/Pak-Arif-Benchmark.html $E/Pak-Arif-SlowMo-Shoulder.mp4 '15.0:17.2:1:0.8:2.2;23.8:26.0:1:0.85:2.2;6.0:8.0:1:-0.7:2.0;28.6:31.6:1:-0.8:2.0' > $E/slowmo-shoulder.log
tools/dev/v51-sheets.sh $E
node tools/consumer-run.ts $E/consumer-run > $E/consumer-run.log
echo ALL-EVIDENCE-DONE
