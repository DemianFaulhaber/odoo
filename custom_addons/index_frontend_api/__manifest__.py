{
    'name': 'Index - API para el frontend',
    'version': '18.0.1.0.0',
    'summary': "Le da al frontend React las acciones, vistas y permisos de Odoo ya interpretados",
    'description': """
El frontend (carpeta frontend/) no entiende el XML de las vistas ni el Python de los dominios.
Este módulo hace esa traducción del lado del servidor y devuelve JSON simple:

* index.frontend.load_action: una acción de ventana con su dominio y contexto ya evaluados.
* index.frontend.list_layout / form_layout: columnas y secciones de una vista.
* res.users.index_permission_sections: permisos agrupados como en la ficha de usuario.

Todo corre con los permisos del usuario logueado: no abre nada que Odoo no deje ver.
    """,
    'author': 'Index',
    'category': 'Technical',
    'license': 'LGPL-3',
    'depends': ['base', 'web'],
    'data': [],
    'installable': True,
}
