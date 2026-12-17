from odoo import _, api, fields, models
from odoo.exceptions import UserError
from odoo.tools import float_compare

INVENTORY_KINDS = [
    ('finished', 'Producto terminado'),
    ('semi', 'Semielaborado'),
    ('raw', 'Materia prima'),
]

# Unifica las tres reglas que tenían las planillas de Depósito (cada una usaba
# nombres y umbrales distintos: "Rango Medio"/"Alerta", "Excedente"/"Stock"…).
STOCK_STATES = [
    ('undefined', 'Sin definir'),   # no tiene mínimo cargado
    ('out', 'Sin stock'),           # stock <= 0
    ('low', 'Bajo mínimo'),         # stock < mínimo
    ('mid', 'Rango medio'),         # stock < (mínimo + máximo) / 2
    ('ok', 'Óptimo'),               # hasta el máximo
    ('excess', 'Excedente'),        # stock > máximo
]

# Campos que el front de React puede leer/escribir directamente.
INVENTORY_DATA_FIELDS = (
    'name', 'default_code', 'inventory_measure', 'inventory_used_for', 'inventory_supplier',
    'inventory_lead_time', 'inventory_price', 'stock_min', 'stock_max', 'qty_in_process', 'process_ref',
)
# La imagen se escribe (en base64) pero no se lee por acá: el front la pide a /web/image.
INVENTORY_EDITABLE_FIELDS = (*INVENTORY_DATA_FIELDS, 'image_1920')


def compute_stock_state(qty, minimum, maximum):
    if minimum <= 0:
        return 'undefined'
    if qty <= 0:
        return 'out'
    if qty < minimum:
        return 'low'
    if maximum > 0 and qty < (minimum + maximum) / 2:
        return 'mid'
    if maximum > 0 and qty > maximum:
        return 'excess'
    return 'ok'


def compute_suggested(state, qty, minimum, maximum, in_process):
    """Cuánto reponer (comprar o fabricar) para llegar al máximo.

    A diferencia de las planillas, descuenta lo que ya está en proceso: si hay
    330 en producción no se vuelve a sugerir fabricarlos.
    """
    if state not in ('out', 'low'):
        return 0.0
    target = maximum if maximum > 0 else minimum
    return max(0.0, target - max(qty, 0.0) - in_process)


