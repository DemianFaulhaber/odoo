from dateutil.relativedelta import relativedelta

from odoo import _, api, fields, models
from odoo.exceptions import UserError, ValidationError

# Etapa de `sale_status` en la que cada campo se puede editar. Fuera de esa
# etapa el campo es readonly en la vista y write() lo rechaza, así que la regla
# vale para cualquier cliente (form de Odoo, JSON-RPC, un front en React, etc.).
# Para saltear el bloqueo (scripts/migraciones) usar el contexto
# `sale_extension_bypass_lock=True`.
STAGE_EDITABLE_FIELDS = {
    'quotation': (
        'partner_id', 'date_order', 'validity_date', 'delivery_date',
        'delivery_method', 'discount', 'taxes', 'order_line', 'quote_in_usd', 'usd_rate',
    ),
    'sale_order': ('buy_order', 'buy_order_number', 'buy_order_date', 'order_note_date'),
    'remito': ('remito_number', 'remito_date'),
    'bill': ('bill_number', 'bill_date'),
}
FIELD_STAGE = {
    field: stage for stage, names in STAGE_EDITABLE_FIELDS.items() for field in names
}

# Días entre la fecha de cotización y el vencimiento sugerido del presupuesto.
# El front muestra la misma sugerencia antes de guardar (borradorVenta.ts).
QUOTATION_VALIDITY_DAYS = 10

SEQ_ORDER = 'sale_extension.order'
SEQ_ORDER_NOTE = 'sale_extension.order_note'


