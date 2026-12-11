from odoo.tests import BaseCase

from ..models.view_reader import build_expression_evaluator, field_names_in_view, read_form_layout, read_list_columns

FORM = """
<form>
    <header>
        <button name="action_confirm" string="Confirmar" type="object" class="btn-primary" invisible="state != 'draft'"/>
        <button name="action_cancel" string="Cancelar" type="object"/>
        <field name="state" widget="statusbar"/>
    </header>
    <sheet>
        <div class="oe_button_box" name="button_box"><button name="x" type="object"/></div>
        <field name="name"/>
        <group>
            <field name="partner_id" readonly="state != 'draft'"/>
            <field name="secret" invisible="1"/>
        </group>
        <group string="Fechas">
            <field name="date_order"/>
        </group>
        <notebook>
            <page string="Líneas">
                <field name="order_line"><list><field name="product_id"/></list></field>
            </page>
            <page string="Oculta" invisible="state == 'draft'">
                <field name="note"/>
            </page>
        </notebook>
    </sheet>
    <chatter/>
</form>
"""


class TestViewReader(BaseCase):

    def test_list_columns(self):
        arch = """<list><field name="name"/><field name="a" column_invisible="1"/>
                  <field name="b" optional="hide"/><field name="c" optional="show" string="Ce"/></list>"""
        self.assertEqual(
            [(column['name'], column['label']) for column in read_list_columns(arch)],
            [('name', None), ('c', 'Ce')],
        )

    def test_field_names_skip_subviews(self):
        self.assertEqual(
            field_names_in_view(FORM),
            ['state', 'name', 'partner_id', 'secret', 'date_order', 'order_line', 'note'],
        )

    def test_form_layout_draft(self):
        layout = read_form_layout(FORM, build_expression_evaluator({'state': 'draft'}))
        self.assertEqual([button['name'] for button in layout['buttons']], ['action_confirm', 'action_cancel'])
        self.assertTrue(layout['buttons'][0]['highlight'])
        self.assertEqual(
            [(section['title'], [field['name'] for field in section['fields']]) for section in layout['sections']],
            [(None, ['name', 'partner_id']), ('Fechas', ['date_order']), ('Líneas', ['order_line'])],
        )
        self.assertFalse(layout['sections'][0]['fields'][1]['readonly'])

    def test_form_layout_confirmed(self):
        layout = read_form_layout(FORM, build_expression_evaluator({'state': 'sale'}))
        self.assertEqual([button['name'] for button in layout['buttons']], ['action_cancel'])
        self.assertTrue(layout['sections'][0]['fields'][1]['readonly'])
        self.assertIn('Oculta', [section['title'] for section in layout['sections']])

    def test_bad_expression_is_false(self):
        is_true = build_expression_evaluator({})
        self.assertFalse(is_true("campo_que_no_existe == 3"))
        self.assertTrue(is_true("True"))
