#!/usr/bin/env bash
set -euo pipefail

backup=$(mktemp)
cp about.html "$backup"
marker="OAJ-CONTENT-CONTROL-SYNC-${RANDOM}-${RANDOM}"

cleanup() {
  status=$?
  trap - EXIT
  cp "$backup" about.html
  rm -f "$backup"
  if ! npm run build; then status=1; fi
  exit "$status"
}
trap cleanup EXIT

OAJ_FIXTURE_MARKER="$marker" python3 - <<'PY'
import os
from pathlib import Path
p = Path('about.html')
s = p.read_text(encoding='utf-8')
assert s.count('</main>') == 1, 'Expected one main closing tag in fixture page'
p.write_text(s.replace('</main>', f'<p id="oaj-content-control-fixture">{os.environ["OAJ_FIXTURE_MARKER"]}</p></main>', 1), encoding='utf-8')
PY

npm run build
grep -Fq "$marker" dist/about.html
echo 'PASS: a Content Control style HTML source edit is compiled into Astro output; the original source is restored and rebuilt on exit.'
