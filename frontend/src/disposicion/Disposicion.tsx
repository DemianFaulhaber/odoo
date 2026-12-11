import { NavLink, Outlet } from 'react-router'
import { BotonTema } from '../componentes/BotonTema'
import { Marca } from '../componentes/Marca'
import { useTema } from '../hooks/useTema'
import { modulosVisibles } from '../modulos/registro'
import { useSesion } from '../sesion/ProveedorSesion'

/** Marco de todas las páginas: encabezado con menú, usuario, tema y salir. */
export function Disposicion() {
  const { sesion, salir } = useSesion()
  const { tema, alternarTema } = useTema()
  const modulos = modulosVisibles(sesion)

  return (
    <div className="app">
      <header className="encabezado vidrio">
        <Marca subtitulo={sesion?.name} />
        <nav className="menu-principal" aria-label="Secciones">
          <NavLink to="/" end>Inicio</NavLink>
          {modulos.map((modulo) => (
            <NavLink key={modulo.ruta} to={`/${modulo.ruta}`}>{modulo.titulo}</NavLink>
          ))}
          <NavLink to="/odoo">Odoo</NavLink>
        </nav>
        <div className="encabezado-acciones">
          <BotonTema tema={tema} alAlternar={alternarTema} />
          <button type="button" className="boton-secundario" onClick={() => salir()}>Salir</button>
        </div>
      </header>
      <main className="contenido">
        <Outlet />
      </main>
    </div>
  )
}
