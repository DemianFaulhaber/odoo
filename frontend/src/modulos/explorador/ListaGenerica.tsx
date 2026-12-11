import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AvisoError } from '../../componentes/Aviso'
import { EncabezadoPagina } from '../../componentes/EncabezadoPagina'
import { Paginador } from '../../componentes/Paginador'
import type { Dominio } from '../../odoo/orm'
import { type AccionVentana, buscarRegistros, cargarColumnasLista } from '../../odoo/vistas'
import { useAccion } from './api'
import { PantallaNoSoportada } from './componentes/PantallaNoSoportada'
import { ValorCampo } from './componentes/ValorCampo'

const REGISTROS_POR_PAGINA = 80

/** Lista de registros de cualquier pantalla de Odoo (con las columnas de su vista lista). */
export function ListaGenerica() {
  const idAccion = Number(useParams().idAccion)
  const { data: accion, error } = useAccion(idAccion)
  if (error) return <AvisoError error={error} />
  if (!accion) return <p className="vacio">Cargando…</p>
  if (!accion.supported) return <PantallaNoSoportada accion={accion} />
  // key: al cambiar de pantalla se reinician búsqueda y página.
  return <TablaDeAccion key={accion.id} accion={accion} />
}

function TablaDeAccion({ accion }: { accion: AccionVentana }) {
  const navegar = useNavigate()
  const [pagina, setPagina] = useState(1)
  const [textoEscrito, setTextoEscrito] = useState('')
  const [textoBuscado, setTextoBuscado] = useState('')

  useEffect(() => {
    const temporizador = setTimeout(() => { setTextoBuscado(textoEscrito); setPagina(1) }, 300)
    return () => clearTimeout(temporizador)
  }, [textoEscrito])

  const { data: columnas, error: errorColumnas } = useQuery({
    queryKey: ['columnas-lista', accion.model, accion.list_view_id],
    queryFn: () => cargarColumnasLista(accion.model, accion.list_view_id),
    staleTime: Infinity,
  })

  const dominio: Dominio = textoBuscado ? [...accion.domain, ['display_name', 'ilike', textoBuscado]] : accion.domain
  const { data, error: errorRegistros, isPlaceholderData } = useQuery({
    queryKey: ['registros', accion.id, textoBuscado, pagina],
    enabled: Boolean(columnas),
    placeholderData: keepPreviousData,
    queryFn: () => buscarRegistros(accion.model, columnas!, {
      dominio,
      contexto: accion.context,
      limite: REGISTROS_POR_PAGINA,
      desplazamiento: (pagina - 1) * REGISTROS_POR_PAGINA,
    }),
  })

  return (
    <section className="pagina">
      <EncabezadoPagina
        titulo={accion.name}
        acciones={
          <>
            <a className="boton-secundario" href={accion.backoffice_url} target="_blank" rel="noreferrer">Abrir en Odoo ↗</a>
            {accion.can_create && <Link to="nuevo" className="boton-primario">Nuevo</Link>}
          </>
        }
      />

      <div className="barra-herramientas">
        <input
          type="search"
          className="buscador"
          placeholder="Buscar…"
          value={textoEscrito}
          onChange={(evento) => setTextoEscrito(evento.target.value)}
          aria-label={`Buscar en ${accion.name}`}
        />
        {data && <span className="texto-suave chico">{data.total} registros</span>}
      </div>

      <AvisoError error={errorColumnas ?? errorRegistros} />

      <div className={`tabla-contenedor vidrio ${isPlaceholderData ? 'cargando' : ''}`}>
        <table className="tabla">
          <thead>
            <tr>
              {columnas?.map((columna) => (
                <th key={columna.name} className={['integer', 'float', 'monetary'].includes(columna.type) ? 'numero' : undefined}>
                  {columna.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!data && <tr><td colSpan={columnas?.length || 1} className="celda-vacia">Cargando…</td></tr>}
            {data?.registros.map((registro) => (
              <tr key={registro.id} className="fila-clic" tabIndex={0}
                  onClick={() => navegar(String(registro.id))}
                  onKeyDown={(evento) => { if (evento.key === 'Enter') navegar(String(registro.id)) }}>
                {columnas!.map((columna) => (
                  <td key={columna.name} className={['integer', 'float', 'monetary'].includes(columna.type) ? 'numero' : undefined}>
                    <ValorCampo campo={columna} valor={registro[columna.name]} enTabla />
                  </td>
                ))}
              </tr>
            ))}
            {data && !data.registros.length && (
              <tr><td colSpan={columnas?.length || 1} className="celda-vacia">No hay registros.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {data && <Paginador pagina={pagina} tamanoPagina={REGISTROS_POR_PAGINA} total={data.total} alCambiar={setPagina} />}
    </section>
  )
}
