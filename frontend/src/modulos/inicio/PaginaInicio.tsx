import { Link } from 'react-router'
import { GrillaAplicaciones } from '../explorador/componentes/GrillaAplicaciones'
import { modulosVisibles } from '../registro'
import { useSesion } from '../../sesion/ProveedorSesion'

export function PaginaInicio() {
  const { sesion } = useSesion()
  const nombre = sesion?.name.split(' ')[0]

  return (
    <section className="pagina">
      <header className="encabezado-pagina">
        <h1>Hola, {nombre}</h1>
      </header>

      <section className="tarjeta vidrio">
        <h2>Index</h2>
        <p className="pista">Pantallas hechas a medida para el trabajo diario.</p>
        <ul className="grilla-modulos">
          {modulosVisibles(sesion).map((modulo) => (
            <li key={modulo.ruta}>
              <Link to={`/${modulo.ruta}`} className="tarjeta-modulo">
                <strong>{modulo.titulo}</strong>
                <span>{modulo.descripcion}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="tarjeta vidrio">
        <h2>Odoo</h2>
        <p className="pista">Todo lo demás de Odoo, con tus permisos.</p>
        <GrillaAplicaciones />
      </section>
    </section>
  )
}
