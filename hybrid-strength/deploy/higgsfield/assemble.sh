#!/usr/bin/env bash
# Copies the self-hosted web build into a Higgsfield website checkout (TanStack Start
# Worker template):  bash deploy/higgsfield/assemble.sh <path-to-checkout>
# Run from hybrid-strength/ after `npm ci && npm run build:web`.
set -euo pipefail
DEST="$1/app"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
test -f "$ROOT/dist-web/index.html" || { echo "run npm run build:web first"; exit 1; }
mkdir -p "$DEST/public" "$DEST/src/hs" "$DEST/migrations"
# static app files (served by the platform before the Worker runs)
rm -rf "$DEST/public/assets" "$DEST/public/exercises"
cp -r "$ROOT/dist-web/." "$DEST/public/"
rm -f "$DEST/public/index.html" "$DEST/public/_redirects"
# app shell served by the Worker for every page route
python3 - "$ROOT/dist-web/index.html" "$DEST/src/hs/spa-index.html" <<'PY'
import sys
html = open(sys.argv[1]).read()
old = '<meta name="description" content="Hybrid Strength. Strength. Shape. Performance." />'
assert old in html
html = html.replace(old, '''<meta name="description" content="Hybrid Strength. Treino de força, evolução e acompanhamento com o seu treinador." />
    <meta property="og:title" content="Hybrid Strength" />
    <meta property="og:description" content="Treino de força, evolução e acompanhamento com o seu treinador." />
    <meta property="og:type" content="website" />''')
open(sys.argv[2], 'w').write(html)
PY
# backend
cp "$ROOT/worker/hsApi.ts" "$ROOT/worker/exerciseIds.ts" "$DEST/src/hs/"
cp "$ROOT/src/data/programTemplates.json" "$DEST/src/hs/programTemplates.json"
rm -f "$DEST/src/hs/programTemplate.json"
cp "$ROOT/worker/schema.sql" "$DEST/migrations/0002_hybrid_strength.sql"
cp "$ROOT/worker/schema_0003.sql" "$DEST/migrations/0003_coach_settings.sql"
cp "$ROOT/worker/schema_0004.sql" "$DEST/migrations/0004_exercise_videos.sql"
cp "$ROOT/worker/schema_0005.sql" "$DEST/migrations/0005_more_measurements.sql"
cp "$ROOT/worker/schema_0006.sql" "$DEST/migrations/0006_intake_forms.sql"
cp "$ROOT/worker/schema_0007.sql" "$DEST/migrations/0007_invites_freeze.sql"
cp "$ROOT/worker/schema_0008.sql" "$DEST/migrations/0008_session_intensity.sql"
cp "$ROOT/worker/schema_0009.sql" "$DEST/migrations/0009_cycle.sql"
cp "$ROOT/worker/schema_0010.sql" "$DEST/migrations/0010_custom_exercises.sql"
cp "$ROOT/worker/schema_0011.sql" "$DEST/migrations/0011_set_loads.sql"
cp "$ROOT/worker/schema_0012.sql" "$DEST/migrations/0012_marked_by.sql"
cp "$ROOT/worker/schema_0013.sql" "$DEST/migrations/0013_removed_at.sql"
cp "$HERE/server.ts" "$DEST/src/server.ts"
cp "$HERE/app.manifest.json" "$DEST/app.manifest.json"
# allow YouTube embeds (coach videos) in the site's Content-Security-Policy
SH="$DEST/src/lib/security-headers.server.ts"
if [ -f "$SH" ] && ! grep -q "frame-src" "$SH"; then
  sed -i "s#\"base-uri 'self'; form-action 'self'\"#\"frame-src https://www.youtube-nocookie.com https://www.youtube.com; base-uri 'self'; form-action 'self'\"#" "$SH"
  grep -q "frame-src" "$SH" || { echo "CSP patch failed"; exit 1; }
fi
echo "assembled into $DEST"
