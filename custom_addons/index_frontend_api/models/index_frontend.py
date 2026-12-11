"""Métodos que usa el frontend para mostrar cualquier pantalla de Odoo.

Se llaman por JSON-RPC (``/web/dataset/call_kw/index.frontend/<método>``) y corren
con los permisos del usuario logueado: si Odoo no le deja ver algo, acá tampoco.
"""
import datetime

from odoo import _, api, models
from odoo.tools.safe_eval import safe_eval

from .view_reader import build_expression_evaluator, field_names_in_view, read_form_layout, read_list_columns

# Metadatos de cada campo que necesita el frontend para dibujarlo.
FIELD_ATTRIBUTES = ['string', 'type', 'relation', 'selection', 'readonly', 'required', 'help']
SUPPORTED_VIEW_MODES = {'list', 'kanban'}


def json_safe(value):
    """Deja solo tipos que viajan por JSON (fechas y objetos raros pasan a texto)."""
    if isinstance(value, dict):
        return {str(key): json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_safe(item) for item in value]
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    return str(value)


class IndexFrontend(models.AbstractModel):
    _name = 'index.frontend'
    _description = 'API del frontend Index'

    # --- Acciones --------------------------------------------------------------------

    @api.model
    def load_action(self, action_id):
        """Una acción de menú, lista para usar desde el frontend.

        :return: dict con ``supported`` en False (y ``reason``) si el frontend no la puede
                 mostrar; en ese caso se ofrece abrirla en el backoffice con ``backoffice_url``.
        """
        action = self.env['ir.actions.actions'].sudo().browse(int(action_id)).exists()
        if not action:
            return {'supported': False, 'reason': _("La acción ya no existe.")}

        result = {
            'id': action.id,
            'name': action.name,
            'type': action.type,
            'backoffice_url': f'/odoo/action-{action.id}',
            'supported': False,
            'reason': _("Esta pantalla es propia de Odoo (tablero, configuración o asistente)."),
        }
        if action.type != 'ir.actions.act_window':
            return result

        window = self.env['ir.actions.act_window'].sudo().browse(action.id)
        view_modes = set((window.view_mode or '').split(','))
        model = self.env.get(window.res_model)
        if model is None or not view_modes & SUPPORTED_VIEW_MODES:
            return result
        if not model.has_access('read'):
            return {**result, 'reason': _("No tenés permiso para ver estos datos.")}

        eval_context = self._action_eval_context(window)
        view_ids = {view_type: view_id for view_id, view_type in window.views}
        return {
            **result,
            'supported': True,
            'reason': None,
            'model': window.res_model,
            'domain': json_safe(safe_eval(window.domain or '[]', eval_context)),
            'context': json_safe(safe_eval(window.context or '{}', eval_context)),
            'list_view_id': view_ids.get('list') or False,
            'form_view_id': view_ids.get('form') or False,
            'can_create': model.has_access('create'),
            'has_active_field': 'active' in model._fields,
        }

    def _action_eval_context(self, window):
        return {
            **window._get_eval_context(window),
            'context': dict(self.env.context),
            'active_id': False,
            'active_ids': [],
            'allowed_company_ids': self.env.companies.ids,
            'current_company_id': self.env.company.id,
            'context_today': datetime.date.today,
        }

    # --- Vistas ------------------------------------------------------------------------

    @api.model
    def list_layout(self, model_name, view_id=False):
        """Columnas de la vista lista, con el tipo de cada campo."""
        model = self.env[model_name]
        view = model.get_view(view_id or None, 'list')
        columns = read_list_columns(view['arch'])
        field_info = model.fields_get([column['name'] for column in columns], attributes=FIELD_ATTRIBUTES)
        return {
            'columns': [
                self._describe_field(column, field_info[column['name']])
                for column in columns
                if column['name'] in field_info
            ],
        }

    @api.model
    def form_layout(self, model_name, record_id=False, view_id=False):
        """Botones y secciones del formulario, con lo invisible/solo lectura ya resuelto para ese registro.

        Las reglas se evalúan con los valores guardados (o los por defecto, si es nuevo);
        si el usuario cambia algo, se recalculan al guardar.
        """
        model = self.env[model_name]
        view = model.get_view(view_id or None, 'form')
        names = [name for name in field_names_in_view(view['arch']) if name in model._fields]
        field_info = model.fields_get(names, attributes=FIELD_ATTRIBUTES)

        record_values = self._values_for_expressions(model, record_id, names)
        is_true = build_expression_evaluator(record_values, {
            'context': dict(self.env.context),
            'uid': self.env.uid,
            'id': record_id or False,
            'context_today': datetime.date.today,
        })
        layout = read_form_layout(view['arch'], is_true)
        sections = []
        for section in layout['sections']:
            fields_in_section = [
                self._describe_field(field, field_info[field['name']])
                for field in section['fields']
                if field['name'] in field_info
            ]
            if fields_in_section:
                sections.append({'title': section['title'], 'fields': fields_in_section})
        return {'buttons': layout['buttons'], 'sections': sections}

    @staticmethod
    def _describe_field(view_field, info):
        return {
            'name': view_field['name'],
            'label': view_field.get('label') or info.get('string'),
            'type': info['type'],
            'widget': view_field.get('widget'),
            'relation': info.get('relation'),
            'selection': info.get('selection') or [],
            'help': info.get('help'),
            'readonly': bool(info.get('readonly')) or view_field.get('readonly', False),
            'required': bool(info.get('required')) or view_field.get('required', False),
        }

    @staticmethod
    def _values_for_expressions(model, record_id, names):
        """Valores del registro como los ve el cliente web: many2one → id, x2many → lista de ids."""
        if record_id:
            values = model.browse(record_id).read(names)[0]
        else:
            values = {name: False for name in names} | model.default_get(names)
        return {
            name: value[0] if isinstance(value, tuple) else value
            for name, value in values.items()
        }
