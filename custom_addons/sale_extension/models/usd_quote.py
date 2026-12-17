"""Presupuestos con precios en dólares.

Cada línea guarda su precio en USD (por defecto, el Precio (USD) del ítem de inventario).
- Presupuesto en dólares (`quote_in_usd`): la venta está en USD y se usa ese precio tal cual.
- Presupuesto en pesos: precio en pesos = precio USD × cotización del dólar oficial BNA (venta).
  Mientras no esté aprobado, la cotización se actualiza cada vez que se abre (el front llama a
  `action_refresh_usd_rate`); una vez aprobado queda fija, y con ella los precios.

Las ventas creadas antes de esto (`usd_pricing` en falso) siguen con sus precios en pesos de siempre.
"""
import json
import logging
from datetime import datetime, timedelta

import requests

from odoo import _, api, fields, models
from odoo.exceptions import UserError

_logger = logging.getLogger(__name__)

RATE_URL = 'https://dolarapi.com/v1/dolares/oficial'  # dólar oficial del Banco Nación
RATE_PARAM = 'sale_extension.usd_rate'
RATE_CACHE = timedelta(minutes=10)  # no consultar la API en cada apertura


def fetch_official_usd_rate():
    """(cotización de venta, fecha de actualización UTC) desde la API pública."""
    response = requests.get(RATE_URL, timeout=8)
    response.raise_for_status()
    data = response.json()
    rate = float(data['venta'])
    if rate <= 0:
        raise ValueError(f"cotización inválida: {rate}")
    date = datetime.fromisoformat(data['fechaActualizacion'].replace('Z', '+00:00')).replace(tzinfo=None)
    return rate, date


