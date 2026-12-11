import { EncabezadoPagina } from '../../componentes/EncabezadoPagina'
import { GrillaAplicaciones } from './componentes/GrillaAplicaciones'

export function PaginaAplicacionesOdoo() {
  return (
    <section className="pagina">
      <EncabezadoPagina titulo="Aplicaciones de Odoo" />
      <p className="pista">Todo lo que tenés habilitado en Odoo. Las pantallas especiales (tableros, configuración) se abren en el backoffice.</p>
      <GrillaAplicaciones />
    </section>
  )
}
