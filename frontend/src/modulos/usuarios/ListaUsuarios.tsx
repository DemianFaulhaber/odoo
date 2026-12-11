import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AvisoError } from '../../componentes/Aviso'
import { EncabezadoPagina } from '../../componentes/EncabezadoPagina'
import { Insignia } from '../../componentes/Insignia'
import { Pestanas } from '../../componentes/Pestanas'
import { formatearFechaHora } from '../../utilidades/formato'
import { listarUsuarios } from './api'

export function ListaUsuarios() {
  const navegar = useNavigate()
  const [textoBuscado, setTextoBuscado] = useState('')
  const [verArchivados, setVerArchivados] = useState(false)

  const { data: usuarios = [], isPending, error } = useQuery({
    queryKey: ['usuarios', textoBuscado, verArchivados],
    queryFn: () => listarUsuarios(textoBuscado, verArchivados),
  })

  return (
    <section className="pagina">
      <EncabezadoPagina
        titulo="Usuarios"
        acciones={<Link to="/usuarios/nuevo" className="boton-primario">Nuevo usuario</Link>}
      />

      <div className="barra-herramientas">
        <Pestanas
          etiqueta="Mostrar"
          opciones={[{ valor: 'activos', texto: 'Activos' }, { valor: 'archivados', texto: 'Archivados' }]}
          elegida={verArchivados ? 'archivados' : 'activos'}
          alElegir={(valor) => setVerArchivados(valor === 'archivados')}
        />
        <input
          type="search"
          className="buscador"
          placeholder="Buscar por nombre o usuario…"
          value={textoBuscado}
          onChange={(evento) => setTextoBuscado(evento.target.value)}
          aria-label="Buscar usuarios"
        />
      </div>

      <AvisoError error={error} />

      <div className="tabla-contenedor vidrio">
        <table className="tabla">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Usuario</th>
              <th>Email</th>
              <th>Tipo</th>
              <th>Último ingreso</th>
            </tr>
          </thead>
          <tbody>
            {isPending && <tr><td colSpan={5} className="celda-vacia">Cargando…</td></tr>}
            {usuarios.map((usuario) => (
              <tr key={usuario.id} className="fila-clic" onClick={() => navegar(`/usuarios/${usuario.id}`)}>
                <td><Link to={`/usuarios/${usuario.id}`} onClick={(evento) => evento.stopPropagation()}>{usuario.name}</Link></td>
                <td>{usuario.login}</td>
                <td>{usuario.email || '—'}</td>
                <td>{usuario.share ? <Insignia tono="neutro" texto="Portal" /> : <Insignia tono="info" texto="Interno" />}</td>
                <td>{usuario.login_date ? formatearFechaHora(usuario.login_date) : <span className="texto-suave">Nunca</span>}</td>
              </tr>
            ))}
            {!isPending && !usuarios.length && <tr><td colSpan={5} className="celda-vacia">No hay usuarios para mostrar.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}
