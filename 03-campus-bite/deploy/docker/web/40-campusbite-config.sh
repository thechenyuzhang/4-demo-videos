#!/bin/sh
# Render /config.js from environment variables (works with readOnlyRootFilesystem:
# only /tmp needs to be writable, which nginx-unprivileged already requires).
set -eu
: "${API_URL:=}"
case "$API_URL" in
  *\"*|*\\*|*"<"*) echo "campusbite: refusing unsafe API_URL" >&2; exit 1 ;;
esac
mkdir -p /tmp/runtime
API_URL="$API_URL" envsubst '${API_URL}' < /etc/campusbite/config.js.template > /tmp/runtime/config.js
echo "campusbite: runtime config written (API_URL=${API_URL:-<same-origin/build-time>})"
