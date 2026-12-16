#!/usr/bin/env bash
# Aplica los cambios del repo al Odoo que corre en Docker:
# construye la imagen, hace backup, actualiza los módulos y vuelve a levantar.
#
#   ./aplicar_cambio.sh                  # actualiza todos los módulos
#   ./aplicar_cambio.sh sale_extension   # solo los indicados (separados por coma)
#
# Ojo: pisa las traducciones editadas a mano desde la interfaz de Odoo.
# Los backups van a ~/index-backups (se cambia con BACKUP_DIR).
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

MODULOS="${1:-all}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/index-backups}"

echo "==> 1/5 Construyendo las imágenes"
docker compose build

docker compose up -d --wait db
DB="$(docker compose run --rm --no-deps -T --entrypoint printenv odoo ODOO_DB </dev/null | tr -d '\r')"
[[ -n "$DB" ]] || { echo "No pude determinar el nombre de la base." >&2; exit 1; }

echo "==> 2/5 Deteniendo Odoo"
docker compose stop odoo

# Todavía no se tocó la base: si falla el backup, Odoo vuelve a arrancar.
trap 'echo "Falló el backup: no se actualizó nada." >&2; docker compose start odoo' ERR
echo "==> 3/5 Backup de la base '$DB'"
umask 077
mkdir -p "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/$DB-$(date +%F-%H%M%S).dump"
docker compose exec -T db pg_dump -Fc -U odoo "$DB" </dev/null > "$BACKUP"
docker compose exec -T db pg_restore --list < "$BACKUP" > /dev/null
echo "    $BACKUP ($(du -h "$BACKUP" | cut -f1))"
trap - ERR

echo "==> 4/5 Actualizando módulos: $MODULOS (puede tardar varios minutos)"
if ! docker compose run --rm -T odoo -d "$DB" -u "$MODULOS" --i18n-overwrite --stop-after-init --no-http </dev/null; then
    cat >&2 <<MSG

ERROR: falló la actualización. Odoo quedó detenido; el error está más arriba.
  Backup previo:      $BACKUP
  Arrancar igual:     docker compose up -d
MSG
    exit 1
fi

echo "==> 5/5 Levantando Odoo"
docker compose up -d --wait
echo "Listo. Recargá el navegador con Ctrl+Shift+R."
