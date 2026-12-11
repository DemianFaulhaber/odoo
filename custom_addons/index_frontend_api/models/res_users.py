from odoo import _, api, models
from odoo.addons.base.models.res_users import name_boolean_group, name_selection_groups
from odoo.exceptions import AccessError


class ResUsers(models.Model):
    _inherit = 'res.users'

    @api.model
    def index_permission_sections(self):
        """Permisos agrupados por aplicación, como en la ficha de usuario de Odoo.

        Cada sección apunta a los campos "virtuales" que Odoo ya tiene en res.users
        (``sel_groups_…`` para elegir un nivel, ``in_group_…`` para casillas): el frontend
        los lee y escribe con read/write comunes, y Odoo se encarga de los grupos implícitos.

        :return: [{'title', 'kind': 'selection'|'boolean', 'is_user_type', 'fields': [{'name', 'label', 'options'}]}]
                 La sección de tipo de usuario trae además ``internal_option``: con otro tipo
                 (portal, público) los permisos de las aplicaciones no aplican.
        """
        if not self.env.user._is_admin():
            raise AccessError(_("Solo quien administra permisos puede ver esta sección."))

        hidden_categories = self.env['res.groups']._get_hidden_extra_categories()
        sections = []
        for category, kind, groups, _parent in self.env['res.groups'].get_groups_by_application():
            if category.xml_id in hidden_categories:
                continue
            if kind == 'selection':
                field_names = [name_selection_groups(groups.ids)]
            else:
                field_names = [name_boolean_group(group.id) for group in groups]
            info = self.fields_get(field_names, attributes=['string', 'selection'])
            is_user_type = category.xml_id == 'base.module_category_user_type'
            sections.append({
                'title': category.name or _("Otros"),
                'kind': kind,
                'is_user_type': is_user_type,
                'internal_option': self.env.ref('base.group_user').id if is_user_type else False,
                'fields': [
                    {
                        'name': name,
                        'label': info[name]['string'],
                        # Odoo agrega una opción vacía (False, ''): el frontend ya ofrece "Sin acceso".
                        'options': [option for option in info[name].get('selection', []) if option[0]],
                    }
                    for name in field_names if name in info
                ],
            })
        # El tipo de usuario (interno / portal / público) va primero, como en Odoo.
        sections.sort(key=lambda section: not section['is_user_type'])
        return sections
