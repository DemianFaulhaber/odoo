"""Migración a 18.0.1.1.0: campo Precio (USD).

Los precios de las planillas viejas no sirven: por ahora todos los ítems
quedan en 1 dólar, hasta que se carguen los reales con la planilla nueva.
"""


def migrate(cr, version):
    cr.execute("""
        UPDATE product_template
           SET inventory_price = 1
         WHERE inventory_kind IS NOT NULL
    """)