class ProductTemplate(models.Model):
    _inherit = 'product.template'

    inventory_kind = fields.Selection(INVENTORY_KINDS, string="Tipo de inventario", index=True)
    inventory_measure = fields.Char(string="Medida", help='Ej. 1/2", 2000 mm')
    inventory_used_for = fields.Char(string="Se usa en", help="Producto o línea donde se usa (columna PARA / PRODUCTO de las planillas).")
    inventory_supplier = fields.Char(string="Proveedor")
    inventory_lead_time = fields.Char(string="Tiempo de reposición")
    # Aparte del precio de venta (list_price, en pesos), que es el que usan los presupuestos.
    inventory_price = fields.Float(string="Precio (USD)", digits='Product Price',
                                   help="Precio unitario del ítem en dólares.")
    stock_min = fields.Float(string="Stock mínimo", digits='Product Unit of Measure')
    stock_max = fields.Float(string="Stock máximo", digits='Product Unit of Measure')
    qty_in_process = fields.Float(string="En proceso", digits='Product Unit of Measure',
                                  help="Cantidad en producción o pedida y todavía no ingresada.")
    process_ref = fields.Char(string="Referencia en proceso", help="Ej. número de OP o de orden de compra.")
    inventory_source_key = fields.Char(index=True, copy=False, help="Clave técnica para re-importar planillas.")

    stock_state = fields.Selection(STOCK_STATES, string="Estado de stock", compute='_compute_stock_state')
    stock_suggested = fields.Float(string="Sugerido", compute='_compute_stock_state', digits='Product Unit of Measure')

    inventory_image_version = fields.Char(
        compute='_compute_inventory_image_version',
        help="Cambia cuando cambia la imagen; vacío si no tiene (técnico, para la caché del navegador).",
    )

    @api.depends('image_1920')
    def _compute_inventory_image_version(self):
        # Busca los adjuntos en una sola consulta, sin leer las imágenes.
        attachments = self.env['ir.attachment'].sudo().search([
            ('res_model', '=', self._name), ('res_field', '=', 'image_1920'), ('res_id', 'in', self.ids),
        ])
        versions = {attachment.res_id: attachment.checksum for attachment in attachments}
        for product in self:
            product.inventory_image_version = versions.get(product.id, False)

    @api.depends('qty_available', 'stock_min', 'stock_max', 'qty_in_process')
    def _compute_stock_state(self):
        for product in self:
            state = compute_stock_state(product.qty_available, product.stock_min, product.stock_max)
            product.stock_state = state
            product.stock_suggested = compute_suggested(
                state, product.qty_available, product.stock_min, product.stock_max, product.qty_in_process,
            )

    @api.constrains('stock_min', 'stock_max')
    def _check_min_max(self):
        for product in self:
            if product.stock_min < 0 or product.stock_max < 0:
                raise UserError(_("El mínimo y el máximo no pueden ser negativos."))
            if product.stock_max and product.stock_min > product.stock_max:
                raise UserError(_("%s: el mínimo no puede ser mayor que el máximo.", product.display_name))

    # -------------------------------------------------------------------------
    # API para el front (React)
    # -------------------------------------------------------------------------

    @api.model
    def inventory_overview(self, kind):
        """Todos los ítems de un tipo de inventario, con stock, estado y sugerido.

        Son pocos cientos por tipo: se devuelven enteros y el front filtra/busca.
        """
        if kind not in dict(INVENTORY_KINDS):
            raise UserError(_("Tipo de inventario desconocido: %s", kind))
        products = self.search([('inventory_kind', '=', kind)], order='inventory_used_for, name, id')
        products.fetch(['uom_id', *INVENTORY_DATA_FIELDS])
        return [product._inventory_row() for product in products]

    def _inventory_row(self):
        self.ensure_one()
        return {
            'id': self.id,
            'name': self.name,
            'code': self.default_code or '',
            'measure': self.inventory_measure or '',
            'uom': self.uom_id.name,
            'used_for': self.inventory_used_for or '',
            'supplier': self.inventory_supplier or '',
            'lead_time': self.inventory_lead_time or '',
            'price': self.inventory_price,
            'qty': self.qty_available,
            'min': self.stock_min,
            'max': self.stock_max,
            'in_process': self.qty_in_process,
            'process_ref': self.process_ref or '',
            'state': self.stock_state,
            'suggested': self.stock_suggested,
            'image': self.inventory_image_version or '',
        }

    @api.model
    def inventory_create(self, kind, values):
        if kind not in dict(INVENTORY_KINDS):
            raise UserError(_("Tipo de inventario desconocido: %s", kind))
        values = {k: v for k, v in values.items() if k in INVENTORY_EDITABLE_FIELDS}
        if not values.get('name'):
            raise UserError(_("Falta el nombre."))
        product = self.create({**self._inventory_defaults(kind), **values})
        return product._inventory_row()

    def inventory_update(self, values):
        self.ensure_one()
        unknown = set(values) - set(INVENTORY_EDITABLE_FIELDS)
        if unknown:
            raise UserError(_("No se pueden modificar: %s", ', '.join(sorted(unknown))))
        self.write(values)
        return self._inventory_row()

    def inventory_set_quantity(self, quantity, reason=None):
        """Fija el stock contado (ajuste de inventario con movimiento e historial)."""
        self.ensure_one()
        self._inventory_apply(quantity, reason or _("Recuento"))
        return self._inventory_row()

    def inventory_add_quantity(self, delta, reason=None):
        """Entrada (+) o salida (-) de stock."""
        self.ensure_one()
        if not delta:
            raise UserError(_("Indicá una cantidad distinta de cero."))
        default = _("Entrada") if delta > 0 else _("Salida")
        self._inventory_apply(self.qty_available + delta, reason or default)
        return self._inventory_row()

    def inventory_history(self, limit=30):
        self.ensure_one()
        lines = self.env['stock.move.line'].search([
            ('product_id', 'in', self.product_variant_ids.ids),
            ('state', '=', 'done'),
        ], order='date desc, id desc', limit=limit)
        return [{
            'date': fields.Datetime.to_string(line.date),
            # Entra a una ubicación interna: suma; sale de ella: resta.
            'qty': line.quantity if line.location_dest_id.usage == 'internal' else -line.quantity,
            'reason': line.move_id.name or line.reference or '',
            'user': line.create_uid.name,
        } for line in lines]

    # -------------------------------------------------------------------------
    # Helpers
    # -------------------------------------------------------------------------

    @api.model
    def _inventory_defaults(self, kind):
        return {
            'inventory_kind': kind,
            'is_storable': True,
            'type': 'consu',
            'sale_ok': kind == 'finished',
            'purchase_ok': kind != 'finished',
        }

    @api.model
    def _inventory_location(self):
        warehouse = self.env['stock.warehouse'].search([('company_id', '=', self.env.company.id)], limit=1)
        if not warehouse:
            raise UserError(_("No hay un depósito configurado para %s.", self.env.company.name))
        return warehouse.lot_stock_id

    def _inventory_apply(self, quantity, reason):
        self.ensure_one()
        self._inventory_apply_many({self: quantity}, reason)

    @api.model
    def _inventory_apply_many(self, targets, reason):
        """Lleva el stock de cada producto a la cantidad indicada, en un solo ajuste.

        :param targets: {product.template: cantidad}
        :return: productos cuyo stock cambió
        """
        location = self._inventory_location()
        templates = self.with_context(active_test=False).browse([t.id for t in targets])
        templates.filtered(lambda t: not t.is_storable).is_storable = True
        # Incluye productos archivados (insumos descontinuados que todavía tienen stock).
        variant = {t.id: t.product_variant_ids[:1] for t in templates}
        Quant = self.env['stock.quant'].with_context(inventory_mode=True)
        existing = {q.product_id.id: q for q in Quant.search([
            ('product_id', 'in', [v.id for v in variant.values()]), ('location_id', '=', location.id),
            ('lot_id', '=', False), ('package_id', '=', False), ('owner_id', '=', False),
        ])}
        quants, changed = Quant, self.browse()
        for template, quantity in targets.items():
            product = variant[template.id]
            current = template.qty_available
            if float_compare(quantity, current, precision_rounding=product.uom_id.rounding) == 0:
                continue
            quant = existing.get(product.id) or Quant.create({'product_id': product.id, 'location_id': location.id})
            # El stock puede estar repartido en sub-ubicaciones: ajustamos la principal por la diferencia.
            quant.inventory_quantity = quant.quantity + (quantity - current)
            quants |= quant
            changed |= template
        if quants:
            quants.with_context(inventory_name=reason)._apply_inventory()
            changed.invalidate_recordset(['qty_available'])
        return changed
