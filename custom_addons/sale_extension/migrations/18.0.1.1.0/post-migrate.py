"""Migración a 18.0.1.1.0.

1. Inicializa las secuencias nuevas para que continúen la numeración existente
   (ventas N-AA y notas de pedido AAAA-MM-N).
2. Pasa el descuento / impuesto global de cada venta a sus líneas, para que los
   totales nativos (form, PDF, portal) coincidan con lo que se veía en pantalla.
"""
import logging
import re
from datetime import date

from odoo import SUPERUSER_ID, api

_logger = logging.getLogger(__name__)

ORDER_RE = re.compile(r'^(\d+)-(\d{2})$')
NOTE_RE = re.compile(r'^(\d{4})-(\d{2})-(\d+)$')


def migrate(cr, version):
    env = api.Environment(cr, SUPERUSER_ID, {'sale_extension_bypass_lock': True})
    SaleOrder = env['sale.order'].with_context(active_test=False)
    DateRange = env['ir.sequence.date_range']

    # --- 1. Secuencias -----------------------------------------------------
    order_seq = env.ref('sale_extension.seq_sale_order_index')
    note_seq = env.ref('sale_extension.seq_sale_order_note')

    max_by_year = {}
    max_by_month = {}
    cr.execute("SELECT name, order_note_id FROM sale_order")
    for name, note in cr.fetchall():
        if name and (m := ORDER_RE.match(name)):
            year = 2000 + int(m.group(2))
            max_by_year[year] = max(max_by_year.get(year, 0), int(m.group(1)))
        if note and (m := NOTE_RE.match(note)):
            key = (int(m.group(1)), int(m.group(2)))
            max_by_month[key] = max(max_by_month.get(key, 0), int(m.group(3)))

    for year, last in max_by_year.items():
        if not DateRange.search_count([('sequence_id', '=', order_seq.id), ('date_from', '<=', date(year, 1, 1)), ('date_to', '>=', date(year, 1, 1))]):
            DateRange.create({
                'sequence_id': order_seq.id,
                'date_from': date(year, 1, 1),
                'date_to': date(year, 12, 31),
                'number_next_actual': last + 1,
            })
    for (year, month), last in max_by_month.items():
        SaleOrder._ensure_monthly_range(note_seq, date(year, month, 1), number_next=last + 1)
    _logger.info("sale_extension: secuencias inicializadas (%s años, %s meses)", len(max_by_year), len(max_by_month))

    # --- 2. Descuento / impuesto global -> líneas ---------------------------
    orders = SaleOrder.search([])
    missing_tax = orders.filtered(lambda o: o.taxes and not o._get_global_tax())
    if missing_tax:
        _logger.warning(
            "sale_extension: no hay impuesto de venta para %s; esas ventas quedan sin impuesto en las líneas: %s",
            sorted(set(missing_tax.mapped('taxes'))), missing_tax.mapped('name'),
        )
    lines = orders.order_line
    Line = env['sale.order.line']
    env.add_to_compute(Line._fields['discount'], lines)
    env.add_to_compute(Line._fields['tax_id'], lines)
    # Montos del encabezado (dependen de las líneas) y los campos nuevos
    env.add_to_compute(SaleOrder._fields['amount_untaxed_before_discount'], orders)
    env.add_to_compute(SaleOrder._fields['amount_discount'], orders)
    env.flush_all()
    _logger.info("sale_extension: descuento/impuesto aplicado a %s líneas de %s ventas", len(lines), len(orders))
