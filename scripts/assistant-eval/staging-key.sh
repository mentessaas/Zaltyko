#!/usr/bin/env bash
# Asks for the assistant's Anthropic key without showing it, tries it with the 32 invented cases and, if the person
# agrees, stores it in the Vercel project of STAGING, or of PRODUCTION when it is named. Each has its own key. The key is never written to a file or to the screen.
#
#   bash scripts/assistant-eval/staging-key.sh
#   bash scripts/assistant-eval/staging-key.sh produccion
set -euo pipefail
cd "$(dirname "$0")/../.."

case "${1:-staging}" in
  staging) PLACE=staging; PROJECT=zaltyko-staging ;;
  produccion) PLACE="producción"; PROJECT=zaltyko ;;
  *) echo "Escribe «produccion» o nada."; exit 1 ;;
esac

# On a Mac, what she has just copied: pasting without seeing it went wrong twice.
KEY="$(pbpaste 2>/dev/null | tr -d '[:space:]' || true)"
if [[ "$KEY" == sk-ant-* ]]; then
  echo "He encontrado la clave en lo que tienes copiado."
else
  read -rsp "Lo que tienes copiado no es una clave. Pégala aquí (no se verá) y pulsa Intro: " KEY
  echo
  KEY="$(printf %s "$KEY" | tr -d '[:space:]')"
fi
[[ "$KEY" == sk-ant-* ]] || { echo "Eso no parece una clave de Anthropic: empiezan por sk-ant-. No se ha guardado nada."; exit 1; }

echo "Pruebo la clave con 32 casos inventados. Tarda alrededor de un minuto."
ZALTYKO_ASSISTANT_PROVIDER=anthropic ANTHROPIC_API_KEY="$KEY" pnpm exec tsx scripts/assistant-eval/run.ts --real

echo
read -rp "¿Guardo la clave en ${PLACE}? (s/n) " YES
[[ "$YES" == [sS]* ]] || { echo "No se ha guardado nada."; exit 0; }
# An empty folder linked to the project: old versions of the CLI cannot name the project.
LINK="$(mktemp -d)"
trap 'rm -rf "$LINK"' EXIT
vercel link --yes --project "$PROJECT" --scope mentessaas-projects --cwd "$LINK" >/dev/null 2>&1 || true
[[ "$(cat "$LINK/.vercel/project.json" 2>/dev/null)" == *"\"projectName\":\"$PROJECT\""* ]] || { echo "No encuentro el proyecto de ${PLACE}. No se ha guardado nada."; exit 1; }
printf %s "$KEY" | vercel env add ANTHROPIC_API_KEY production --sensitive --force --scope mentessaas-projects --cwd "$LINK"
[[ "$(pbpaste 2>/dev/null | tr -d '[:space:]')" != "$KEY" ]] || printf "" | pbcopy
echo "Guardada en ${PLACE}. Vuelve al chat y di «ya está»: falta publicar otra vez para que la use."
