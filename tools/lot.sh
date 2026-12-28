#!/bin/bash
# lot.sh page prefixe "prep commune" "vue1" "vue2" ... : une vue par processus, deux à la fois, puis planche.
page=$1; pre=$2; prep=$3; shift 3; i=0; W=${W:-860}; H=${H:-540}; export W H
for v in "$@"; do i=$((i+1)); (timeout 100 node tools/multi.mjs "$page" "${pre}${i}_" "$prep;0" "$v" 2>&1 | grep -v "^shots\|\[log\]\|^prêt" ) & if (( i % 2 == 0 )); then wait; fi; done; wait
L=""; for ((k=1;k<=i;k++)); do L="$L shots/${pre}${k}_2.png"; done; python3 tools/sheet.py shots/_$pre.png 2 1 $L
