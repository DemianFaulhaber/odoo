"""Traduce el XML de las vistas de Odoo a dicts simples para el frontend.

No toca la base de datos: recibe el arch (texto) y una función que evalúa
expresiones, y devuelve estructuras planas. Así se puede leer y testear sola.
"""
from lxml import etree

from odoo.tools.safe_eval import safe_eval

TRUE_LITERALS = {'1', 'True', 'true'}
FALSE_LITERALS = {'0', 'False', 'false'}

# Partes del formulario que el frontend no muestra (chatter, botones inteligentes, widgets JS).
SKIPPED_TAGS = {'header', 'chatter', 'widget', 'button', 'templates', 'script'}
SKIPPED_DIV_CLASSES = ('oe_chatter', 'oe_button_box')


def build_expression_evaluator(record_values, extra_names=None):
    """Devuelve ``is_true(expresion)``, que evalúa atributos como invisible="state != 'draft'".

    Odoo evalúa esas expresiones en el navegador con los valores del registro; acá hacemos
    lo mismo en el servidor. Si una expresión no se puede evaluar, se toma como falsa
    (el campo se muestra y se puede editar; el servidor igual valida al guardar).
    """
    names = {**record_values, **(extra_names or {})}

    def is_true(expression):
        if not expression or expression in FALSE_LITERALS:
            return False
        if expression in TRUE_LITERALS:
            return True
        try:
            return bool(safe_eval(expression, dict(names)))
        except Exception:  # noqa: BLE001 - una expresión rara no debe romper la pantalla
            return False

    return is_true


def field_names_in_view(arch):
    """Todos los campos que nombra la vista en su primer nivel (sin entrar a sub-vistas de x2many)."""
    root = etree.fromstring(arch)
    names = []

    def walk(node):
        for child in node:
            if not isinstance(child.tag, str):
                continue
            if child.tag == 'field':
                names.append(child.get('name'))
                continue  # no entrar a <list>/<form> internos de un one2many
            walk(child)

    walk(root)
    return list(dict.fromkeys(names))


def read_list_columns(arch):
    """Columnas visibles de una vista lista: [{'name', 'label', 'widget'}]."""
    root = etree.fromstring(arch)
    columns = []
    for field_node in root.findall('field'):
        hidden = (
            field_node.get('column_invisible') in TRUE_LITERALS
            or field_node.get('invisible') in TRUE_LITERALS
            or field_node.get('optional') == 'hide'
        )
        if not hidden:
            columns.append({
                'name': field_node.get('name'),
                'label': field_node.get('string'),
                'widget': field_node.get('widget'),
            })
    return columns


def read_form_layout(arch, is_true):
    """Botones del encabezado y secciones de campos de una vista formulario.

    Cada <page> y cada <group string="..."> es una sección; el resto de los campos
    va a la sección principal (sin título). Lo invisible para este registro no se incluye.
    """
    root = etree.fromstring(arch)
    buttons = [
        {
            'name': button.get('name'),
            'label': button.get('string') or button.get('name'),
            'type': button.get('type', 'object'),
            'highlight': 'btn-primary' in (button.get('class') or ''),
            'confirm': button.get('confirm'),
        }
        for button in root.iterfind('.//header/button')
        if not is_true(button.get('invisible'))
    ]

    main_section = {'title': None, 'fields': []}
    sections = [main_section]

    def walk(node, section):
        for child in node:
            if not isinstance(child.tag, str) or child.tag in SKIPPED_TAGS:
                continue
            if child.tag == 'div' and any(css in (child.get('class') or '') for css in SKIPPED_DIV_CLASSES):
                continue
            if child.get('name') == 'button_box' or is_true(child.get('invisible')):
                continue
            if child.tag == 'field':
                section['fields'].append({
                    'name': child.get('name'),
                    'label': child.get('string'),
                    'widget': child.get('widget'),
                    'readonly': is_true(child.get('readonly')),
                    'required': is_true(child.get('required')),
                })
            elif child.tag == 'page' or (child.tag == 'group' and child.get('string')):
                new_section = {'title': child.get('string'), 'fields': []}
                sections.append(new_section)
                walk(child, new_section)
            else:
                walk(child, section)

    walk(root, main_section)
    return {'buttons': buttons, 'sections': [section for section in sections if section['fields']]}
