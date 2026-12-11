from odoo import fields, models


class ResPartner(models.Model):
    _inherit = 'res.partner'

    company_type = fields.Selection(default='person')

    floor = fields.Char(string="Piso")
    apartment = fields.Char(string="Departamento")
    cuit = fields.Char(string="CUIT")

    delivery_street = fields.Char(string="Calle (entrega)")
    delivery_floor = fields.Char(string="Piso (entrega)")
    delivery_apartment = fields.Char(string="Departamento (entrega)")
    delivery_city = fields.Char(string="Ciudad (entrega)")
    delivery_state_id = fields.Many2one('res.country.state', string="Provincia (entrega)")
    delivery_zip = fields.Char(string="CP (entrega)")
    delivery_country_id = fields.Many2one('res.country', string="País (entrega)")
    delivery_cuit = fields.Char(string="CUIT (entrega)")

    def action_save_customer(self):
        # El botón "Guardar" del form: al ser type="object" el cliente guarda el registro antes.
        return True
