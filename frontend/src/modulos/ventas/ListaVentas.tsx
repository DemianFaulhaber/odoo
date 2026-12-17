import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AvisoError } from '../../componentes/Aviso'
import { EncabezadoPagina } from '../../componentes/EncabezadoPagina'
import { Paginador } from '../../componentes/Paginador'
import { Pestanas } from '../../componentes/Pestanas'
import { formatearDolares, formatearFecha, formatearMoneda } from '../../utilidades/formato'
import { ETAPAS, type EtapaVenta, listarVentas } from './api'
import { etiquetaDeOpcion, InsigniaEstadoVenta, useOpcionesVenta } from './componentes/opciones'

const VENTAS_POR_PAGINA = 50

export function ListaVentas() {
  const [parametros, setParametros] = useSearchParams()
  const navegar = useNavigate()
  const { data: opciones } = useOpcionesVenta()

  // El filtro vive en la URL: se puede recargar o compartir el link.
  const etapa = (parametros.get('etapa') as EtapaVenta | null) ?? undefined
  const pagina = Number(parametros.get('pagina') ?? 1)
  const textoBuscado = parametros.get('buscar') ?? ''
  const [textoEscrito, setTextoEscrito] = useState(textoBuscado)

  const cambiarFiltro = (cambios: Record<string, string | undefined>) => {
    const nuevosParametros = new URLSearchParams(parametros)
    for (const [clave, valor] of Object.entries(cambios)) {
      if (valor) nuevosParametros.set(clave, valor)
      else nuevosParametros.delete(clave)
    }
    setParametros(nuevosParametros, { replace: true })
  }

  // Busca 300 ms después de dejar de escribir.
  useEffect(() => {
    const temporizador = setTimeout(() => {
      if (textoEscrito !== textoBuscado) cambiarFiltro({ buscar: textoEscrito || undefined, pagina: undefined })
    }, 300)
    return () => clearTimeout(temporizador)
  }, [textoEscrito, textoBuscado]) // cambiarFiltro lee los parámetros actuales en cada render

  const { data, isPending, error, isPlaceholderData } = useQuery({
    queryKey: ['ventas', { etapa, textoBuscado, pagina }],
    queryFn: () => listarVentas({ etapa, texto: textoBuscado, pagina, tamanoPagina: VENTAS_POR_PAGINA }),
    placeholderData: keepPreviousData,
  })

  const opcionesEtapa = [
    { valor: '' as const, texto: 'Todas' },
    ...ETAPAS.map((valor) => ({ valor, texto: etiquetaDeOpcion(opciones, 'sale_status', valor) })),
  ]

  return (
    <section className="pagina">
      <EncabezadoPagina
        titulo="Ventas"
        acciones={<Link to="/ventas/nueva" className="boton-primario">Nuevo presupuesto</Link>}
      />

      <div className="barra-herramientas">
        <Pestanas
          etiqueta="Filtrar por etapa"
          opciones={opcionesEtapa}
          elegida={etapa ?? ''}
          alElegir={(valor) => cambiarFiltro({ etapa: valor || undefined, pagina: undefined })}
        />
        <input
          type="search"
          className="buscador"
          placeholder="Buscar número, cliente o nota de pedido…"
          value={textoEscrito}
          onChange={(evento) => setTextoEscrito(evento.target.value)}
          aria-label="Buscar ventas"
        />
      </div>

      <AvisoError error={error} />

      <div className={`tabla-contenedor vidrio ${isPlaceholderData ? 'cargando' : ''}`}>
        <table className="tabla">
          <thead>
            <tr>
              <th>Número</th>
              <th>Cliente</th>
              <th>Fecha</th>
              <th>Entrega</th>
              <th>Etapa</th>
              <th>Nota de pedido</th>
              <th>Remito</th>
              <th>Factura</th>
              <th className="numero">Total</th>
            </tr>
          </thead>
          <tbody>
            {isPending && <tr><td colSpan={9} className="celda-vacia">Cargando…</td></tr>}
            {data?.ventas.map((venta) => (
              <tr key={venta.id} className="fila-clic" onClick={() => navegar(`/ventas/${venta.id}`)}>
                <td><Link to={`/ventas/${venta.id}`} onClick={(evento) => evento.stopPropagation()}>{venta.name}</Link></td>
                <td>{venta.partner_id ? venta.partner_id[1] : '—'}</td>
                <td>{formatearFecha(venta.date_order)}</td>
                <td>{formatearFecha(venta.delivery_date)}</td>
                <td><InsigniaEstadoVenta campo="sale_status" valor={venta.sale_status} /></td>
                <td><InsigniaEstadoVenta campo="order_note_state" valor={venta.order_note_state} /></td>
                <td><InsigniaEstadoVenta campo="remito_status" valor={venta.remito_status} /></td>
                <td><InsigniaEstadoVenta campo="bill_status" valor={venta.bill_status} /></td>
                <td className="numero">{(venta.quote_in_usd ? formatearDolares : formatearMoneda)(venta.amount_total)}</td>
              </tr>
            ))}
            {data && !data.ventas.length && <tr><td colSpan={9} className="celda-vacia">No hay ventas para mostrar.</td></tr>}
          </tbody>
        </table>
      </div>

      {data && (
        <Paginador
          pagina={pagina}
          tamanoPagina={VENTAS_POR_PAGINA}
          total={data.total}
          alCambiar={(nuevaPagina) => cambiarFiltro({ pagina: String(nuevaPagina) })}
        />
      )}
    </section>
  )
}
