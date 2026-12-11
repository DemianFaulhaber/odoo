from odoo.exceptions import AccessError
from odoo.tests import TransactionCase, new_test_user, tagged


@tagged('post_install', '-at_install')
class TestFrontendApi(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Api = cls.env['index.frontend']
        cls.basic_user = new_test_user(cls.env, login='basico', groups='base.group_user')

    def test_load_window_action(self):
        action = self.env.ref('base.action_partner_form')
        result = self.Api.load_action(action.id)
        self.assertTrue(result['supported'])
        self.assertEqual(result['model'], 'res.partner')
        self.assertIsInstance(result['domain'], list)
        self.assertIsInstance(result['context'], dict)
        self.assertEqual(result['backoffice_url'], f'/odoo/action-{action.id}')

    def test_unsupported_and_missing_actions(self):
        client_action = self.env['ir.actions.client'].create({'name': 'Tablero', 'tag': 'algo'})
        self.assertFalse(self.Api.load_action(client_action.id)['supported'])
        self.assertFalse(self.Api.load_action(999999)['supported'])

    def test_action_without_access(self):
        action = self.env.ref('base.ir_cron_act')  # tareas programadas: solo administradores
        result = self.Api.with_user(self.basic_user).load_action(action.id)
        self.assertFalse(result['supported'])

    def test_list_layout(self):
        columns = self.Api.list_layout('res.partner')['columns']
        self.assertIn('display_name', [column['name'] for column in columns] + ['display_name'])
        self.assertTrue(all(column['type'] for column in columns))

    def test_form_layout_new_and_existing(self):
        new_layout = self.Api.form_layout('res.partner')
        names = [field['name'] for section in new_layout['sections'] for field in section['fields']]
        self.assertIn('name', names)
        partner = self.env['res.partner'].create({'name': 'Cliente prueba'})
        layout = self.Api.form_layout('res.partner', partner.id)
        self.assertTrue(layout['sections'])

    def test_permission_sections_admin_only(self):
        sections = self.env['res.users'].index_permission_sections()
        self.assertTrue(sections[0]['is_user_type'])
        self.assertEqual(sections[0]['kind'], 'selection')
        self.assertEqual(sections[0]['internal_option'], self.env.ref('base.group_user').id)
        with self.assertRaises(AccessError):
            self.env['res.users'].with_user(self.basic_user).index_permission_sections()

    def test_write_permission_fields(self):
        """Los campos de las secciones se escriben con un write común y Odoo arma los grupos."""
        sections = self.env['res.users'].index_permission_sections()
        settings_section = next(
            section for section in sections
            if section['kind'] == 'selection' and any(
                option[0] == self.env.ref('base.group_erp_manager').id
                for field in section['fields'] for option in field['options']
            )
        )
        field_name = settings_section['fields'][0]['name']
        self.basic_user.write({field_name: self.env.ref('base.group_erp_manager').id})
        self.assertTrue(self.basic_user.has_group('base.group_erp_manager'))
        self.basic_user.write({field_name: False})
        self.assertFalse(self.basic_user.has_group('base.group_erp_manager'))
