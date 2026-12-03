#!/bin/sh
set -eu

entries=${1:?"usage: $0 ENTRY_DIR [ASSET_ROOT]"}
asset_root=${2:-$entries}
manifest=${3:-}
index="$entries/index.html"
about="$entries/_about-entry.html"
canonical=https://www.supdance.com/about

fail() { echo "About release check: $*" >&2; exit 1; }

test -s "$index" && test -s "$about" || fail 'both index.html and _about-entry.html are required'
if grep -Eqi 'data-home-start|data-home-first-screen|talk through your ideas with supdance' "$index" "$about"; then
    fail 'the retired startup draft screen would hide the homepage'
fi
for entry in "$index" "$about"; do
    grep -Eq '<div id="root">[[:space:]]*</div>' "$entry" || fail 'expected an empty application mount in both entries'
    grep -Eq '<section id="boot-recovery"[[:space:]>]' "$entry" || fail 'missing the startup recovery notice'
done
if test -n "$manifest"; then
    test -s "$manifest" || fail 'missing build asset manifest'
    if grep -Eqv '^[0-9a-f]{64}  assets/([a-zA-Z0-9_.~-]+/)*[a-zA-Z0-9_.~-]+$' "$manifest" ||
       grep -Eq '  assets/(.*/)?\.\.?(/|$)' "$manifest"; then
        fail 'invalid build asset manifest'
    fi
fi
test "$(grep -c '<link rel="canonical" href="' "$index")" = 1 || fail 'expected one canonical tag in index.html'
test "$(grep -c '<meta property="og:url" content="' "$index")" = 1 || fail 'expected one Open Graph URL in index.html'
expected=$(mktemp)
trap 'rm -f "$expected"' EXIT
sed -e "s|<link rel=\"canonical\" href=\"[^\"]*\"|<link rel=\"canonical\" href=\"$canonical\"|" \
    -e "s|<meta property=\"og:url\" content=\"[^\"]*\"|<meta property=\"og:url\" content=\"$canonical\"|" \
    "$index" > "$expected"
cmp -s "$expected" "$about" || fail 'entries must differ only by the About canonical and Open Graph URLs'

module=$(sed -n 's|.*<script type="module" crossorigin src="\(/assets/[^"]*\)".*|\1|p' "$index")
test -n "$module" || fail 'missing the compiled JavaScript entry'
refs=$(awk '{
    line = $0
    while (match(line, /"\/?assets\/[^"]*"/)) {
        ref = substr(line, RSTART, RLENGTH)
        sub(/^"\/?/, "/", ref)
        sub(/"$/, "", ref)
        print ref
        line = substr(line, RSTART + RLENGTH)
    }
}' "$index")
printf '%s\n' "$refs" | while IFS= read -r asset; do
    case "$asset" in
        /assets/*..*|*[!a-zA-Z0-9_./~-]*) fail "invalid asset reference: $asset" ;;
        /assets/*)
            test -s "$asset_root$asset" || fail "missing asset: $asset"
            if test -n "$manifest"; then
                awk -v asset="${asset#/}" '$2 == asset { found = 1 } END { exit !found }' "$manifest" || fail "asset not in build manifest: $asset"
            fi
            ;;
        *) fail "invalid asset reference: $asset" ;;
    esac
done
printf 'About and ordinary entries share the same build: %s\n' "$module"
