"""Planilla Excel del inventario: se descarga con los datos actuales, se completa y se vuelve a importar.

Una hoja por tipo (productos terminados, semielaborados, materia prima), con filtros, columnas
que se calculan solas (estado, sugerido, valor) y validaciones. Cada fila lleva el ID del ítem:
al importar, las filas con ID actualizan ese ítem y las filas sin ID crean ítems nuevos.
Las imágenes no van en la planilla: se cargan desde la app.
"""
import base64
import io

from odoo import _, api, fields, models
from odoo.exceptions import UserError
from odoo.tools import float_compare

from .inventory_import import TEMPLATE_SHEET, UOMS, clean, normalize, parse_number
from .product_template import STOCK_STATES

SHEET_TITLES = {'finished': 'Productos terminados', 'semi': 'Semielaborados', 'raw': 'Materia prima'}
TABLE_NAMES = {'finished': 'Terminados', 'semi': 'Semielaborados', 'raw': 'MateriaPrima'}
HEADER_ROW = 3  # fila de encabezados (0 = primera); arriba van título, fecha y valor total

# Tipo de cada columna: id (no se edita), text, qty (puede ser negativo), number (>= 0), price, calc (fórmula)
COLUMN_KINDS = {
    'id': 'id', 'name': 'text', 'measure': 'text', 'code': 'text', 'used_for': 'text', 'supplier': 'text',
    'lead_time': 'text', 'uom': 'text', 'process_ref': 'text', 'qty': 'qty', 'min': 'number', 'max': 'number',
    'in_process': 'number', 'price': 'price', 'state': 'calc', 'suggested': 'calc', 'value': 'calc',
}
# Columnas de cada hoja: (clave, encabezado, ancho). Son las mismas que muestra la app.
SHEET_COLUMNS = {
    'finished': [
        ('id', 'ID', 7), ('name', 'Producto', 40), ('measure', 'Medida', 14), ('code', 'Código', 14),
        ('uom', 'Unidad', 11), ('price', 'Precio USD', 13), ('qty', 'Stock', 10), ('min', 'Mín', 9),
        ('max', 'Máx', 9), ('in_process', 'En proceso', 11), ('process_ref', 'Ref. proceso', 16),
        ('state', 'Estado', 14), ('suggested', 'Sugerido a completar', 20), ('value', 'Valor USD', 14),
    ],
    'semi': [
        ('id', 'ID', 7), ('used_for', 'Para', 26), ('name', 'Insumo', 34), ('uom', 'Unidad', 11),
        ('price', 'Precio USD', 13), ('qty', 'Stock', 10), ('min', 'Mín', 9), ('max', 'Máx', 9),
        ('in_process', 'En proceso', 11), ('process_ref', 'Ref. proceso', 16),
        ('state', 'Estado', 14), ('suggested', 'Sugerido a OP', 15), ('value', 'Valor USD', 14),
    ],
    'raw': [
        ('id', 'ID', 7), ('name', 'Descripción', 40), ('used_for', 'Se usa en', 20), ('supplier', 'Proveedor', 18),
        ('uom', 'Unidad', 11), ('price', 'Precio USD', 13), ('qty', 'Stock', 10), ('min', 'Mín', 9),
        ('max', 'Máx', 9), ('state', 'Estado', 14), ('suggested', 'Sugerido a comprar', 19),
        ('value', 'Valor USD', 14), ('lead_time', 'Tiempo de reposición', 20),
    ],
}
# Columna de la planilla -> campo de product.template (la unidad solo se usa al crear)
FIELDS = {
    'name': 'name', 'code': 'default_code', 'measure': 'inventory_measure', 'used_for': 'inventory_used_for',
    'supplier': 'inventory_supplier', 'lead_time': 'inventory_lead_time', 'price': 'inventory_price',
    'min': 'stock_min', 'max': 'stock_max', 'in_process': 'qty_in_process', 'process_ref': 'process_ref',
}
# Estados como los muestra la app: (texto, fondo, letra)
STATE_STYLES = [
    ('Sin stock', '#FDE2E1', '#9B1C1C'), ('Bajo mínimo', '#FDE2E1', '#9B1C1C'),
    ('Rango medio', '#FEF3C7', '#92400E'), ('Óptimo', '#DCFCE7', '#166534'),
    ('Excedente', '#DBEAFE', '#1E40AF'), ('Sin definir', '#F3F4F6', '#6B7280'),
]
HEADER_NOTES = {
    'id': "No lo cambies: identifica el ítem al importar. Para un ítem nuevo, dejalo vacío.",
    'uom': "Solo se usa al crear un ítem nuevo. En uno existente se ignora.",
    'price': "Precio unitario en dólares.",
    'qty': "Cantidad contada. Al importar, la diferencia queda como ajuste en el historial del ítem.",
    'state': "Se calcula solo con Stock, Mín y Máx. No se importa.",
    'suggested': "Cuánto reponer para llegar al máximo, descontando lo que está en proceso. No se importa.",
    'value': "Stock × Precio USD. No se importa.",
}
INSTRUCTIONS = [
    "Hay una hoja por tipo de inventario: Productos terminados, Semielaborados y Materia prima.",
    "Cada fila es un ítem. No cambies ni borres la columna ID: es la que identifica el ítem al importar.",
    "Para agregar un ítem, escribí en la primera fila libre debajo de la tabla y dejá el ID vacío.",
    "Columnas blancas: se editan. Columnas grises (Estado, Sugerido, Valor): se calculan solas y no se importan.",
    "Stock: poné la cantidad contada. Al importar, la diferencia queda como un ajuste en el historial del ítem.",
    "Precio USD: precio unitario en dólares.",
    "Unidad: solo se usa al crear un ítem. Para cambiarla en uno existente, pedíselo a quien administra Odoo.",
    "Borrar una fila de la planilla no borra el ítem del sistema.",
    "No cambies los nombres de las columnas ni de las hojas: el sistema las reconoce por el nombre.",
    "Las imágenes no van acá: se cargan desde la app (Inventario → Imágenes en lote).",
    "Para cargarla: app → Inventario → Importar planilla. Primero muestra una vista previa y no guarda nada hasta confirmar.",
]


