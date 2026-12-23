#!/usr/bin/env bash
set -eu
# 24 fps. Top row shows full shots, bottom row the actor detail.
ffmpeg -loglevel error -y -framerate 24 -i "$1/%03d.jpg" -framerate 24 -i frames/%03d.jpg -i mix.wav -filter_complex "
[0:v]split[old][o];[1:v]split[new][n];
[old]scale=960:540[a];[new]scale=960:540[b];
[o]crop=600:282:0:68,scale=960:452[c];[n]crop=600:282:0:68,scale=960:452[d];
[a][b]hstack[top];[c][d]hstack[bottom];
[top]pad=1920:628:0:80:color=0x102b24[header];
[header][bottom]vstack,drawbox=x=957:y=0:w=6:h=ih:color=0x102b24:t=fill,
drawtext=fontfile=DMSans_700Bold.ttf:text='SEBELUM':fontsize=32:fontcolor=white:x=40:y=21,
drawtext=fontfile=DMSans_700Bold.ttf:text='SESUDAH    /    RIGO P0':fontsize=32:fontcolor=0xcaff72:x=1000:y=21[v]"  -map '[v]' -map 2:a -c:v libx264 -threads 4 -preset veryfast -pix_fmt yuv420p -crf 17 -c:a aac -b:a 128k -movflags faststart "$2"
