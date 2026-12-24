#!/usr/bin/env bash
# Asks for the assistant's Anthropic key without showing it, tries it with the 32 invented cases and, if the person
# agrees, stores it in the Vercel project of STAGING. The key is never written to a file or to the screen.
#
#   bash scripts/assistant-eval/staging-key.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

read -rsp "Pega la clave de Anthropic (no se verá) y pulsa Intro: " KEY
echo
[[ "$KEY" == sk-ant-* ]] || { echo "Eso no parece una clave de Anthropic: empiezan por sk-ant-. No se ha guardado nada."; exit 1; }

echo "Pruebo la clave con 32 casos inventados. Tarda alrededor de un minuto."
ZALTYKO_ASSISTANT_PROVIDER=anthropic ANTHROPIC_API_KEY="$KEY" pnpm exec tsx scripts/assistant-eval/run.ts --real

echo
read -rp "¿Guardo la clave en staging? (s/n) " YES
[[ "$YES" == [sS]* ]] || { echo "No se ha guardado nada."; exit 0; }
# An empty folder linked to staging: old versions of the CLI cannot name the project.
LINK="$(mktemp -d)"
trap 'rm -rf "$LINK"' EXIT
vercel link --yes --project zaltyko-staging --scope mentessaas-projects --cwd "$LINK" >/dev/null 2>&1 || true
[[ "$(cat "$LINK/.vercel/project.json" 2>/dev/null)" == *'"projectName":"zaltyko-staging"'* ]] || { echo "No encuentro el proyecto de staging. No se ha guardado nada."; exit 1; }
printf %s "$KEY" | vercel env add ANTHROPIC_API_KEY production --sensitive --force --scope mentessaas-projects --cwd "$LINK"
echo "Guardada en staging. Vuelve al chat y di «ya está»: falta publicar staging otra vez para que la use."
