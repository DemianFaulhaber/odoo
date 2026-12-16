import logging
import os

from odoo import api, fields, models
from odoo.tools import config

from .sale_order import STAGE_EDITABLE_FIELDS

_logger = logging.getLogger(__name__)

# documento -> (reporte, subcarpeta en sales_folder, nombre de archivo)
DOCUMENTS = {
    'quotation': ('sale.action_report_saleorder', 'presupuestos', lambda o: f'Presupuesto_{o.name}.pdf'),
    'order_note': ('sale_extension.order_note_pdf', 'ordenes', lambda o: f'Nota_de_pedido_{o.order_note_id or o.name}.pdf'),
}


def _write_file(path, content):
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(content)
        _logger.info("PDF guardado en %s", path)
    except OSError:
        _logger.exception("No se pudo guardar el PDF en %s", path)


class SaleOrder(models.Model):
    """Archiva automáticamente el PDF del presupuesto y de la nota de pedido.

    Generar un PDF tarda segundos (wkhtmltopdf), así que no se hace dentro del
    guardado: create() y write() marcan la venta como pendiente y disparan un cron que la
    procesa en segundo plano. El PDF se adjunta a la orden (reemplazando la
    versión anterior) y, si está configurado `sales_folder` en odoo.conf, se
    copia a disco después del commit.
    """
    _inherit = 'sale.order'

    pdf_archive_pending = fields.Char(copy=False, help="Documentos a archivar (técnico).")

    @api.model_create_multi
    def create(self, vals_list):
        # El presupuesto nace «Generado»: se archiva desde el principio.
        orders = super().create(vals_list)
        orders._queue_pdf_archive('quotation')
        return orders

    def write(self, vals):
        res = super().write(vals)
        # Cambió el estado o el contenido del presupuesto: se rehace el PDF.
        if 'quotation_status' in vals or any(name in vals for name in STAGE_EDITABLE_FIELDS['quotation']):
            self._queue_pdf_archive('quotation')
        if vals.get('order_note_state') == 'finished':
            self._queue_pdf_archive('order_note')
        return res

    def _queue_pdf_archive(self, document):
        for order in self:
            pending = set(filter(None, (order.pdf_archive_pending or '').split(',')))
            pending.add(document)
            order.pdf_archive_pending = ','.join(sorted(pending))
        self.env.ref('sale_extension.ir_cron_archive_sale_pdfs')._trigger()

    def _cron_archive_pdfs(self, limit=50, commit=False):
        # commit=True solo desde el cron: así una venta con error no frena a las demás.
        orders = self.search([('pdf_archive_pending', '!=', False)], limit=limit)
        for order in orders:
            for document in order.pdf_archive_pending.split(','):
                if document in DOCUMENTS:
                    order._archive_pdf(*DOCUMENTS[document][:2], DOCUMENTS[document][2](order))
            order.pdf_archive_pending = False
            if commit:
                self.env.cr.commit()
        if len(orders) == limit:
            self.env.ref('sale_extension.ir_cron_archive_sale_pdfs')._trigger()

    def action_save_quotation(self):
        for order in self:
            order._archive_pdf(*DOCUMENTS['quotation'][:2], DOCUMENTS['quotation'][2](order))
        return True

    def action_save_order_note(self):
        for order in self:
            order._archive_pdf(*DOCUMENTS['order_note'][:2], DOCUMENTS['order_note'][2](order))
        return True

    def _archive_pdf(self, report_ref, subfolder, filename):
        self.ensure_one()
        filename = filename.replace('/', '_')
        try:
            pdf, _report_type = self.env['ir.actions.report'].with_context(
                lang=self.partner_id.lang or self.env.lang,
            )._render_qweb_pdf(report_ref, self.ids)
        except Exception:
            # No frenamos el flujo por un PDF, pero queda en el log.
            _logger.exception("No se pudo generar el PDF %s de la venta %s", filename, self.name)
            return

        Attachment = self.env['ir.attachment']
        Attachment.search([
            ('res_model', '=', self._name),
            ('res_id', '=', self.id),
            ('name', '=', filename),
        ]).unlink()
        Attachment.create({
            'name': filename,
            'raw': pdf,
            'res_model': self._name,
            'res_id': self.id,
            'mimetype': 'application/pdf',
        })

        folder = config.get('sales_folder')
        if not folder:
            _logger.debug("sales_folder no configurado: %s solo queda como adjunto", filename)
            return
        path = os.path.join(folder, subfolder, filename)
        self.env.cr.postcommit.add(lambda: _write_file(path, pdf))
