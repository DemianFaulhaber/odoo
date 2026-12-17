"""Importación de las planillas de Depósito (Stock productos terminados,
Semi elaborado y Stock Materia prima) al inventario de Odoo.

Se puede correr varias veces: cada fila se identifica con una clave estable
(tipo + nombre + medida/código/destino), así que re-importar actualiza en vez
de duplicar. El stock se ajusta con movimientos de inventario (queda historial).
"""
import base64
import io
import logging
import re
import unicodedata
from collections import Counter

from odoo import _, api, fields, models
from odoo.exceptions import UserError

_logger = logging.getLogger(__name__)

# Encabezados de cada planilla (normalizados) -> campo
COLUMNS = {
    'finished': {
        'producto': 'name', 'medida': 'measure', 'codigo': 'code', 'stock': 'qty',
        'min': 'min', 'max': 'max', 'en prod/pedidos': 'in_process',
    },
    'raw': {
        'descripcion': 'name', 'producto': 'used_for', 'proveedor': 'supplier', 'medida': 'uom',
        'stock actual': 'qty', 'stock min': 'min', 'stock max': 'max', 'tiempo de reposicion': 'lead_time',
    },
    'semi': {
        'para': 'used_for', 'insumo': 'name', 'unid med': 'uom', 'cant': 'qty',
        'min': 'min', 'max': 'max', 'en preoceso': 'in_process', 'en proceso': 'in_process',
    },
}
REQUIRED = {'finished': {'name', 'qty'}, 'raw': {'name', 'qty'}, 'semi': {'name', 'qty'}}
# Hojas a importar por tipo (None = todas). Las de "descontinuados" se archivan.
SHEETS = {'finished': None, 'raw': None, 'semi': {'stock'}}
UOMS = {
    'unidades': 'uom.product_uom_unit', 'unidad': 'uom.product_uom_unit', 'unid': 'uom.product_uom_unit',
    'metro': 'uom.product_uom_meter', 'metros': 'uom.product_uom_meter', 'mts': 'uom.product_uom_meter',
    'kilogramo': 'uom.product_uom_kgm', 'kilogramos': 'uom.product_uom_kgm', 'kg': 'uom.product_uom_kgm',
}
# Hoja oculta que identifica la planilla descargada desde la app.
TEMPLATE_SHEET = '_index'
NUMBER_RE = re.compile(r'^\s*(-?\d+(?:[.,]\d+)?)\s*(.*)$')


def normalize(text):
    text = unicodedata.normalize('NFKD', str(text or '')).encode('ascii', 'ignore').decode()
    return re.sub(r'\s+', ' ', text.replace('.', ' ').replace('°', '')).strip().lower()


def clean(text):
    return re.sub(r'\s+', ' ', str(text)).strip() if text not in (None, '') else ''


def parse_number(value):
    """Devuelve (número, resto). '330 (op 260518)' -> (330, 'op 260518'); '???' -> (None, '???')."""
    if value is None or value == '':
        return None, ''
    if isinstance(value, (int, float)):
        return float(value), ''
    match = NUMBER_RE.match(str(value))
    if not match:
        return None, clean(value)
    rest = clean(match.group(2)).strip('() ')
    return float(match.group(1).replace(',', '.')), rest


