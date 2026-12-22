# Instaladores locales

Si el build de la imagen de Odoo falla al descargar wkhtmltopdf (por ejemplo `exit code: 28`,
tiempo agotado contra GitHub), bajalo desde una máquina con buena conexión y dejalo acá:

    curl -fL -O https://github.com/wkhtmltopdf/packaging/releases/download/0.12.6.1-3/wkhtmltox_0.12.6.1-3.bookworm_amd64.deb

(en un server ARM, `arm64` en vez de `amd64`). El Dockerfile lo usa si el nombre coincide con
`WKHTMLTOPDF_VERSION` y la arquitectura; si no hay archivo, lo descarga.
