from unittest.mock import patch

from odoo import Command, fields
from odoo.exceptions import UserError, ValidationError
from odoo.tests import Form, TransactionCase, tagged


@tagged('post_install', '-at_install')
class TestSaleFlow(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.tax21 = cls._sale_tax(21)
        cls.tax105 = cls._sale_tax(10.5)
        cls.partner = cls.env['res.partner'].create({'name': 'Cliente test'})
        cls.product_a = cls.env['product.product'].create({'name': 'A', 'list_price': 100, 'taxes_id': [Command.clear()]})
        cls.product_b = cls.env['product.product'].create({
            'name': 'B', 'list_price': 250, 'taxes_id': [Command.clear()], 'item_delivery_lead': 7,
        })
        # Evita depender de wkhtmltopdf en los tests.
        patcher = patch.object(type(cls.env['ir.actions.report']), '_render_qweb_pdf', return_value=(b'%PDF-test', 'pdf'))
        cls.startClassPatcher(patcher)

    @classmethod
    def _sale_tax(cls, rate):
        Tax = cls.env['account.tax']
        return Tax.search([
            *Tax._check_company_domain(cls.env.company), ('type_tax_use', '=', 'sale'),
            ('amount_type', '=', 'percent'), ('amount', '=', rate), ('price_include', '=', False),
        ], order='sequence, id', limit=1) or Tax.create({
            'name': f'IVA {rate}% (test)', 'amount': rate, 'amount_type': 'percent', 'type_tax_use': 'sale',
        })

    def _order(self, **vals):
        return self.env['sale.order'].create({
            'partner_id': self.partner.id,
            'order_line': [
                Command.create({'product_id': self.product_a.id, 'product_uom_qty': 2}),
                Command.create({'product_id': self.product_b.id, 'product_uom_qty': 1}),
            ],
            **vals,
        })

    # --- Totales ------------------------------------------------------------

    def test_totals_match_native_tax_totals(self):
        order = self._order(discount=10, taxes=21)
        self.assertEqual(order.amount_untaxed_before_discount, 450)
        self.assertEqual(order.amount_discount, 45)
        self.assertEqual(order.amount_untaxed, 405)
        self.assertAlmostEqual(order.amount_tax, 85.05)
        self.assertAlmostEqual(order.amount_total, 490.05)
        # El PDF y el portal usan tax_totals: tiene que dar lo mismo que el form.
        self.assertAlmostEqual(order.tax_totals['total_amount_currency'], order.amount_total)
        self.assertEqual(order.order_line.tax_id, self.tax21)
        self.assertEqual(set(order.order_line.mapped('discount')), {10})

    def test_changing_global_discount_and_tax_updates_lines(self):
        order = self._order(discount=0, taxes=21)
        order.write({'discount': 5, 'taxes': 10.5})
        self.assertEqual(set(order.order_line.mapped('discount')), {5})
        self.assertEqual(order.order_line.tax_id, self.tax105)
        self.assertAlmostEqual(order.amount_total, 427.5 * 1.105, places=2)

    def test_zero_tax_means_no_tax(self):
        order = self._order(taxes=0)
        self.assertFalse(order.order_line.tax_id)
        self.assertEqual(order.amount_tax, 0)

    def test_unknown_tax_rate_is_rejected(self):
        with self.assertRaises(ValidationError):
            self._order(taxes=17)

    def test_form_onchange(self):
        with Form(self.env['sale.order']) as form:
            form.partner_id = self.partner
            with form.order_line.new() as line:
                line.product_id = self.product_a
                line.product_uom_qty = 3
            form.discount = 20
            form.taxes = 21
            self.assertEqual(form.amount_untaxed_before_discount, 300)
            self.assertEqual(form.amount_discount, 60)
            self.assertAlmostEqual(form.amount_total, 290.4)
        self.assertEqual(form.record.order_line.discount, 20)

    # --- Numeración ---------------------------------------------------------

    def test_order_numbering(self):
        o1, o2 = self._order(), self._order()
        yy = fields.Date.today().strftime('%y')
        n1 = int(o1.name.split('-')[0])
        self.assertEqual(o1.name, f'{n1}-{yy}')
        self.assertEqual(o2.name, f'{n1 + 1}-{yy}')

    def test_order_note_numbering(self):
        o1, o2 = self._order(), self._order()
        self.assertFalse(o1.order_note_id)
        o1.quotation_status = 'approved'
        o2.quotation_status = 'approved'
        prefix = fields.Date.today().strftime('%Y-%m-')
        self.assertTrue(o1.order_note_id.startswith(prefix))
        n1 = int(o1.order_note_id.split('-')[-1])
        self.assertEqual(o2.order_note_id, f'{prefix}{n1 + 1}')
        # Volver a presupuesto y re-aprobar no cambia el número
        o1.quotation_status = 'confirmed'
        o1.quotation_status = 'approved'
        self.assertEqual(o1.order_note_id, f'{prefix}{n1}')

    def test_order_note_assigned_even_when_skipping_stage(self):
        order = self._order()
        order.write({'quotation_status': 'approved', 'order_note_state': 'finished'})
        self.assertEqual(order.sale_status, 'remito')
        self.assertTrue(order.order_note_id)

    def test_copy_resets_workflow(self):
        order = self._order()
        order.quotation_status = 'approved'
        copy = order.copy()
        self.assertEqual(copy.sale_status, 'quotation')
        self.assertFalse(copy.order_note_id)
        self.assertNotEqual(copy.name, order.name)

    # --- Workflow y bloqueos --------------------------------------------------

    def test_status_flow(self):
        order = self._order()
        self.assertEqual(order.sale_status, 'quotation')
        order.quotation_status = 'approved'
        self.assertEqual(order.sale_status, 'sale_order')
        order.order_note_state = 'finished'
        self.assertEqual(order.sale_status, 'remito')
        order.remito_status = 'delivered'
        self.assertEqual(order.sale_status, 'bill')

    def test_quotation_fields_locked_after_approval(self):
        order = self._order()
        order.write({'discount': 5, 'quotation_status': 'approved'})  # mismo save: permitido
        with self.assertRaises(UserError):
            order.discount = 10
        with self.assertRaises(UserError):
            order.order_line[0].product_uom_qty = 99
        with self.assertRaises(UserError):
            order.order_line[0].unlink()
        with self.assertRaises(UserError):
            self.env['sale.order.line'].create({'order_id': order.id, 'product_id': self.product_a.id})
        # Campos de la etapa actual sí se editan
        order.buy_order = 'email'
        # Y se puede volver atrás
        order.quotation_status = 'confirmed'
        order.discount = 10

    def test_approve_and_edit_lines_in_same_save(self):
        order = self._order()
        order.write({
            'quotation_status': 'approved',
            'order_line': [Command.create({'product_id': self.product_a.id, 'product_uom_qty': 1})],
        })
        self.assertEqual(order.sale_status, 'sale_order')
        self.assertEqual(len(order.order_line), 3)

    def test_stage_rules_api(self):
        rules = self.env['sale.order'].get_stage_rules()
        self.assertIn('order_line', rules['quotation'])
        self.assertIn('remito_number', rules['remito'])

    def test_stage_fields_locked_outside_their_stage(self):
        order = self._order()
        with self.assertRaises(UserError):
            order.remito_number = 'R-1'
        order.write({'quotation_status': 'approved', 'order_note_state': 'finished'})
        order.remito_number = 'R-1'
        with self.assertRaises(UserError):
            order.buy_order = 'wpp'

    # --- Otros ----------------------------------------------------------------

    def test_delivery_date(self):
        order = self._order()
        today = fields.Date.context_today(order)
        self.assertEqual(order.delivery_date, fields.Date.add(today, days=15))  # A: sin lead -> 15 días
        order.delivery_date = today  # editable a mano
        self.assertEqual(order.delivery_date, today)

    def test_quotation_has_no_draft_status(self):
        self.assertEqual(self._order().quotation_status, 'confirmed')
        statuses = self.env['sale.order'].fields_get(['quotation_status'])['quotation_status']['selection']
        self.assertEqual([key for key, _label in statuses], ['confirmed', 'approved'])

    def test_validity_date(self):
        order = self._order(date_order='2026-03-25 12:00:00')
        self.assertEqual(order.validity_date, fields.Date.to_date('2026-04-04'))
        # Editable a mano, y otros cambios no lo pisan
        order.validity_date = '2026-05-01'
        order.discount = 5
        self.assertEqual(order.validity_date, fields.Date.to_date('2026-05-01'))
        # Al cambiar la fecha de cotización se vuelve a sugerir…
        order.date_order = '2026-04-01 12:00:00'
        self.assertEqual(order.validity_date, fields.Date.to_date('2026-04-11'))
        # …salvo que en el mismo guardado se indique otra
        order.write({'date_order': '2026-04-02 12:00:00', 'validity_date': '2026-04-30'})
        self.assertEqual(order.validity_date, fields.Date.to_date('2026-04-30'))
        # Confirmar pisa date_order, pero no mueve el vencimiento
        order.action_confirm()
        self.assertEqual(order.validity_date, fields.Date.to_date('2026-04-30'))
        # Se puede indicar al crear
        self.assertEqual(self._order(validity_date='2026-12-31').validity_date, fields.Date.to_date('2026-12-31'))

    def test_quotation_pdf_archived_on_create_and_edit(self):
        order = self._order()
        self.assertEqual(order.pdf_archive_pending, 'quotation')
        self.env['sale.order']._cron_archive_pdfs()
        self.assertFalse(order.pdf_archive_pending)
        order.discount = 5
        self.assertEqual(order.pdf_archive_pending, 'quotation')

    def test_pdf_archived_once_per_document(self):
        order = self._order()
        order.quotation_status = 'approved'
        order.order_note_state = 'finished'
        self.assertEqual(order.pdf_archive_pending, 'order_note,quotation')
        self.env['sale.order']._cron_archive_pdfs()
        self.assertFalse(order.pdf_archive_pending)
        attachments = self.env['ir.attachment'].search([('res_model', '=', 'sale.order'), ('res_id', '=', order.id)])
        self.assertEqual(sorted(attachments.mapped('name')), sorted([
            f'Presupuesto_{order.name}.pdf', f'Nota_de_pedido_{order.order_note_id}.pdf',
        ]))
