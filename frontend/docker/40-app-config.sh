#!/bin/sh
# Config de runtime del front (se genera al arrancar el contenedor).
set -eu
cat > /usr/share/nginx/html/app/config.js <<JS
window.__APP_CONFIG__ = { odooDb: "${ODOO_DB:-index}" }
JS
