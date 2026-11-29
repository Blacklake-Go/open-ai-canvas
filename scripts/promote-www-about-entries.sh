#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

candidate=${1:?"usage: $0 CANDIDATE_ENTRY_DIR [--verify-live]"}
mode=${2:-publish}
if [[ "$mode" != publish && "$mode" != --verify-live ]]; then
    echo "usage: $0 CANDIDATE_ENTRY_DIR [--verify-live]" >&2
    exit 2
fi
root=/opt/y-supdance-canvas
live=/home/wwwroot/AI/domain/www.supdance.com/web
origin=https://www.supdance.com
verify="$(dirname "$0")/verify-about-web-entries.sh"

exec 9>"$root/web-publication.lock"
flock -n 9
exec 8>/run/lock/supdance-maintenance.lock
flock -n 8

stage=$(mktemp -d "$live/.canvas-about-entries.XXXXXXXX")
activated=0
backup=
replace_entry() {
    local source=$1 name=$2
    local target="$live/$name"
    install -m "$(stat -c %a "$target")" -o "$(stat -c %u "$target")" -g "$(stat -c %g "$target")" "$source/$name" "$stage/next-$name"
    mv -f "$stage/next-$name" "$target"
}

check_http() {
    local source=$1 route name
    for route in / /mcp /legal /about; do
        name=index.html
        if [[ "$route" == /about ]]; then name=_about-entry.html; fi
        curl -fsS --compressed --max-time 12 --retry 1 -H 'Accept: text/html' -H 'Cache-Control: no-cache' "$origin$route?about_release=$(basename "$stage")" -o "$stage/response"
        cmp -s "$source/$name" "$stage/response" || { echo "Published HTML does not match staged build for $route" >&2; return 1; }
    done
}

cleanup() {
    local status=$?
    trap - EXIT
    if (( status != 0 && activated == 1 )); then
        echo "Restoring both HTML entries from $backup" >&2
        if ! replace_entry "$backup" index.html || ! replace_entry "$backup" _about-entry.html || ! check_http "$backup"; then
            echo "Cannot confirm rollback from $backup" >&2
            status=90
        fi
    fi
    rm -f "$stage/index.html" "$stage/_about-entry.html" "$stage/response" "$stage/next-index.html" "$stage/next-_about-entry.html" "$stage/assets.sha256"
    rmdir "$stage"
    exit "$status"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

cp "$candidate/index.html" "$candidate/_about-entry.html" "$candidate/assets.sha256" "$stage/"
if ! grep -Eq '^[0-9a-f]{64}  assets/' "$stage/assets.sha256" ||
   grep -Eqv '^[0-9a-f]{64}  assets/([a-zA-Z0-9_.-]+/)*[a-zA-Z0-9_.-]+$' "$stage/assets.sha256" ||
   grep -Eq '  assets/(.*/)?\.\.?(/|$)' "$stage/assets.sha256"; then
    echo 'Invalid build asset manifest.' >&2
    exit 1
fi
sh "$verify" "$stage" "$live" "$stage/assets.sha256"
(cd "$live" && sha256sum --strict --quiet -c "$stage/assets.sha256")

if cmp -s "$stage/index.html" "$live/index.html" && cmp -s "$stage/_about-entry.html" "$live/_about-entry.html"; then
    check_http "$stage"
    echo "Verified the active About and ordinary entries; the supplied pair is already live."
    exit 0
fi
if [[ "$mode" == --verify-live ]]; then
    echo 'The supplied entry pair does not match the active release.' >&2
    exit 1
fi

backup=$(mktemp -d "$root/backups/www-about-entries.XXXXXXXX")
cp -p "$live/index.html" "$live/_about-entry.html" "$backup/"
(cd "$backup" && sha256sum index.html _about-entry.html > SHA256SUMS)
activated=1
replace_entry "$stage" index.html
replace_entry "$stage" _about-entry.html
sh "$verify" "$live"
check_http "$stage"
echo "Published both entries. Rollback: $backup"
