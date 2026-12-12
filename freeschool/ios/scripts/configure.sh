#!/usr/bin/env bash
# Generuje ios/Config/Secrets.xcconfig z ../.env.local (adres i KLUCZ PUBLICZNY Supabase).
# Klucz secret nigdy nie trafia do aplikacji – czytamy wyłącznie NEXT_PUBLIC_*.
#
#   ./scripts/configure.sh                     # API_URL = http://<IP tego Maca>:3000
#   API_URL=https://twoja.vercel.app ./scripts/configure.sh
#   TEAM=ABCDE12345 BUNDLE_ID=pl.moja.szkola ./scripts/configure.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE="../.env.local"
[ -f "$ENV_FILE" ] || { echo "Brak $ENV_FILE – skopiuj .env.example i uzupełnij"; exit 1; }

get() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'"; }
SUPABASE_URL="$(get NEXT_PUBLIC_SUPABASE_URL)"
SUPABASE_KEY="$(get NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)"
[ -n "$SUPABASE_URL" ] && [ -n "$SUPABASE_KEY" ] || { echo "Uzupełnij NEXT_PUBLIC_SUPABASE_URL i NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY w $ENV_FILE"; exit 1; }

if [ -z "${API_URL:-}" ]; then
  IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo localhost)"
  API_URL="http://$IP:3000"
fi
if [ -z "${TEAM:-}" ]; then
  # pierwszy certyfikat „Apple Development” z pęku kluczy → jego zespół (OU)
  CERT="$(security find-certificate -c "Apple Development" -p 2>/dev/null || true)"
  TEAM="$(printf '%s' "$CERT" | openssl x509 -noout -subject 2>/dev/null | sed -nE 's/.*OU ?= ?([A-Z0-9]{10}).*/\1/p' | head -1)"
fi

# w xcconfig „//” zaczyna komentarz – stąd $() w środku adresów
esc() { printf '%s' "$1" | sed 's#://#:/$()/#'; }
{
  echo "// Wygenerowane przez scripts/configure.sh – nie commituj"
  echo "SUPABASE_URL = $(esc "$SUPABASE_URL")"
  echo "SUPABASE_PUBLISHABLE_KEY = $SUPABASE_KEY"
  echo "API_URL = $(esc "$API_URL")"
  [ -n "$TEAM" ] && echo "FREESCHOOL_TEAM = $TEAM"
  [ -n "${BUNDLE_ID:-}" ] && echo "FREESCHOOL_BUNDLE_ID = $BUNDLE_ID"
} > Config/Secrets.xcconfig
echo "Config/Secrets.xcconfig gotowy (API_URL=$API_URL, zespół=${TEAM:-brak})"