class SaleOrder(models.Model):
    _inherit = 'sale.order'

    delivery_date = fields.Date(
        string="Fecha de entrega",
        compute='_compute_delivery_date',
        store=True,
        readonly=False,
        help="Se sugiere a partir de la fecha de entrega más lejana de las líneas; se puede editar.",
    )
    delivery_method = fields.Selection([
        ('pickup_index', 'Se retira en INDEX TECHNOLOGY'),
        ('delivery_address', 'Se entrega en Dirección de entrega'),
        ('freight_buyer', 'Se entrega en expreso a cargo del comprador'),
    ], string="Forma de entrega")
    sale_condition = fields.Selection([
        ('transfer', 'Transferencia'),
        ('30_day_check', 'Cheque a 30 días'),
        ('60_day_check', 'Cheque a 30 / 60 días'),
        ('90_day_check', 'Cheque a 30 / 60 / 90 días'),
    ], string="Condición de venta")

    # --- Workflow -----------------------------------------------------------
    quotation_status = fields.Selection([
        ('confirmed', 'Generado'),
        ('approved', 'Aprobado'),
    ], string="Estado de presupuesto", default='confirmed', required=True, copy=False)
    order_note_state = fields.Selection([
        ('emitida', 'Emitida'),
        ('process', 'En proceso'),
        ('finished', 'Finalizada'),
    ], string="Estado NP", copy=False)
    remito_status = fields.Selection([
        ('pending', 'Pendiente'),
        ('delivered', 'Emitido'),
    ], string="Estado remito", copy=False)
    bill_status = fields.Selection([
        ('issued', 'Emitida'),
        ('billed', 'Cobrada'),
    ], string="Estado de factura", copy=False)
    sale_status = fields.Selection([
        ('quotation', 'Presupuesto'),
        ('sale_order', 'Nota de pedido'),
        ('remito', 'Remito'),
        ('bill', 'Factura'),
    ], string="Estado de venta", compute='_compute_sale_status', store=True, index=True)

    # --- Nota de pedido / orden de compra del cliente -------------------------
    order_note_id = fields.Char(string="Nota de pedido", readonly=True, copy=False, index=True)
    order_note_date = fields.Date(
        string="Fecha de nota de pedido",
        help="Fecha en la que se emitió la nota de pedido",
        default=fields.Date.context_today,
    )
    buy_order = fields.Selection([
        ('wpp', 'WhatsApp'),
        ('email', 'Email'),
        ('number', 'Numero'),
    ], string="Nota de compra")
    buy_order_number = fields.Integer(string="Buy Order Number")
    buy_order_display = fields.Char(
        string="Orden de compra",
        compute='_compute_buy_order_display',
        store=True,
    )
    buy_order_date = fields.Date(
        string="Fecha orden de compra",
        help="Date when the buy order was created",
        default=fields.Date.context_today,
    )

    # --- Remito / factura -----------------------------------------------------
    remito_number = fields.Char(string="Número de remito", copy=False)
    remito_date = fields.Date(
        string="Fecha de remito",
        help="Fecha en la que se emitió el remito",
        default=fields.Date.context_today,
    )
    bill_number = fields.Integer(string="Número de factura", copy=False)
    bill_date = fields.Date(
        string="Fecha de factura",
        help="Fecha en la que se emitió la factura",
        default=fields.Date.context_today,
    )

    # --- Descuento e impuesto globales -----------------------------------------
    # Se aplican sobre cada línea (sale.order.line.discount / tax_id), así los
    # totales nativos de Odoo (form, PDF, portal, facturas) salen siempre iguales.
    discount = fields.Float(string="Descuento (%)", default=0.0, digits='Discount')
    taxes = fields.Float(string="Impuestos (%)", default=21.0)
    amount_untaxed_before_discount = fields.Monetary(
        string="Subtotal sin descuento",
        compute='_compute_discount_amounts',
        store=True,
    )
    amount_discount = fields.Monetary(
        string="Descuento",
        compute='_compute_discount_amounts',
        store=True,
    )

    # -------------------------------------------------------------------------
    # Computes
    # -------------------------------------------------------------------------

    @api.depends('quotation_status', 'order_note_state', 'remito_status')
    def _compute_sale_status(self):
        for order in self:
            if order.quotation_status != 'approved':
                order.sale_status = 'quotation'
            elif order.order_note_state != 'finished':
                order.sale_status = 'sale_order'
            elif order.remito_status != 'delivered':
                order.sale_status = 'remito'
            else:
                order.sale_status = 'bill'

    @api.depends('date_order')
    def _compute_validity_date(self):
        """Sugiere el vencimiento; se puede editar a mano (el campo nativo no es readonly).

        Reemplaza el cálculo de Odoo (días desde hoy, según la empresa o la plantilla).
        Si después cambia la fecha de cotización, se vuelve a sugerir.
        """
        for order in self:
            if order.state == 'sale' and order.validity_date:
                # Al confirmar, Odoo pisa date_order con la fecha actual: el vencimiento no se mueve.
                order.validity_date = order.validity_date
            elif order.date_order:
                quotation_date = fields.Datetime.context_timestamp(order, order.date_order).date()
                order.validity_date = quotation_date + relativedelta(days=QUOTATION_VALIDITY_DAYS)
            else:
                order.validity_date = False

    @api.depends('buy_order', 'buy_order_number')
    def _compute_buy_order_display(self):
        labels = dict(self._fields['buy_order']._description_selection(self.env))
        for order in self:
            if order.buy_order == 'number' and order.buy_order_number:
                order.buy_order_display = str(order.buy_order_number)
            else:
                order.buy_order_display = labels.get(order.buy_order, '')

    @api.depends('order_line.item_delivery_date')
    def _compute_delivery_date(self):
        for order in self:
            dates = order.order_line.filtered('item_delivery_date').mapped('item_delivery_date')
            order.delivery_date = max(dates) if dates else False

    @api.depends('order_line.price_unit', 'order_line.product_uom_qty', 'order_line.display_type', 'amount_untaxed')
    def _compute_discount_amounts(self):
        for order in self:
            lines = order.order_line.filtered(lambda l: not l.display_type)
            before = order.currency_id.round(sum(l.price_unit * l.product_uom_qty for l in lines))
            order.amount_untaxed_before_discount = before
            order.amount_discount = before - order.amount_untaxed

    # -------------------------------------------------------------------------
    # Constraints
    # -------------------------------------------------------------------------

    @api.constrains('discount')
    def _check_discount(self):
        for order in self:
            if not 0 <= order.discount <= 100:
                raise ValidationError(_("El descuento tiene que estar entre 0 y 100%."))

    @api.constrains('taxes', 'company_id')
    def _check_taxes(self):
        for order in self:
            if order.taxes and not order._get_global_tax():
                raise ValidationError(_(
                    "No hay un impuesto de venta del %(rate)s%% (no incluido en el precio) en %(company)s. "
                    "Crealo en Contabilidad > Configuración > Impuestos.",
                    rate=order.taxes, company=order.company_id.name,
                ))

    # -------------------------------------------------------------------------
    # CRUD
    # -------------------------------------------------------------------------

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if not vals.get('name') or vals['name'] == _('New'):
                date = fields.Date.to_date(vals.get('date_order')) or fields.Date.context_today(self)
                vals['name'] = self.env['ir.sequence'].next_by_code(SEQ_ORDER, sequence_date=date)
        orders = super().create(vals_list)
        orders._assign_order_note_id()
        return orders

    def write(self, vals):
        self._check_stage_lock(vals)
        orders = self
        if 'order_line' in vals:
            # Ya validamos las líneas contra la etapa *previa* al guardado; si en el
            # mismo write se aprueba el presupuesto, las líneas no deben rechazarse.
            orders = self.with_context(sale_extension_bypass_lock=True)
        res = super(SaleOrder, orders).write(vals)
        if 'quotation_status' in vals or 'order_note_state' in vals:
            self._assign_order_note_id()
        return res

    def _check_stage_lock(self, vals):
        if self.env.context.get('sale_extension_bypass_lock'):
            return
        locked = [name for name in vals if name in FIELD_STAGE]
        if not locked:
            return
        for order in self:
            blocked = [name for name in locked if FIELD_STAGE[name] != order.sale_status]
            if blocked:
                labels = ', '.join(self._fields[name].string for name in blocked)
                raise UserError(_(
                    "La venta %(order)s está en estado «%(status)s»: no se puede modificar %(fields)s.",
                    order=order.name,
                    status=dict(self._fields['sale_status']._description_selection(self.env))[order.sale_status],
                    fields=labels,
                ))

    def _assign_order_note_id(self):
        """Numera la nota de pedido la primera vez que la venta pasa a nota de pedido."""
        for order in self.filtered(lambda o: o.sale_status != 'quotation' and not o.order_note_id):
            order.order_note_id = order._next_order_note_number()

    def _next_order_note_number(self):
        """Próximo número AAAA-MM-N; N vuelve a 1 cada mes (un date range por mes)."""
        sequence = self.env['ir.sequence'].sudo().search([
            ('code', '=', SEQ_ORDER_NOTE),
            ('company_id', 'in', [self.company_id.id, False]),
        ], order='company_id', limit=1)
        if not sequence:
            raise UserError(_("Falta la secuencia de notas de pedido (%s).", SEQ_ORDER_NOTE))
        today = fields.Date.context_today(self)
        self._ensure_monthly_range(sequence, today)
        return sequence.with_context(ir_sequence_date=today)._next()

    @api.model
    def _ensure_monthly_range(self, sequence, date, number_next=1):
        DateRange = self.env['ir.sequence.date_range'].sudo()
        existing = DateRange.search([
            ('sequence_id', '=', sequence.id),
            ('date_from', '<=', date),
            ('date_to', '>=', date),
        ], limit=1)
        if existing:
            return existing
        first_day = date.replace(day=1)
        return DateRange.create({
            'sequence_id': sequence.id,
            'date_from': first_day,
            'date_to': first_day + relativedelta(months=1, days=-1),
            'number_next_actual': number_next,
        })

    # -------------------------------------------------------------------------
    # API para el front (React)
    # -------------------------------------------------------------------------

    @api.model
    def get_stage_rules(self):
        """Qué campos se editan en cada etapa: el front lo usa para no duplicar reglas."""
        return {stage: list(names) for stage, names in STAGE_EDITABLE_FIELDS.items()}

    # -------------------------------------------------------------------------
    # Helpers
    # -------------------------------------------------------------------------

    def _get_global_tax(self):
        """Impuesto de venta (porcentaje, no incluido en precio) que corresponde a `taxes`."""
        self.ensure_one()
        if not self.taxes:
            return self.env['account.tax']
        return self.env['account.tax'].search([
            *self.env['account.tax']._check_company_domain(self.company_id),
            ('type_tax_use', '=', 'sale'),
            ('amount_type', '=', 'percent'),
            ('amount', '=', self.taxes),
            ('price_include', '=', False),
        ], order='sequence, id', limit=1)

    # -------------------------------------------------------------------------
    # Actions
    # -------------------------------------------------------------------------

    def _notify_get_email_layout_xmlid(self, message_type=None, subtype_xmlid=None, internal=False):
        return 'sale_extension.custom_mail_notification_layout'

    def print_quotation_report(self):
        return self.env.ref('sale.action_report_saleorder').report_action(self)

    def print_ordernote_report(self):
        return self.env.ref('sale_extension.order_note_pdf').report_action(self)
