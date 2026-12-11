import { EncabezadoPagina } from '../../../componentes/EncabezadoPagina'
import type { AccionVentana } from '../../../odoo/vistas'

/** Para lo que el frontend no dibuja: explica por qué y ofrece abrirlo en Odoo. */
export function PantallaNoSoportada({ accion }: { accion: Pick<AccionVentana, 'name' | 'reason' | 'backoffice_url'> }) {
  return (
    <section className="pagina">
      <EncabezadoPagina titulo={accion.name} />
      <div className="vacio">
        <p>{accion.reason}</p>
        <p><a href={accion.backoffice_url} target="_blank" rel="noreferrer">Abrir en el backoffice de Odoo ↗</a></p>
      </div>
    </section>
  )
}
