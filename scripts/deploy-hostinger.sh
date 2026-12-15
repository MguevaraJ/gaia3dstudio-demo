#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

ENV_FILE="$ROOT_DIR/.env.deploy"
DIST_DIR="$ROOT_DIR/dist"

CODE_ONLY=false
SKIP_BUILD=false
DRY_RUN=false
CHECK_ONLY=false
PRUNE_MEDIA=false

for arg in "$@"; do
  case "$arg" in
    --code-only) CODE_ONLY=true ;;
    --skip-build) SKIP_BUILD=true ;;
    --dry-run) DRY_RUN=true ;;
    --check) CHECK_ONLY=true ;;
    --prune-media) PRUNE_MEDIA=true ;;
    *)
      echo "Opción no reconocida: $arg" >&2
      echo "Uso: bash scripts/deploy-hostinger.sh [--code-only] [--skip-build] [--dry-run] [--check] [--prune-media]" >&2
      exit 1
      ;;
  esac
done

if ! command -v lftp >/dev/null 2>&1; then
  echo "Error: 'lftp' no está instalado. Instálalo con: sudo apt install lftp" >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Error: No existe .env.deploy. Créalo desde la plantilla:" >&2
  echo "  cp .env.deploy.example .env.deploy" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

: "${FTP_HOST:?Falta FTP_HOST en .env.deploy}"
: "${FTP_USER:?Falta FTP_USER en .env.deploy}"
: "${FTP_PASS:?Falta FTP_PASS en .env.deploy}"

FTP_PORT="${FTP_PORT:-21}"
FTP_REMOTE_DIR="${FTP_REMOTE_DIR:-/public_html}"
FTP_PARALLEL="${FTP_PARALLEL:-6}"
FTP_SSL_ALLOW="${FTP_SSL_ALLOW:-yes}"
FTP_SSL_VERIFY="${FTP_SSL_VERIFY:-no}"

if [[ "$FTP_REMOTE_DIR" != "/" ]]; then
  FTP_REMOTE_DIR="${FTP_REMOTE_DIR%/}"
fi

escape_lftp_dq() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  printf '%s' "$s"
}

FTP_USER_ESC="$(escape_lftp_dq "$FTP_USER")"
FTP_PASS_ESC="$(escape_lftp_dq "$FTP_PASS")"

if [[ "$FTP_REMOTE_DIR" == "/" ]]; then
  REMOTE_ASSETS="/assets"
else
  REMOTE_ASSETS="$FTP_REMOTE_DIR/assets"
fi

if [[ "$CHECK_ONLY" == true ]]; then
  lftp -c "
    set cmd:fail-exit yes;
    set dns:order \"inet\";
    set dns:fatal-timeout 3;
    set net:timeout 8;
    set net:max-retries 1;
    set ftp:passive-mode yes;
    set ftp:list-options -a;
    set ftp:ssl-allow $FTP_SSL_ALLOW;
    set ftp:ssl-protect-data $FTP_SSL_ALLOW;
    set ssl:verify-certificate $FTP_SSL_VERIFY;
    open -u \"$FTP_USER_ESC\",\"$FTP_PASS_ESC\" -p $FTP_PORT $FTP_HOST;
    cls -la \"$FTP_REMOTE_DIR\";
    bye;
  "
  exit 0
fi

if [[ "$SKIP_BUILD" == false ]]; then
  echo "▶ Compilando proyecto (npm run build)..."
  npm run build
fi

if [[ ! -f "$DIST_DIR/index.html" || ! -f "$DIST_DIR/.htaccess" ]]; then
  echo "Error: dist/index.html o dist/.htaccess no existen. Ejecuta npm run build primero." >&2
  exit 1
fi

DRY_FLAG=""
if [[ "$DRY_RUN" == true ]]; then
  DRY_FLAG="--dry-run"
  echo "▶ Modo simulación (--dry-run): no se modificarán archivos en Hostinger."
fi

EXCLUDE_FLAGS="-x '\.source-meta\.json$' -x '(^|/)\.DS_Store$' -x '^assets/'"
if [[ "$CODE_ONLY" == true ]]; then
  EXCLUDE_FLAGS+=" -x '^panoramas/' -x '^audios/'"
fi

LFTP_CMDS="
set cmd:fail-exit yes;
set dns:order \"inet\";
set dns:fatal-timeout 5;
set net:timeout 20;
set net:max-retries 3;
set net:reconnect-interval-base 5;
set ftp:passive-mode yes;
set ftp:list-options -a;
set ftp:ssl-allow $FTP_SSL_ALLOW;
set ftp:ssl-protect-data $FTP_SSL_ALLOW;
set ssl:verify-certificate $FTP_SSL_VERIFY;
open -u \"$FTP_USER_ESC\",\"$FTP_PASS_ESC\" -p $FTP_PORT $FTP_HOST;
"

if [[ "$FTP_REMOTE_DIR" != "/" && "$DRY_RUN" == false ]]; then
  LFTP_CMDS+="mkdir -p -f \"$FTP_REMOTE_DIR\";"
fi

# 1. Bundles compilados con hash en assets/ (elimina hashes antiguos con --delete)
if [[ -d "$DIST_DIR/assets" ]]; then
  if [[ "$DRY_RUN" == false ]]; then
    LFTP_CMDS+="mkdir -p -f \"$REMOTE_ASSETS\";"
  fi
  LFTP_CMDS+="
mirror --reverse --verbose --ignore-time --delete --parallel=$FTP_PARALLEL $DRY_FLAG \
  \"$DIST_DIR/assets\" \"$REMOTE_ASSETS\";
"
fi

MEDIA_DELETE_FLAG=""
if [[ "$PRUNE_MEDIA" == true ]]; then
  MEDIA_DELETE_FLAG="--delete"
fi

# 2. Resto de dist/ (modelos, videos, panoramas, audios): incremental sin re-subir estáticos intactos
LFTP_CMDS+="
mirror --reverse --verbose --ignore-time $MEDIA_DELETE_FLAG --parallel=$FTP_PARALLEL $DRY_FLAG \
  $EXCLUDE_FLAGS \
  \"$DIST_DIR\" \"$FTP_REMOTE_DIR\";
"

# 3. Forzar subida de index.html y .htaccess (cambios de hash mantienen idéntico tamaño en bytes)
if [[ "$DRY_RUN" == false ]]; then
  LFTP_CMDS+="
put -O \"$FTP_REMOTE_DIR\" \"$DIST_DIR/index.html\";
put -O \"$FTP_REMOTE_DIR\" \"$DIST_DIR/.htaccess\";
"
fi

LFTP_CMDS+="bye;"

echo "▶ Sincronizando dist/ -> $FTP_HOST:$FTP_REMOTE_DIR (paralelismo: $FTP_PARALLEL)..."
lftp -c "$LFTP_CMDS"
echo "✔ Despliegue finalizado."
