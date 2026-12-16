"""Migración a 18.0.1.2.0: se elimina el estado «Borrador» del presupuesto.

Los que estaban en borrador (o sin estado) pasan a «Generado» (clave `confirmed`).
"""


def migrate(cr, version):
    cr.execute("""
        UPDATE sale_order
           SET quotation_status = 'confirmed'
         WHERE quotation_status = 'draft' OR quotation_status IS NULL
    """)
