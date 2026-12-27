#!/bin/sh
set -eu

DATA_DIR="${DATA_DIR:-/app/data}"
TARGET_UID="${PUID:-1000}"
TARGET_GID="${PGID:-1000}"

mkdir -p "$DATA_DIR" 2>/dev/null || true

if [ "$(id -u)" = "0" ] && command -v setpriv >/dev/null 2>&1; then
  chown -R "${TARGET_UID}:${TARGET_GID}" "$DATA_DIR" 2>/dev/null || true
  chmod u+rwx "$DATA_DIR" 2>/dev/null || true

  PROBE_FILE="${DATA_DIR}/.perm-check-$$"
  if setpriv --reuid="$TARGET_UID" --regid="$TARGET_GID" --clear-groups \
    sh -c 'touch "$1" && rm -f "$1"' _ "$PROBE_FILE" 2>/dev/null; then
    exec setpriv --reuid="$TARGET_UID" --regid="$TARGET_GID" --clear-groups "$@"
  fi

  echo "Aviso: $DATA_DIR no es escribible con UID:GID ${TARGET_UID}:${TARGET_GID}; ejecutando con permisos del contenedor para evitar EACCES." >&2
fi

exec "$@"
