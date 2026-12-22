from odoo import api, models

# Index trabaja siempre con fechas dd/mm/aaaa, sea cual sea el idioma del usuario o del cliente
# (el formato sale del idioma: un usuario o un cliente en inglés veía mm/dd/aaaa en pantallas y PDFs).
DATE_FORMAT = '%d/%m/%Y'


class ResLang(models.Model):
    _inherit = 'res.lang'

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            vals['date_format'] = DATE_FORMAT
        return super().create(vals_list)

    def write(self, vals):
        if 'date_format' in vals:
            vals = dict(vals, date_format=DATE_FORMAT)
        return super().write(vals)

    @api.model
    def _index_force_date_format(self):
        """Se llama en cada instalación/actualización del módulo (data/res_lang.xml)."""
        langs = self.with_context(active_test=False).search([('date_format', '!=', DATE_FORMAT)])
        langs.write({'date_format': DATE_FORMAT})
