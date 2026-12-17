{
    'name': 'Index - Inventario',
    'summary': 'Stock de productos terminados, semielaborados y materia prima (reemplaza las planillas de Depósito)',
    'version': '18.0.1.1.0',
    'category': 'Inventory',
    'license': 'LGPL-3',
    'depends': ['stock', 'items_extension'],
    'data': [
        'views/product_views.xml',
    ],
    'installable': True,
    'application': False,
}
