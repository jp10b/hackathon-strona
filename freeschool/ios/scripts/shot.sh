#!/usr/bin/env bash
# Zrzut ekranu z symulatora: scripts/shot.sh <plik.png> [argumenty aplikacji…]
# Symulator bez okna odświeża klatki leniwie – krótkie nagrywanie wymusza aktualny obraz.
set -euo pipefail
SIM="${SIM:-booted}"
OUT="$1"; shift
xcrun simctl terminate "$SIM" pl.freeschool.app >/dev/null 2>&1 || true
xcrun simctl launch "$SIM" pl.freeschool.app -fsNoPrompt YES "$@" >/dev/null
sleep "${WAIT:-6}"
TMP="$(mktemp -d)"
xcrun simctl io "$SIM" recordVideo --codec h264 --force "$TMP/v.mp4" >/dev/null 2>&1 &
REC=$!
sleep 2
kill -INT $REC 2>/dev/null; wait $REC 2>/dev/null || true
xcrun simctl io "$SIM" screenshot "$OUT" >/dev/null 2>&1
rm -rf "$TMP"
