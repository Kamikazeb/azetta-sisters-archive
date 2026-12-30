#!/usr/bin/env bash
# Deploy to the two Hostinger Node.js sites through the Hostinger API: upload a zip of the
# current commit to each site, then start its build.
#   website  taraknasisters.org, the introduction page (the intro/ folder)
#   backend  api.taraknasisters.org, the shop backend and admin (the whole repository)
#
#   HOSTINGER_API_TOKEN=... deploy/hostinger-deploy.sh            # both sites
#   HOSTINGER_API_TOKEN=... deploy/hostinger-deploy.sh website    # one of: website, backend
#
# The sites' environment variables are kept on Hostinger (hPanel or the API) and are not touched here.
set -euo pipefail

API="https://developers.hostinger.com/api/hosting/v1"
ACCOUNT="${HOSTINGER_ACCOUNT:-u338322246}"
WEBSITE_DOMAIN="${WEBSITE_DOMAIN:-taraknasisters.org}"
BACKEND_DOMAIN="${BACKEND_DOMAIN:-api.taraknasisters.org}"
AUTH=()
# In Claude Code cloud sessions the proxy adds the token; elsewhere it must be set.
[ -n "${HOSTINGER_API_TOKEN:-}" ] && AUTH=(-H "Authorization: Bearer ${HOSTINGER_API_TOKEN}")

COMMIT="$(git rev-parse --short HEAD)"
MESSAGE="$(git log -1 --pretty=%s | tr -d '"\\' | cut -c1-72)"
TMP="$(mktemp -d)"
git archive --format=zip -o "$TMP/backend.zip" HEAD
git archive --format=zip -o "$TMP/intro.zip" HEAD:intro

json() { python3 -c "import json,sys; print(json.load(sys.stdin)$1)"; }

upload() { # domain zip
  local creds url key rest off next chunk ZIP="$2" SIZE
  SIZE=$(stat -c%s "$ZIP")
  creds=$(curl -fsS "${AUTH[@]}" -H "Content-Type: application/json" -X POST \
    -d "{\"username\":\"$ACCOUNT\",\"domain\":\"$1\"}" "$API/files/upload-urls")
  url=$(echo "$creds" | json "['url'].rstrip('/')")
  key=$(echo "$creds" | json "['auth_key']")
  rest=$(echo "$creds" | json "['rest_auth_key']")
  curl -fsS -o /dev/null -X POST "$url/site.zip?override=true" -H "X-Auth: $key" -H "X-Auth-Rest: $rest" \
    -H "Tus-Resumable: 1.0.0" -H "Upload-Length: $SIZE" -H "Upload-Offset: 0"
  chunk="$(mktemp)"
  off=0
  while [ "$off" -lt "$SIZE" ]; do
    dd if="$ZIP" of="$chunk" bs=1M skip=$((off / 1048576)) count=20 status=none
    next=""
    for _ in 1 2 3 4; do
      next=$(curl -sS -D - -o /dev/null -X PATCH "$url/site.zip?override=true" -H "X-Auth: $key" -H "X-Auth-Rest: $rest" \
        -H "Tus-Resumable: 1.0.0" -H "Content-Type: application/offset+octet-stream" -H "Upload-Offset: $off" \
        --data-binary "@$chunk" | tr -d '\r' | awk -F': ' 'tolower($1)=="upload-offset"{print $2}') || true
      [ -n "$next" ] && break
      sleep 5
    done
    [ -n "$next" ] || { echo "Upload to $1 failed at byte $off" >&2; exit 1; }
    off=$next
  done
  echo "Uploaded to $1"
}

build() { # domain, settings json
  local res uuid state
  res=$(curl -fsS "${AUTH[@]}" -H "Content-Type: application/json" -X POST -d "$2" \
    "$API/accounts/$ACCOUNT/websites/$1/nodejs/builds")
  uuid=$(echo "$res" | json "['uuid']")
  echo "Build $uuid started on $1"
  for _ in $(seq 1 80); do
    sleep 30
    state=$(curl -fsS "${AUTH[@]}" "$API/accounts/$ACCOUNT/websites/$1/nodejs/builds" \
      | python3 -c "import json,sys; print(next((b['state'] for b in json.load(sys.stdin)['data'] if b['uuid']=='$uuid'),'unknown'))")
    case "$state" in
      completed) echo "$1: build completed"; return 0 ;;
      failed|error|canceled|cancelled) echo "$1: build $state" >&2; return 1 ;;
    esac
  done
  echo "$1: build still running after 40 minutes" >&2
  return 1
}

source_options="\"source_type\":\"archive\",\"source_options\":{\"archive_path\":\"site.zip\",\"message\":\"$COMMIT $MESSAGE\"}"
WEBSITE="{\"node_version\":20,\"app_type\":\"express\",\"root_directory\":\".\",\"output_directory\":\"\",\"build_script\":\"build\",\"entry_file\":\"server.js\",\"package_manager\":\"npm\",$source_options}"
BACKEND="{\"node_version\":22,\"app_type\":\"express\",\"root_directory\":\".\",\"output_directory\":\"\",\"build_script\":\"build\",\"entry_file\":\"hosting.cjs\",\"package_manager\":\"npm\",$source_options}"

TARGET="${1:-all}"
pids=()
if [ "$TARGET" = all ] || [ "$TARGET" = website ]; then
  (upload "$WEBSITE_DOMAIN" "$TMP/intro.zip" && build "$WEBSITE_DOMAIN" "$WEBSITE") & pids+=($!)
fi
if [ "$TARGET" = all ] || [ "$TARGET" = backend ]; then
  (upload "$BACKEND_DOMAIN" "$TMP/backend.zip" && build "$BACKEND_DOMAIN" "$BACKEND") & pids+=($!)
fi
status=0
for p in "${pids[@]}"; do wait "$p" || status=1; done
exit $status
