#!/bin/bash
# Writes the visual-regression scene files into <tree>/out/vq/s (motion, turnaround, lineups, views, fps).
# usage: tools/vq/make-scenes.sh <tree>
T=${1:-.}; mkdir -p $T/out/vq/s
for f in stylized cartoon stickman blocky; do
  for fps in 24 30 60; do printf "import { motion } from '../../../tools/vq/scenes.ts'\nexport default motion('$f', $fps, 'regular', [540, 540])\n" > $T/out/vq/s/motion-$f-$fps.scene.ts; done
  printf "import { turnaround } from '../../../tools/vq/scenes.ts'\nexport default turnaround('$f', 'regular', 30, [420, 540])\n" > $T/out/vq/s/turn-$f.scene.ts
  printf "import { lineup } from '../../../tools/vq/scenes.ts'\nexport default lineup('$f', -0.5)\n" > $T/out/vq/s/lineup-$f.scene.ts
done
