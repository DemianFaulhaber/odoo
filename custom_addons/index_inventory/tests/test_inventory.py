import base64
import io

from PIL import Image

from odoo.exceptions import UserError
from odoo.tests import TransactionCase, tagged

from ..models.product_template import compute_stock_state, compute_suggested


def xlsx(sheets):
    """Arma un .xlsx en memoria: {nombre_hoja: [filas]} -> base64."""
    import openpyxl
    workbook = openpyxl.Workbook()
    workbook.remove(workbook.active)
    for title, rows in sheets.items():
        sheet = workbook.create_sheet(title)
        for row in rows:
            sheet.append(row)
    buffer = io.BytesIO()
    workbook.save(buffer)
    return base64.b64encode(buffer.getvalue()).decode()


@tagged('post_install', '-at_install')
class TestInventory(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.Product = cls.env['product.template']
        # Aislamiento: si la base ya tiene inventario importado (ej. las planillas reales),
        # los tests no lo ven. Es una transacción: se deshace al terminar.
        cls.Product.with_context(active_test=False).search([('inventory_kind', '!=', False)]).write({
            'inventory_kind': False, 'inventory_source_key': False,
        })

    def test_stock_state_rules(self):
        self.assertEqual(compute_stock_state(10, 0, 0), 'undefined')
        self.assertEqual(compute_stock_state(0, 5, 10), 'out')
        self.assertEqual(compute_stock_state(-3, 5, 10), 'out')
        self.assertEqual(compute_stock_state(4, 5, 10), 'low')
        self.assertEqual(compute_stock_state(6, 5, 10), 'mid')
        self.assertEqual(compute_stock_state(8, 5, 10), 'ok')
        self.assertEqual(compute_stock_state(11, 5, 10), 'excess')
        self.assertEqual(compute_stock_state(6, 5, 0), 'ok')  # sin máximo

    def test_suggested_discounts_in_process(self):
        # Unión doble 1/2": stock 15, mín 100, máx 400, 330 en producción
        self.assertEqual(compute_suggested('low', 15, 100, 400, 330), 55)
        self.assertEqual(compute_suggested('low', 15, 100, 400, 0), 385)
        self.assertEqual(compute_suggested('out', -964, 200, 1500, 0), 1500)  # stock negativo cuenta como 0
        self.assertEqual(compute_suggested('low', 3, 10, 0, 0), 7)            # sin máximo: hasta el mínimo
        self.assertEqual(compute_suggested('ok', 50, 10, 100, 0), 0)

    def test_create_adjust_and_history(self):
        row = self.Product.inventory_create('raw', {'name': 'Tuerca M3 inox', 'stock_min': 100, 'stock_max': 500})
        product = self.Product.browse(row['id'])
        self.assertTrue(product.is_storable)
        self.assertEqual(row['state'], 'out')
        self.assertEqual(row['suggested'], 500)

        row = product.inventory_set_quantity(120, 'Recuento mensual')
        self.assertEqual(row['qty'], 120)
        self.assertEqual(row['state'], 'mid')  # 120 < (100 + 500) / 2
        row = product.inventory_add_quantity(-20)
        self.assertEqual(row['qty'], 100)
        row = product.inventory_add_quantity(250, 'OC 123')
        self.assertEqual(row['qty'], 350)
        self.assertEqual(row['state'], 'ok')

        history = product.inventory_history()
        self.assertEqual([h['qty'] for h in history], [250, -20, 120])
        self.assertEqual(history[0]['reason'], 'OC 123')
        self.assertEqual(history[2]['reason'], 'Recuento mensual')

    def test_negative_stock_allowed(self):
        row = self.Product.inventory_create('raw', {'name': 'Tornillo', 'stock_min': 200, 'stock_max': 1500})
        row = self.Product.browse(row['id']).inventory_set_quantity(-964)
        self.assertEqual(row['qty'], -964)
        self.assertEqual(row['state'], 'out')

    def test_update_whitelist(self):
        row = self.Product.inventory_create('semi', {'name': 'Capuchón'})
        product = self.Product.browse(row['id'])
        product.inventory_update({'stock_min': 10, 'qty_in_process': 5, 'process_ref': 'OP 1'})
        self.assertEqual(product.stock_min, 10)
        with self.assertRaises(UserError):
            product.inventory_update({'list_price': 1})
        with self.assertRaises(UserError):
            product.inventory_update({'stock_min': 20, 'stock_max': 10})

    def test_image(self):
        def png(color):
            buffer = io.BytesIO()
            Image.new('RGB', (300, 200), color).save(buffer, 'PNG')
            return base64.b64encode(buffer.getvalue()).decode()

        row = self.Product.inventory_create('raw', {'name': 'Con foto'})
        self.assertEqual(row['image'], '')
        product = self.Product.browse(row['id'])

        first = product.inventory_update({'image_1920': png('red')})['image']
        self.assertTrue(first)
        self.assertTrue(product.image_128)  # miniatura para la tabla
        second = product.inventory_update({'image_1920': png('blue')})['image']
        self.assertNotIn(second, ('', first))  # cambia la versión: el navegador no muestra la vieja

        overview = {r['id']: r for r in self.Product.inventory_overview('raw')}
        self.assertEqual(overview[product.id]['image'], second)

        self.assertEqual(product.inventory_update({'image_1920': False})['image'], '')
        self.assertFalse(product.image_128)
        with self.assertRaises(UserError):
            product.inventory_update({'image_1920': base64.b64encode(b'no es una imagen').decode()})

    def test_price(self):
        row = self.Product.inventory_create('raw', {'name': 'Con precio', 'inventory_price': 2.5})
        self.assertEqual(row['price'], 2.5)
        row = self.Product.browse(row['id']).inventory_update({'inventory_price': 3})
        self.assertEqual(row['price'], 3)

    # --- Planilla de la app ---------------------------------------------------

    def _export(self):
        import openpyxl
        content = self.Product.inventory_export_xlsx()['content']
        return openpyxl.load_workbook(io.BytesIO(base64.b64decode(content)))

    @staticmethod
    def _save(workbook):
        buffer = io.BytesIO()
        workbook.save(buffer)
        return base64.b64encode(buffer.getvalue()).decode()

    @staticmethod
    def _find(sheet, header, value):
        """(fila, {encabezado: columna}) de la fila cuyo `header` vale `value`."""
        rows = list(sheet.iter_rows())
        header_index = next(i for i, row in enumerate(rows) if [c.value for c in row][:1] == ['ID'])
        columns = {cell.value: cell.column for cell in rows[header_index]}
        for row in rows[header_index + 1:]:
            if row[columns[header] - 1].value == value:
                return row[0].row, columns
        return None, columns

    def test_template_roundtrip(self):
        finished = self.Product.browse(self.Product.inventory_create('finished', {
            'name': 'Unión doble', 'inventory_measure': '1/2"', 'default_code': 'UD1', 'inventory_price': 1,
            'stock_min': 10, 'stock_max': 40,
        })['id'])
        finished.inventory_set_quantity(5)
        raw = self.Product.browse(self.Product.inventory_create('raw', {'name': 'Tuerca', 'inventory_supplier': 'Dinox'})['id'])

        workbook = self._export()
        self.assertEqual(workbook.sheetnames, ['Instrucciones', 'Productos terminados', 'Semielaborados', 'Materia prima', '_index'])
        sheet = workbook['Productos terminados']
        row, columns = self._find(sheet, 'ID', finished.id)
        self.assertEqual(sheet.cell(row, columns['Producto']).value, 'Unión doble')
        self.assertEqual(sheet.cell(row, columns['Stock']).value, 5)
        self.assertTrue(str(sheet.cell(row, columns['Estado']).value).startswith('=IF('))  # fórmula

        # Sin cambios: no modifica nada
        report = self.Product.inventory_import_xlsx('finished', self._save(workbook), dry_run=True)
        self.assertEqual((report['created'], report['updated'], report['adjusted']), (0, 0, 0))
        self.assertFalse(report['warnings'])

        # Cambios: precio, stock, un ítem nuevo y un ID inexistente
        sheet.cell(row, columns['Precio USD']).value = 7.5
        sheet.cell(row, columns['Stock']).value = 12
        new_row = sheet.max_row + 1
        sheet.cell(new_row, columns['Producto']).value = 'Niple nuevo'
        sheet.cell(new_row, columns['Unidad']).value = 'kg'
        sheet.cell(new_row, columns['Stock']).value = 3
        sheet.cell(new_row, columns['Precio USD']).value = 2
        sheet.cell(new_row + 1, columns['ID']).value = 999999999
        sheet.cell(new_row + 1, columns['Producto']).value = 'No existe'
        raw_sheet = workbook['Materia prima']
        raw_row, raw_columns = self._find(raw_sheet, 'ID', raw.id)
        raw_sheet.cell(raw_row, raw_columns['Proveedor']).value = 'Acero FB'
        file = self._save(workbook)

        preview = self.Product.inventory_import_xlsx('finished', file, dry_run=True)
        self.assertEqual((preview['created'], preview['updated'], preview['adjusted']), (1, 2, 2))
        self.assertEqual(finished.inventory_price, 1)  # la vista previa no guarda

        report = self.Product.inventory_import_xlsx('finished', file)
        self.assertEqual((report['created'], report['updated'], report['adjusted']), (1, 2, 2))
        self.assertEqual([w['message'] for w in report['warnings']], [f"No existe un ítem con ID 999999999: se ignoró la fila."])
        self.assertEqual((finished.inventory_price, finished.qty_available), (7.5, 12))
        self.assertEqual(raw.inventory_supplier, 'Acero FB')
        new = self.Product.search([('name', '=', 'Niple nuevo'), ('inventory_kind', '=', 'finished')])
        self.assertEqual((new.qty_available, new.inventory_price, new.uom_id), (3, 2, self.env.ref('uom.product_uom_kgm')))
        self.assertIn('Importación planilla Index', finished.inventory_history()[0]['reason'])

        # Re-exportar y volver a importar: nada que cambiar
        again = self.Product.inventory_import_xlsx('finished', self._save(self._export()))
        self.assertEqual((again['created'], again['updated'], again['adjusted']), (0, 0, 0))

    def test_template_bad_values(self):
        product = self.Product.browse(self.Product.inventory_create('semi', {
            'name': 'Capuchón', 'inventory_used_for': 'Flexible', 'stock_min': 5, 'stock_max': 10, 'inventory_price': 1,
        })['id'])
        workbook = self._export()
        sheet = workbook['Semielaborados']
        row, columns = self._find(sheet, 'ID', product.id)
        sheet.cell(row, columns['Precio USD']).value = 'caro'   # no es número: no se toca
        sheet.cell(row, columns['Mín']).value = 50               # mayor que el máximo: máximo = mínimo
        sheet.cell(row, columns['Stock']).value = None           # vacío: no se ajusta el stock
        sheet.cell(row + 1, columns['ID']).value = product.id    # ID repetido
        sheet.cell(row + 1, columns['Insumo']).value = 'Copia'
        report = self.Product.inventory_import_xlsx('semi', self._save(workbook))
        self.assertEqual(len(report['warnings']), 3)
        self.assertEqual((product.inventory_price, product.stock_min, product.stock_max, product.name), (1, 50, 50, 'Capuchón'))
        self.assertEqual(report['adjusted'], 0)

    def test_overview(self):
        self.Product.inventory_create('finished', {'name': 'Unión doble', 'inventory_measure': '1/2"'})
        rows = self.Product.inventory_overview('finished')
        self.assertIn('Unión doble', [r['name'] for r in rows])
        self.assertFalse([r for r in self.Product.inventory_overview('raw') if r['name'] == 'Unión doble'])
        with self.assertRaises(UserError):
            self.Product.inventory_overview('otro')

    def test_import_finished(self):
        catalog = self.Product.create({'name': 'Niple APE 1" NPT', 'item_model': 'TSTNP250', 'sale_ok': True})
        header = ['Producto', 'Medida', 'Código', 'Stock', 'MIN', 'MAX', 'En Prod/Pedidos', 'Estado de Stock', 'Sugerido a Completar']
        file = xlsx({'Hoja 2': [
            header,
            ['Union Doble', '1/2"', 'UDHH1N', 15, 100, 400, '330 (op 260518)', 'Bajo Mínimo', 385],
            ['Union Doble Zinc', '1/2"', 'UDHH1N', '3 (4)', 100, 300, None, '', 0],
            ['Niple', '1" x 250mm', 'TSTNP250', 40, 30, 100, None, '', 0],
            [None, None, None, None, None, None, None, None, None],
        ]})
        preview = self.Product.inventory_import_xlsx('finished', file, dry_run=True)
        self.assertEqual((preview['created'], preview['linked']), (2, 1))
        self.assertFalse(self.Product.search([('inventory_kind', '=', 'finished')]))

        report = self.Product.inventory_import_xlsx('finished', file)
        self.assertEqual((report['rows'], report['created'], report['linked'], report['adjusted']), (3, 2, 1, 3))
        self.assertEqual(len(report['warnings']), 1)  # "3 (4)"
        union = self.Product.search([('inventory_source_key', '=', 'finished|union doble|1/2"|udhh1n')])
        self.assertEqual((union.qty_available, union.qty_in_process, union.process_ref), (15, 330, 'op 260518'))
        self.assertEqual(union.stock_suggested, 55)
        self.assertEqual(catalog.inventory_kind, 'finished')
        self.assertEqual(catalog.qty_available, 40)
        self.assertEqual(catalog.default_code, 'TSTNP250')

        # Re-importar con un stock distinto: actualiza, no duplica
        file2 = xlsx({'Hoja 2': [header, ['Union Doble', '1/2"', 'UDHH1N', 20, 100, 400, None, '', 0]]})
        report = self.Product.inventory_import_xlsx('finished', file2)
        self.assertEqual((report['created'], report['updated'], report['adjusted'], report['missing']), (0, 1, 1, 2))
        self.assertEqual(union.qty_available, 20)

    def test_import_raw_and_semi(self):
        raw_header = ['Descripción', 'PRODUCTO', 'Proveedor', 'Medida', 'Stock Actual', 'Stock Mín', 'Stock Máx', 'Estado ', 'Sugerido a Comprar', 'Tiempo de Reposición']
        report = self.Product.inventory_import_xlsx('raw', xlsx({
            'STOCK': [raw_header,
                      ['Tuerca M3 inox', 'MIVI', 'CHINA', 'Unidades', 17614, 2000, 5000, '', 0, 'Barco 90-120 dias'],
                      ['Caño', 'LINEAL', 'Acero FB', 'Metro', '35,25', 'Depende de cant. Placas', 10, '', 0, '']],
            'COMEX': [raw_header],
            'INSUMOS DESCONTINUADOS ': [raw_header, ['Tuerca M10 Inox', 'NO SE USA MAS', 'Dinox', 'Unidades', 50, None, None, '', 0, '']],
        }))
        self.assertEqual(report['created'], 3)
        cano = self.Product.search([('name', '=', 'Caño'), ('inventory_kind', '!=', False)])
        self.assertEqual((cano.qty_available, cano.uom_id, cano.stock_min), (35.25, self.env.ref('uom.product_uom_meter'), 0))
        self.assertEqual(cano.inventory_lead_time, False)
        old = self.Product.with_context(active_test=False).search([('name', '=', 'Tuerca M10 Inox'), ('inventory_kind', '!=', False)])
        self.assertFalse(old.active)
        self.assertEqual(old.qty_available, 50)

        semi_header = ['PARA', 'INSUMO', 'UNID. MED.', 'CANT.', 'MIN', 'MAX', 'EN PREOCESO', 'Estado de Stock', 'Sugerido a op']
        report = self.Product.inventory_import_xlsx('semi', xlsx({
            'Stock': [semi_header,
                      ['Flexible 1/2"', 'Capuchones', 'Unid', 856, 800, 1600, 650, '', 0],
                      ['Flexible 3/4"', 'Capuchones', 'Unid', 100, 50, 200, None, '', 0],
                      semi_header,  # encabezado repetido dentro de la hoja
                      ['VOLTA', 'Tapa', 'Unid', -20, None, None, None, '', 0]],
            'Lotes ': [['PARA', 'INSUMO', 'N° de lote'], ['x', 'y', 1]],
        }))
        self.assertEqual(report['created'], 3)  # mismo insumo en dos destinos = dos ítems
        tapa = self.Product.search([('name', '=', 'Tapa'), ('inventory_kind', '!=', False)])
        self.assertEqual((tapa.qty_available, tapa.stock_state), (-20, 'undefined'))
