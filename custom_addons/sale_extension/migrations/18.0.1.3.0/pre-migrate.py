"""Migración a 18.0.1.3.0: presupuestos con precios en dólares.

Las ventas que ya existen siguen con sus precios en pesos tal como están: se crean
las columnas antes de que Odoo las calcule, así no se recalcula ningún precio.
"""


def migrate(cr, version):
    cr.execute("ALTER TABLE sale_order ADD COLUMN IF NOT EXISTS usd_pricing boolean")
    cr.execute("UPDATE sale_order SET usd_pricing = false")
    cr.execute("ALTER TABLE sale_order_line ADD COLUMN IF NOT EXISTS price_unit_usd numeric")