class SaleOrder(models.Model):
    _inherit = 'sale.order'

    usd_pricing = fields.Boolean(
        string="Precios en dólares", default=True,
        help="Técnico: las líneas toman su precio en USD. Falso en las ventas anteriores a este cambio.",
    )
    quote_in_usd = fields.Boolean(
        string="Presupuesto en dólares",
        help="Marcado: el presupuesto sale en dólares. Sin marcar: en pesos, al dólar oficial BNA (venta).",
    )
    usd_rate = fields.Float(
        string="Cotización del dólar", digits=(12, 2), copy=False, default=lambda self: self._default_usd_rate(),
        help="Pesos por dólar (oficial BNA, venta). Se actualiza al abrir el presupuesto "
             "mientras no esté aprobado; al aprobarlo queda fija.",
    )
    usd_rate_date = fields.Datetime(string="Cotización al", copy=False)

    @api.model
    def _default_usd_rate(self):
        # Para que el formulario muestre precios en pesos antes de guardar. Sin conexión: 0, y create() reintenta.
        try:
            return self._get_official_usd_rate()[0]
        except UserError:
            return 0.0

    @api.depends('quote_in_usd')
    def _compute_currency_id(self):
        super()._compute_currency_id()
        usd = self.env.ref('base.USD')
        for order in self.filtered('quote_in_usd'):
            order.currency_id = usd

    @api.model_create_multi
    def create(self, vals_list):
        pending = [vals for vals in vals_list if vals.get('usd_pricing', True) and not vals.get('usd_rate_date')]
        if pending:
            try:
                rate, date = self._get_official_usd_rate()
            except UserError:
                # Sin cotización solo se frena un presupuesto en pesos que no trae una propia.
                if any(not vals.get('usd_rate') and not vals.get('quote_in_usd') for vals in pending):
                    raise
                rate, date = 0.0, fields.Datetime.now()
            for vals in pending:
                # Una cotización que ya viene (cargada a mano o la que vio el usuario) se respeta.
                if not vals.get('usd_rate'):
                    vals['usd_rate'] = rate
                vals['usd_rate_date'] = date
        return super().create(vals_list)

    # -------------------------------------------------------------------------
    # API para el front (React) y botón del backoffice
    # -------------------------------------------------------------------------

    @api.model
    def get_usd_rate(self):
        """Cotización actual (para mostrar en un presupuesto nuevo antes de guardarlo)."""
        rate, date = self._get_official_usd_rate()
        return {'rate': rate, 'date': fields.Datetime.to_string(date)}

    def action_refresh_usd_rate(self):
        """Actualiza la cotización de los presupuestos en pesos no aprobados; recalcula sus precios.

        :return: {'updated': bool, 'rate', 'previous', 'date', 'error'} del primer presupuesto
        """
        result = {'updated': False, 'rate': False, 'previous': False, 'date': False, 'error': False}
        orders = self.filtered(lambda o: o.usd_pricing and not o.quote_in_usd and o.sale_status == 'quotation')
        if not orders:
            return result
        try:
            rate, date = self._get_official_usd_rate()
        except UserError as error:
            result['error'] = str(error)
            return result
        result.update(rate=rate, previous=orders[0].usd_rate, date=fields.Datetime.to_string(date))
        changed = orders.filtered(lambda o: o.usd_rate != rate)
        if changed:
            changed.write({'usd_rate': rate, 'usd_rate_date': date})
            result['updated'] = orders[0] in changed
        return result

    # -------------------------------------------------------------------------

    @api.model
    def _get_official_usd_rate(self):
        """Cotización oficial BNA venta, con caché de unos minutos.

        Si la API no responde se usa la última conocida; si nunca se obtuvo, error.
        """
        Param = self.env['ir.config_parameter'].sudo()
        cached = json.loads(Param.get_param(RATE_PARAM) or '{}')
        now = fields.Datetime.now()
        if cached and now - fields.Datetime.to_datetime(cached['checked']) < RATE_CACHE:
            return cached['rate'], fields.Datetime.to_datetime(cached['date'])
        try:
            rate, date = fetch_official_usd_rate()
        except Exception as error:  # red, API caída, respuesta rara
            _logger.warning("No se pudo obtener la cotización del dólar: %s", error)
            if cached:
                return cached['rate'], fields.Datetime.to_datetime(cached['date'])
            raise UserError(_("No se pudo obtener la cotización del dólar. Probá de nuevo en un rato "
                              "o cargala a mano en el presupuesto.")) from error
        Param.set_param(RATE_PARAM, json.dumps({
            'rate': rate, 'date': fields.Datetime.to_string(date), 'checked': fields.Datetime.to_string(now),
        }))
        return rate, date


class SaleOrderLine(models.Model):
    _inherit = 'sale.order.line'

    price_unit_usd = fields.Float(
        string="Precio unitario (USD)", digits='Product Price',
        compute='_compute_price_unit_usd', store=True, readonly=False, precompute=True,
        help="Se sugiere el Precio (USD) del ítem de inventario; se puede cambiar.",
    )

    @api.depends('product_id')
    def _compute_price_unit_usd(self):
        for line in self:
            line.price_unit_usd = line.product_id.inventory_price

    @api.depends('price_unit_usd', 'order_id.quote_in_usd', 'order_id.usd_rate')
    def _compute_price_unit(self):
        usd_lines = self.filtered(lambda line: line.order_id.usd_pricing and not line.display_type)
        super(SaleOrderLine, self - usd_lines)._compute_price_unit()
        for line in usd_lines:
            order = line.order_id
            # Aprobado (o ya facturado): el precio de las líneas existentes queda fijo.
            frozen = (order.sale_status and order.sale_status != 'quotation') or line.qty_invoiced > 0
            if frozen and not isinstance(line.id, models.NewId):
                continue
            if order.quote_in_usd:
                price = line.price_unit_usd
            else:
                price = order.currency_id.round(line.price_unit_usd * order.usd_rate)
            line = line.with_context(sale_write_from_compute=True)
            line.price_unit = price
            line.technical_price_unit = price
