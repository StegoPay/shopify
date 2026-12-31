#!/usr/bin/env bash
# Make the app config for one store's custom app.
#   scripts/new-store.sh STORE CLIENT_ID [BACKEND_URL]
#   STORE: the x in x.myshopify.com. CLIENT_ID: from the app's page in the Dev Dashboard.
# Writes shopify.app.STORE.toml; release it with: npx shopify app deploy --config STORE
set -euo pipefail
cd "$(dirname "$0")/.."
store="${1:?store handle, e.g. acme for acme.myshopify.com}"
client_id="${2:?client id from the Dev Dashboard}"
backend="${3:-https://api.stegopay.com}"
[[ "$store" =~ ^[a-z0-9][a-z0-9-]{0,59}$ ]] || { echo "store must be the x of x.myshopify.com" >&2; exit 1; }
[[ "$client_id" =~ ^[A-Za-z0-9_-]{16,64}$ ]] || { echo "that doesn't look like a client id" >&2; exit 1; }
[[ "$backend" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]] || { echo "backend must be https://host" >&2; exit 1; }
out="shopify.app.${store}.toml"
sed -e "s|APP_NAME|Crypto payments|" -e "s|APP_HANDLE|crypto-payments-${store}|" \
    -e "s|CLIENT_ID|${client_id}|" -e "s|BACKEND_URL|${backend}|g" shopify.app.toml.example > "$out"
if [[ "$backend" != "https://api.stegopay.com" ]]; then
  for d in extensions/*/src; do
    printf "// Where the connector runs. scripts/new-store.sh rewrites this for another backend (local testing).\nexport const BACKEND = '%s';\n" "$backend" > "$d/backend.js"
  done
  echo "Note: extensions now call $backend (git checkout extensions to undo)."
fi
echo "Wrote $out. Next: npx shopify app deploy --config ${store}"