class ProductTemplate(models.Model):
    _inherit = 'product.template'

    @api.model
    def inventory_import_xlsx(self, kind, file_b64, dry_run=False):
        """Importa una planilla. Con dry_run=True devuelve el reporte sin guardar nada."""
        try:
            import openpyxl
        except ImportError:
            raise UserError(_("Falta la librería openpyxl en el servidor."))
        try:
            workbook = openpyxl.load_workbook(io.BytesIO(base64.b64decode(file_b64)), data_only=True, read_only=True)
        except Exception as error:
            raise UserError(_("No se pudo leer el archivo como Excel (.xlsx): %s", error))

        if TEMPLATE_SHEET in workbook.sheetnames:
            # Planilla descargada desde la app: trae los tres tipos (ver inventory_workbook.py).
            return self._inventory_import_template(workbook, dry_run)

        rows, warnings = self._inventory_parse_workbook(kind, workbook)
        if not rows:
            raise UserError(_("No se encontraron filas con los encabezados esperados para este tipo de inventario."))

        report = {'rows': len(rows), 'created': 0, 'updated': 0, 'adjusted': 0, 'linked': 0,
                  'warnings': warnings, 'dry_run': dry_run}
        self._inventory_run_import(lambda: self._inventory_apply_rows(kind, rows, report), dry_run)
        known = {row['key'] for row in rows}
        report['missing'] = self.with_context(active_test=False).search_count([
            ('inventory_kind', '=', kind), ('inventory_source_key', '!=', False),
            ('inventory_source_key', 'not in', list(known)),
        ])
        return report

    @api.model
    def _inventory_run_import(self, apply, dry_run):
        """Ejecuta `apply()`; con dry_run lo deshace al final (sirve de vista previa)."""
        class _DryRun(Exception):
            pass

        try:
            with self.env.cr.savepoint():
                apply()
                self.env.flush_all()
                if dry_run:
                    raise _DryRun()
        except _DryRun:
            self.env.invalidate_all()

    # -------------------------------------------------------------------------

    @api.model
    def _inventory_parse_workbook(self, kind, workbook):
        columns = COLUMNS[kind]
        rows, warnings = [], []
        for sheet in workbook.worksheets:
            sheet_key = normalize(sheet.title)
            if SHEETS[kind] is not None and sheet_key not in SHEETS[kind]:
                continue
            archived = 'descontinuad' in sheet_key
            header_map = None
            for index, values in enumerate(sheet.iter_rows(values_only=True), start=1):
                normalized = [normalize(v) for v in values]
                mapping = {i: columns[h] for i, h in enumerate(normalized) if h in columns}
                if REQUIRED[kind] <= set(mapping.values()):
                    header_map = mapping   # encabezado (o encabezado repetido dentro de la hoja)
                    continue
                if not header_map:
                    continue
                data = {field: values[i] if i < len(values) else None for i, field in header_map.items()}
                if not clean(data.get('name')):
                    continue
                row = self._inventory_parse_row(kind, data, f"{sheet.title}!{index}", warnings)
                row['active'] = not archived
                rows.append(row)

        # Clave estable; si se repite (misma descripción y medida) se numera por orden.
        seen = Counter()
        for row in rows:
            seen[row['base_key']] += 1
            row['key'] = row['base_key'] if seen[row['base_key']] == 1 else f"{row['base_key']}#{seen[row['base_key']]}"
        return rows, warnings

    @api.model
    def _inventory_parse_row(self, kind, data, where, warnings):
        def number(field, label):
            value, rest = parse_number(data.get(field))
            if rest and field != 'in_process':
                warnings.append({'row': where, 'message': self.env._("%(label)s «%(raw)s» no es un número claro: se tomó %(value)s",
                                                             label=label, raw=data.get(field), value=value if value is not None else 0)})
            return value, rest

        qty, _rest = number('qty', _("Stock"))
        minimum, _rest = number('min', _("Mínimo"))
        maximum, _rest = number('max', _("Máximo"))
        in_process, process_ref = number('in_process', _("En proceso"))
        row = {
            'where': where,
            'name': clean(data.get('name')),
            'code': clean(data.get('code')),
            'measure': clean(data.get('measure')),
            'used_for': clean(data.get('used_for')),
            'supplier': clean(data.get('supplier')),
            'lead_time': clean(data.get('lead_time')),
            'uom': normalize(data.get('uom')),
            'qty': qty or 0.0,
            'min': minimum or 0.0,
            'max': maximum or 0.0,
            'in_process': in_process or 0.0,
            'process_ref': process_ref,
        }
        if kind == 'finished':
            secondary = f"{row['measure']}|{row['code']}"
        elif kind == 'raw':
            secondary = f"{row['used_for']}|{row['supplier']}"
        else:
            secondary = row['used_for']
        row['base_key'] = f"{kind}|{normalize(row['name'])}|{normalize(secondary)}"
        return row

    @api.model
    def _inventory_apply_rows(self, kind, rows, report):
        Product = self.with_context(active_test=False)
        existing = {p.inventory_source_key: p for p in Product.search([('inventory_kind', '=', kind)]) if p.inventory_source_key}
        catalog = self._inventory_catalog_matches(rows) if kind == 'finished' else {}
        today = fields.Date.context_today(self)
        reason = _("Importación planilla %s", today.strftime('%d/%m/%Y'))

        targets, to_create = {}, []
        for row in rows:
            values = {
                'inventory_kind': kind,
                'inventory_source_key': row['key'],
                'inventory_measure': row['measure'] or False,
                'inventory_used_for': row['used_for'] or False,
                'inventory_supplier': row['supplier'] or False,
                'inventory_lead_time': row['lead_time'] or False,
                'stock_min': row['min'],
                'stock_max': max(row['max'], row['min']) if row['max'] else 0.0,
                'qty_in_process': row['in_process'],
                'process_ref': row['process_ref'] or False,
                'active': row['active'],
            }
            if row['max'] and row['max'] < row['min']:
                report['warnings'].append({'row': row['where'], 'message': _("Máximo menor que el mínimo: se igualó al mínimo.")})
            product = existing.get(row['key'])
            if product:
                product.write(values)
                report['updated'] += 1
            elif row['code'] and row['code'].lower() in catalog:
                # Producto que ya estaba en el catálogo de ventas (mismo código de modelo)
                product = catalog.pop(row['code'].lower())
                product.write({**values, 'default_code': product.default_code or row['code'], 'is_storable': True})
                report['linked'] += 1
            else:
                uom = self._inventory_uom(row, report)
                to_create.append((row, {
                    **self._inventory_defaults(kind), **values,
                    'name': row['name'], 'default_code': row['code'] or False,
                    'uom_id': uom.id, 'uom_po_id': uom.id,
                }))
                continue
            targets[product] = row['qty']
        if to_create:
            created = Product.create([vals for _row, vals in to_create])
            report['created'] = len(created)
            for (row, _vals), product in zip(to_create, created):
                targets[product] = row['qty']
        report['adjusted'] = len(self._inventory_apply_many(targets, reason))

    @api.model
    def _inventory_catalog_matches(self, rows):
        """Productos del catálogo de ventas (sin tipo de inventario) cuyo modelo coincide
        con el código de la planilla. Solo se vinculan coincidencias únicas de ambos lados."""
        sheet_codes = Counter(row['code'].lower() for row in rows if row['code'])
        catalog = self.search([('inventory_kind', '=', False), ('item_model', '!=', False)])
        by_code = {}
        for product in catalog:
            by_code.setdefault(product.item_model.strip().lower(), []).append(product)
        return {code: products[0] for code, products in by_code.items()
                if len(products) == 1 and sheet_codes.get(code) == 1}

    @api.model
    def _inventory_uom(self, row, report):
        xmlid = UOMS.get(row['uom'])
        if not xmlid:
            if row['uom']:
                report['warnings'].append({'row': row['where'], 'message': _("Unidad «%s» desconocida: se usó Unidades.", row['uom'])})
            xmlid = 'uom.product_uom_unit'
        return self.env.ref(xmlid)
