from odoo import fields, models


class ProductTemplate(models.Model):
    _inherit = 'product.template'

    item_brand = fields.Char(string='Marca', help='Marca de este producto')
    item_model = fields.Char(string='Modelo', help='Modelo de este producto')
    item_category = fields.Char(string='Categoría', help='Categoría')
    item_delivery_lead = fields.Integer(
        string='Días de entrega',
        help='Tiempo estimado de entrega para este producto en días (si es 0 se usan 15).',
    )
    item_stock = fields.Integer(string='Stock', help='Stock de este producto')
    item_amount = fields.Integer(string='Cantidad a fabricar', help='Cantidad a fabricar')
    item_description = fields.Text(string='Descripción', help='Descripción del producto')

    def action_save_product(self):
        # El botón "Guardar" del form: al ser type="object" el cliente guarda el registro antes.
        return True
