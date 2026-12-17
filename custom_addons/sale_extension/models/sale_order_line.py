from datetime import timedelta

from odoo import _, api, fields, models
from odoo.exceptions import UserError

DEFAULT_DELIVERY_LEAD_DAYS = 15

# Campos "comerciales" de la línea: solo se tocan mientras la venta es presupuesto.
LOCKED_LINE_FIELDS = {
    'product_id', 'product_uom_qty', 'product_uom', 'price_unit', 'price_unit_usd', 'discount', 'tax_id', 'name',
}


class SaleOrderLine(models.Model):
    _inherit = 'sale.order.line'

    item_delivery_date = fields.Date(
        string="Fecha de entrega",
        compute='_compute_item_delivery_date',
    )

    @api.depends('product_id', 'product_uom_qty', 'product_uom', 'order_id.warehouse_id')
    def _compute_item_delivery_date(self):
        today = fields.Date.context_today(self)
        self.item_delivery_date = False
        lines = self.filtered('product_id')
        for warehouse, wh_lines in lines.grouped(lambda l: l.order_id.warehouse_id).items():
            # Una sola consulta de stock por depósito para todos los productos.
            products = wh_lines.product_id.with_context(location=warehouse.lot_stock_id.id or False)
            available = {product.id: product.qty_available for product in products}
            for line in wh_lines:
                qty = line.product_uom._compute_quantity(line.product_uom_qty, line.product_id.uom_id)
                if available.get(line.product_id.id, 0.0) >= qty:
                    line.item_delivery_date = today
                else:
                    lead = line.product_id.item_delivery_lead or DEFAULT_DELIVERY_LEAD_DAYS
                    line.item_delivery_date = today + timedelta(days=lead)

    # El descuento y el impuesto se definen a nivel orden y se copian a cada línea.
    @api.depends('order_id.discount')
    def _compute_discount(self):
        for line in self:
            line.discount = 0.0 if line.display_type else line.order_id.discount

    @api.depends('order_id.taxes')
    def _compute_tax_id(self):
        for order, lines in self.grouped('order_id').items():
            tax = order._get_global_tax() if order else self.env['account.tax']
            for line in lines:
                line.tax_id = False if line.display_type else tax

    # -------------------------------------------------------------------------
    # Bloqueo por etapa (igual que en sale.order, pero para ediciones directas
    # sobre las líneas: catálogo, JSON-RPC, etc.)
    # -------------------------------------------------------------------------

    @api.model_create_multi
    def create(self, vals_list):
        order_ids = {vals.get('order_id') for vals in vals_list if vals.get('order_id')}
        self.env['sale.order'].browse(order_ids)._check_lines_editable()
        return super().create(vals_list)

    def write(self, vals):
        if LOCKED_LINE_FIELDS.intersection(vals):
            self.order_id._check_lines_editable()
        return super().write(vals)

    def unlink(self):
        self.order_id._check_lines_editable()
        return super().unlink()


class SaleOrder(models.Model):
    _inherit = 'sale.order'

    def _check_lines_editable(self):
        if self.env.context.get('sale_extension_bypass_lock'):
            return
        for order in self:
            if order.sale_status and order.sale_status != 'quotation':
                raise UserError(_(
                    "La venta %s ya no es un presupuesto: sus líneas no se pueden modificar.", order.name,
                ))
