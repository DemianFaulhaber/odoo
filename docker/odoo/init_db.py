# Se ejecuta con `odoo shell` solo al crear una base nueva (ver entrypoint.sh).
import os

stage = os.environ.get('INIT_STAGE', 'pre')
company = env.company
lang = os.environ.get('ODOO_LANG', 'es_AR')

if stage == 'pre':
    company.write({
        'name': os.environ.get('COMPANY_NAME', 'Index Technology'),
        'country_id': env.ref('base.ar').id,
        'currency_id': env.ref('base.ARS').id,
    })
    admin = env.ref('base.user_admin')
    admin.write({'lang': lang, 'tz': 'America/Argentina/Buenos_Aires'})
    if os.environ.get('ODOO_ADMIN_PASSWORD'):
        admin.password = os.environ['ODOO_ADMIN_PASSWORD']
else:
    Tax = env['account.tax']
    has_vat21 = Tax.search_count([
        *Tax._check_company_domain(company), ('type_tax_use', '=', 'sale'),
        ('amount', '=', 21), ('price_include', '=', False),
    ])
    if not has_vat21 and 'account.chart.template' in env:
        env['account.chart.template'].try_loading('ar_ri', company, install_demo=False)
    print('Plan de cuentas:', company.chart_template, '| IVA 21%:', bool(has_vat21) or 'cargado')

env.cr.commit()