class ProductTemplate(models.Model):
    _inherit = 'product.template'

    # -------------------------------------------------------------------------
    # Exportación
    # -------------------------------------------------------------------------

    @api.model
    def inventory_export_xlsx(self):
        """Planilla con todos los ítems activos. Devuelve {'filename', 'content' (base64)}."""
        import xlsxwriter

        now = fields.Datetime.context_timestamp(self, fields.Datetime.now())
        buffer = io.BytesIO()
        workbook = xlsxwriter.Workbook(buffer, {'in_memory': True})
        workbook.set_properties({'title': "Inventario Index", 'company': self.env.company.name})
        styles = self._inventory_workbook_styles(workbook)

        products = {kind: self.search([('inventory_kind', '=', kind)], order='inventory_used_for, name, id')
                    for kind in SHEET_TITLES}
        uoms = self._inventory_uom_choices(sum(products.values(), self.browse()))

        self._inventory_write_instructions(workbook, styles, now)
        for kind, records in products.items():
            self._inventory_write_sheet(workbook, styles, kind, records, uoms, now)
        marker = workbook.add_worksheet(TEMPLATE_SHEET)
        marker.write(0, 0, 'index-inventario-v1')
        marker.hide()
        workbook.close()
        return {
            'filename': f"Inventario Index {now:%Y-%m-%d}.xlsx",
            'content': base64.b64encode(buffer.getvalue()).decode(),
        }

    @api.model
    def _inventory_workbook_styles(self, workbook):
        calc = {'bg_color': '#F3F4F6', 'font_color': '#374151'}
        styles = {
            'title': workbook.add_format({'bold': True, 'font_size': 16, 'font_color': '#111827'}),
            'subtitle': workbook.add_format({'italic': True, 'font_color': '#6B7280'}),
            'label': workbook.add_format({'bold': True, 'align': 'right', 'font_color': '#374151'}),
            'total': workbook.add_format({'bold': True, 'num_format': '"US$" #,##0.00', 'font_size': 12}),
            'text': workbook.add_format({'text_wrap': False}),
            'id': workbook.add_format({'font_color': '#9CA3AF', 'align': 'center'}),
            'qty': workbook.add_format({'num_format': 'General'}),
            'number': workbook.add_format({'num_format': 'General'}),
            'price': workbook.add_format({'num_format': '"US$" #,##0.00'}),
            'state': workbook.add_format(calc),
            'suggested': workbook.add_format({**calc, 'bold': True}),
            'value': workbook.add_format({**calc, 'num_format': '"US$" #,##0.00'}),
            'negative': workbook.add_format({'font_color': '#B91C1C', 'bold': True}),
            'bullet': workbook.add_format({'text_wrap': True, 'valign': 'top'}),
            'bullet_mark': workbook.add_format({'bold': True, 'font_color': '#2563EB', 'align': 'right', 'valign': 'top'}),
            'section': workbook.add_format({'bold': True, 'font_size': 12, 'font_color': '#111827'}),
        }
        for text, background, color in STATE_STYLES:
            styles[text] = workbook.add_format({'bg_color': background, 'font_color': color, 'bold': True})
        return styles

    @api.model
    def _inventory_uom_choices(self, products):
        """Unidades para el desplegable: las que ya se usan y las que entiende el importador."""
        names = set(products.mapped('uom_id.name'))
        names.update(self.env.ref(xmlid).name for xmlid in set(UOMS.values()))
        return sorted(filter(None, names))

    @api.model
    def _inventory_write_instructions(self, workbook, styles, now):
        sheet = workbook.add_worksheet("Instrucciones")
        sheet.hide_gridlines(2)
        sheet.set_tab_color('#2563EB')
        sheet.set_column(0, 0, 4)
        sheet.set_column(1, 1, 110)
        sheet.write(0, 1, "Planilla de inventario · Index", styles['title'])
        sheet.write(1, 1, _("Datos al %s. Si después hubo movimientos de stock, descargá una nueva antes de cargar el recuento.",
                            now.strftime('%d/%m/%Y %H:%M')), styles['subtitle'])
        row = 3
        for text in INSTRUCTIONS:
            sheet.write(row, 0, '•', styles['bullet_mark'])
            sheet.write(row, 1, text, styles['bullet'])
            row += 1
        row += 1
        sheet.write(row, 1, "Estados de stock", styles['section'])
        explanations = {
            'Sin stock': "stock en cero o negativo",
            'Bajo mínimo': "stock menor que el mínimo",
            'Rango medio': "entre el mínimo y la mitad del camino al máximo",
            'Óptimo': "hasta el máximo",
            'Excedente': "más que el máximo",
            'Sin definir': "no tiene mínimo cargado",
        }
        for text, _background, _color in STATE_STYLES:
            row += 1
            sheet.write_rich_string(row, 1, styles[text], f" {text} ", f"  {explanations[text]}")

    @api.model
    def _inventory_write_sheet(self, workbook, styles, kind, products, uoms, now):
        columns = SHEET_COLUMNS[kind]
        keys = [key for key, _header, _width in columns]
        header = {key: title for key, title, _width in columns}
        col = {key: index for index, key in enumerate(keys)}
        # Celda de la misma fila de la tabla. La forma larga (sin "@") la entienden Excel y LibreOffice.
        ref = lambda key: f"{TABLE_NAMES[kind]}[[#This Row],[{header[key]}]]"

        sheet = workbook.add_worksheet(SHEET_TITLES[kind])
        sheet.set_tab_color({'finished': '#16A34A', 'semi': '#D97706', 'raw': '#7C3AED'}[kind])
        sheet.write(0, 0, f"Inventario · {SHEET_TITLES[kind]}", styles['title'])
        sheet.write(1, 0, _("Datos al %(date)s · %(count)s ítems · Las columnas grises se calculan solas.",
                            date=now.strftime('%d/%m/%Y %H:%M'), count=len(products)), styles['subtitle'])
        sheet.write(2, col['value'] - 1, "Valor total (según filtros):", styles['label'])

        products.fetch(['uom_id', 'name', 'default_code', *FIELDS.values()])
        data = []
        for product in products:
            row = product._inventory_row()
            values = []
            for key in keys:
                value = row.get(key)
                if COLUMN_KINDS[key] == 'calc' or value in ('', None):
                    value = None
                elif key in ('min', 'max', 'in_process') and not value:
                    value = None  # cero = vacío, como en la app
                values.append(value)
            data.append(values)

        # Estado y sugerido: las mismas reglas que compute_stock_state / compute_suggested.
        stock, minimum, maximum = ref('qty'), ref('min'), ref('max')
        state_formula = (
            f'=IF({minimum}<=0,"Sin definir",IF({stock}<=0,"Sin stock",IF({stock}<{minimum},"Bajo mínimo",'
            f'IF(AND({maximum}>0,{stock}<({minimum}+{maximum})/2),"Rango medio",'
            f'IF(AND({maximum}>0,{stock}>{maximum}),"Excedente","Óptimo")))))'
        )
        in_process = f"-{ref('in_process')}" if 'in_process' in col else ''
        formulas = {
            'state': state_formula,
            'suggested': (f'=IF(OR({ref("state")}="Sin stock",{ref("state")}="Bajo mínimo"),'
                          f'MAX(0,IF({maximum}>0,{maximum},{minimum})-MAX({stock},0){in_process}),0)'),
            'value': f"=MAX({stock},0)*{ref('price')}",
        }
        first, last = HEADER_ROW + 1, HEADER_ROW + max(len(data), 1)
        sheet.add_table(HEADER_ROW, 0, last, len(keys) - 1, {
            'name': TABLE_NAMES[kind],
            'style': 'Table Style Medium 2',
            'data': data,
            'columns': [{
                'header': header[key],
                'format': styles.get(key) or styles[COLUMN_KINDS[key]],
                **({'formula': formulas[key]} if key in formulas else {}),
            } for key in keys],
        })

        # Valor ya calculado en cada fórmula: LibreOffice no recalcula al abrir y mostraría ceros.
        state_labels = dict(STOCK_STATES)
        for index, product in enumerate(products):
            cached = {
                'state': state_labels[product.stock_state],
                'suggested': product.stock_suggested,
                'value': max(product.qty_available, 0.0) * product.inventory_price,
            }
            for key, value in cached.items():
                sheet.write_formula(first + index, col[key], formulas[key], styles[key], value)
        total = sum(max(p.qty_available, 0.0) * p.inventory_price for p in products)
        sheet.write_formula(2, col['value'], f"=SUBTOTAL(109,{TABLE_NAMES[kind]}[{header['value']}])", styles['total'], total)

        for key, _title, width in columns:
            sheet.set_column(col[key], col[key], width)
        for key, note in HEADER_NOTES.items():
            if key in col:
                sheet.write_comment(HEADER_ROW, col[key], note, {'x_scale': 1.6, 'y_scale': 0.8})

        # Validaciones y colores hasta bastante abajo, para las filas que se agreguen.
        end = last + 1000
        for key in ('price', 'min', 'max', 'in_process'):
            if key in col:
                sheet.data_validation(first, col[key], end, col[key], {
                    'validate': 'decimal', 'criteria': '>=', 'minimum': 0,
                    'error_title': header[key], 'error_message': "Tiene que ser un número mayor o igual a cero.",
                })
        sheet.data_validation(first, col['qty'], end, col['qty'], {
            'validate': 'decimal', 'criteria': 'between', 'minimum': -1e12, 'maximum': 1e12,
            'error_title': "Stock", 'error_message': "Tiene que ser un número (puede ser negativo).",
        })
        sheet.data_validation(first, col['uom'], end, col['uom'], {
            'validate': 'list', 'source': uoms, 'error_type': 'warning',
            'error_message': "Unidad desconocida: si no la reconoce, se va a usar Unidades.",
        })
        for text, _background, _color in STATE_STYLES:
            sheet.conditional_format(first, col['state'], end, col['state'], {
                'type': 'cell', 'criteria': '==', 'value': f'"{text}"', 'format': styles[text],
            })
        sheet.conditional_format(first, col['qty'], end, col['qty'], {
            'type': 'cell', 'criteria': '<', 'value': 0, 'format': styles['negative'],
        })

        name_col = col['name']
        sheet.freeze_panes(HEADER_ROW + 1, name_col + 1)
        sheet.set_row(HEADER_ROW, 30)
        sheet.set_landscape()
        sheet.set_paper(9)  # A4
        sheet.fit_to_pages(1, 0)
        sheet.repeat_rows(HEADER_ROW)

    # -------------------------------------------------------------------------
    # Importación
    # -------------------------------------------------------------------------

    @api.model
    def _inventory_import_template(self, workbook, dry_run):
        rows, warnings = self._inventory_parse_template(workbook)
        if not rows:
            raise UserError(_("La planilla no tiene ítems para importar."))
        report = {'rows': len(rows), 'created': 0, 'updated': 0, 'adjusted': 0, 'linked': 0,
                  'warnings': warnings, 'dry_run': dry_run}
        self._inventory_run_import(lambda: self._inventory_apply_template(rows, report), dry_run)
        kinds = {row['kind'] for row in rows}
        report['missing'] = self.search_count([
            ('inventory_kind', 'in', list(kinds)), ('id', 'not in', [row['id'] for row in rows if row['id']]),
        ])
        return report

    @api.model
    def _inventory_parse_template(self, workbook):
        kinds = {normalize(title): kind for kind, title in SHEET_TITLES.items()}
        rows, warnings = [], []
        for sheet in workbook.worksheets:
            kind = kinds.get(normalize(sheet.title))
            if not kind:
                continue
            headers = {normalize(title): key for key, title, _width in SHEET_COLUMNS[kind]
                       if COLUMN_KINDS[key] != 'calc'}
            header_map = None
            for index, values in enumerate(sheet.iter_rows(values_only=True), start=1):
                if header_map is None:
                    mapping = {i: headers[normalize(v)] for i, v in enumerate(values) if normalize(v) in headers}
                    if {'id', 'name'} <= set(mapping.values()):
                        header_map = mapping
                    continue
                data = {key: values[i] if i < len(values) else None for i, key in header_map.items()}
                if all(value in (None, '') for value in data.values()):
                    continue
                where = f"{sheet.title}!{index}"
                if not clean(data.get('name')):
                    warnings.append({'row': where, 'message': _("Fila sin nombre: se ignoró.")})
                    continue
                rows.append(self._inventory_parse_template_row(kind, data, where, warnings))
            if header_map is None:
                warnings.append({'row': sheet.title, 'message': _("No se encontraron los encabezados: se ignoró la hoja.")})
        return rows, warnings

    @api.model
    def _inventory_parse_template_row(self, kind, data, where, warnings):
        row = {'kind': kind, 'where': where, 'id': None, 'qty': None, 'uom': clean(data.get('uom')), 'values': {}}
        raw_id, _rest = parse_number(data.get('id'))
        if raw_id is not None:
            row['id'] = int(raw_id)
        elif clean(data.get('id')):
            warnings.append({'row': where, 'message': _("ID «%s» no es un número: se toma como ítem nuevo.", data['id'])})

        for key, value in data.items():
            kind_of_column = COLUMN_KINDS[key]
            if kind_of_column == 'text' and key in FIELDS:
                row['values'][FIELDS[key]] = clean(value) or False
            elif kind_of_column in ('qty', 'number', 'price'):
                number, rest = parse_number(value)
                if number is None and rest:
                    warnings.append({'row': where, 'message': _("%(column)s «%(value)s» no es un número: no se modificó.",
                                                                column=key, value=value)})
                    continue
                if key == 'qty':
                    row['qty'] = number  # vacío = no se toca el stock
                elif number is not None and number < 0:
                    warnings.append({'row': where, 'message': _("%s negativo: no se modificó.", key)})
                else:
                    row['values'][FIELDS[key]] = number or 0.0

        values = row['values']
        if values.get('stock_max') and values['stock_max'] < values.get('stock_min', 0.0):
            warnings.append({'row': where, 'message': _("Máximo menor que el mínimo: se igualó al mínimo.")})
            values['stock_max'] = values['stock_min']
        return row

    @api.model
    def _inventory_apply_template(self, rows, report):
        ids = [row['id'] for row in rows if row['id']]
        existing = {product.id: product for product in self.with_context(active_test=False).search([
            ('id', 'in', ids), ('inventory_kind', '!=', False),
        ])}
        reason = _("Importación planilla Index %s", fields.Date.context_today(self).strftime('%d/%m/%Y'))
        targets, to_create, seen = {}, [], set()
        for row in rows:
            values = {**row['values'], 'inventory_kind': row['kind']}
            if not row['id']:
                uom = self._inventory_template_uom(row, report)
                to_create.append((row, {**self._inventory_defaults(row['kind']), **values,
                                        'uom_id': uom.id, 'uom_po_id': uom.id}))
                continue
            product = existing.get(row['id'])
            if not product:
                report['warnings'].append({'row': row['where'], 'message': _("No existe un ítem con ID %s: se ignoró la fila.", row['id'])})
                continue
            if product.id in seen:
                report['warnings'].append({'row': row['where'], 'message': _("El ID %s está repetido: se ignoró esta fila.", row['id'])})
                continue
            seen.add(product.id)
            changes = {name: value for name, value in values.items() if self._inventory_differs(product, name, value)}
            if changes:
                product.write(changes)
                report['updated'] += 1
            if row['qty'] is not None:
                targets[product] = row['qty']
        if to_create:
            created = self.create([values for _row, values in to_create])
            report['created'] = len(created)
            for (row, _values), product in zip(to_create, created):
                targets[product] = row['qty'] or 0.0
        report['adjusted'] = len(self._inventory_apply_many(targets, reason))

    @api.model
    def _inventory_differs(self, product, name, value):
        current = product[name]
        if isinstance(value, float):
            return float_compare(current or 0.0, value, precision_digits=6) != 0
        return (current or False) != (value or False)

    @api.model
    def _inventory_template_uom(self, row, report):
        if not row['uom']:
            return self.env.ref('uom.product_uom_unit')
        xmlid = UOMS.get(normalize(row['uom']))
        uom = self.env.ref(xmlid) if xmlid else self.env['uom.uom'].search([('name', '=ilike', row['uom'])], limit=1)
        if not uom:
            report['warnings'].append({'row': row['where'], 'message': _("Unidad «%s» desconocida: se usó Unidades.", row['uom'])})
            uom = self.env.ref('uom.product_uom_unit')
        return uom
