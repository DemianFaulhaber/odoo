import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Aviso, AvisoError } from '../../componentes/Aviso'
import { Campo } from '../../componentes/Campo'
import { EncabezadoPagina } from '../../componentes/EncabezadoPagina'
import { SelectorRegistro } from '../../componentes/SelectorRegistro'
import { urlReporte } from '../../odoo/enlaces'
import { formatearFechaHora, formatearMoneda } from '../../utilidades/formato'
import {
  actualizarCotizacion, actualizarVenta, type BorradorLinea, comandosDeLineas, crearVenta, type EtapaVenta,
  obtenerCamposEditablesPorEtapa, obtenerCotizacionDelDia, obtenerVenta, type ValoresVenta,
} from './api'
import {
  CAMPOS_DE_ESTADO, type CabeceraVenta, cabeceraDesdeVenta, calcularTotales, lineasDesdeVenta,
  lineasDistintas, usaPreciosEnDolares, valoresCambiados, vencimientoSugerido,
} from './borradorVenta'
import { BarraEtapas, SelectorOpcionVenta } from './componentes/opciones'
import { TablaLineas } from './componentes/TablaLineas'

export function FormularioVenta() {
  const { idVenta: parametroId } = useParams()
  const idVenta = parametroId ? Number(parametroId) : undefined
  const esNueva = idVenta === undefined
  const navegar = useNavigate()
  const clienteConsultas = useQueryClient()

  const { data: camposEditablesPorEtapa } = useQuery({
    queryKey: ['campos-editables-por-etapa'],
    queryFn: obtenerCamposEditablesPorEtapa,
    staleTime: Infinity,
  })
  // Primero se pone al día la cotización (solo cambia algo si es un presupuesto en pesos sin aprobar),
  // después se lee la venta. Se repite cada vez que se abre el formulario (gcTime 0).
  const { data: actualizacionCotizacion, isFetched: cotizacionRevisada } = useQuery({
    queryKey: ['cotizacion-al-abrir', idVenta],
    queryFn: () => actualizarCotizacion(idVenta!),
    enabled: !esNueva,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })
  const { data: venta, isPending, error: errorAlCargar } = useQuery({
    queryKey: ['venta', idVenta],
    queryFn: () => obtenerVenta(idVenta!),
    enabled: !esNueva && cotizacionRevisada,
  })
  // Presupuesto nuevo: la cotización del día, para estimar los precios en pesos antes de guardar.
  const { data: cotizacionDelDia, error: errorCotizacionDelDia } = useQuery({
    queryKey: ['cotizacion-del-dia'],
    queryFn: obtenerCotizacionDelDia,
    enabled: esNueva,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })

  const cabeceraGuardada = useMemo(() => cabeceraDesdeVenta(venta), [venta])
  const lineasGuardadas = useMemo(() => lineasDesdeVenta(venta), [venta])
  const [cabecera, setCabecera] = useState<CabeceraVenta>(cabeceraGuardada)
  const [lineas, setLineas] = useState<BorradorLinea[]>(lineasGuardadas)
  const [errorAlGuardar, setErrorAlGuardar] = useState<string | null>(null)

  // Al cargar (o recargar después de guardar) se descarta el borrador.
  useEffect(() => {
    setCabecera(cabeceraGuardada)
    setLineas(lineasGuardadas)
  }, [cabeceraGuardada, lineasGuardadas])

  useEffect(() => {
    if (esNueva && cotizacionDelDia) {
      setCabecera((actual) => (actual.usd_rate ? actual : { ...actual, usd_rate: cotizacionDelDia.rate }))
    }
  }, [esNueva, cotizacionDelDia])

  const etapa: EtapaVenta = venta?.sale_status ?? 'quotation'
  const esEditable = (campo: string) =>
    CAMPOS_DE_ESTADO.includes(campo) || Boolean(camposEditablesPorEtapa?.[etapa]?.includes(campo))
  const lineasEditables = esEditable('order_line')
  const preciosEnDolares = usaPreciosEnDolares(venta)

  const cambiaronLineas = lineasDistintas(lineas, lineasGuardadas)
  const valoresDeCabecera = valoresCambiados(cabecera, cabeceraGuardada, esEditable)
  const hayCambios = esNueva || cambiaronLineas || Object.keys(valoresDeCabecera).length > 0
  const totales = calcularTotales(venta, hayCambios, lineas, cabecera, preciosEnDolares)

  // Avisa si se cierra la pestaña con cambios sin guardar.
  useEffect(() => {
    if (!hayCambios || esNueva) return
    const avisar = (evento: BeforeUnloadEvent) => evento.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [hayCambios, esNueva])

  const guardar = useMutation({
    mutationFn: async () => {
      const comandos = lineasEditables && cambiaronLineas ? comandosDeLineas(venta?.lineas ?? [], lineas, preciosEnDolares) : []
      const valores: ValoresVenta = { ...valoresDeCabecera, ...(comandos.length ? { order_line: comandos } : {}) }
      if (esNueva) return crearVenta(valores)
      await actualizarVenta(idVenta, valores)
      return idVenta
    },
    onSuccess: async (idGuardado) => {
      setErrorAlGuardar(null)
      await clienteConsultas.invalidateQueries({ queryKey: ['ventas'] })
      await clienteConsultas.invalidateQueries({ queryKey: ['venta', idGuardado] })
      // Puede haber cambiado de pesos a dólares (o al revés): que se revise la cotización.
      await clienteConsultas.invalidateQueries({ queryKey: ['cotizacion-al-abrir', idGuardado] })
      if (esNueva) navegar(`/ventas/${idGuardado}`, { replace: true })
    },
    onError: (error: Error) => setErrorAlGuardar(error.message),
  })

  if (!esNueva && isPending && !errorAlCargar) return <p className="vacio">Cargando…</p>
  if (errorAlCargar) return <AvisoError error={errorAlCargar} />

  const cambiar = <Clave extends keyof CabeceraVenta>(clave: Clave, valor: CabeceraVenta[Clave]) =>
    setCabecera((actual) => ({ ...actual, [clave]: valor }))

  const cambiarFechaDeCotizacion = (fecha: string) =>
    setCabecera((actual) => ({ ...actual, date_order: fecha, validity_date: vencimientoSugerido(fecha) }))

  const descartarCambios = () => {
    setCabecera(cabeceraGuardada)
    setLineas(lineasGuardadas)
    setErrorAlGuardar(null)
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!cabecera.cliente) {
      setErrorAlGuardar('Elegí un cliente.')
      return
    }
    guardar.mutate()
  }

  function ayudaCotizacion() {
    if (etapa !== 'quotation') return 'Fija desde que se aprobó el presupuesto'
    const fecha = venta?.usd_rate_date || cotizacionDelDia?.date
    return `Oficial BNA venta${fecha ? ` al ${formatearFechaHora(fecha)}` : ''}. Se actualiza al abrir hasta que se apruebe`
  }

  const mostrarNotaDePedido = etapa !== 'quotation'
  const mostrarRemito = etapa === 'remito' || etapa === 'bill'
  const mostrarFactura = etapa === 'bill'

  return (
    <form onSubmit={enviar} className="pagina">
      <EncabezadoPagina
        volverA={{ ruta: '/ventas', texto: 'Ventas' }}
        titulo={esNueva ? 'Nuevo presupuesto' : venta?.name}
        acciones={
          <>
            {venta && (
              <a className="boton-secundario" href={urlReporte('sale.report_saleorder', venta.id)} target="_blank" rel="noreferrer">
                Imprimir presupuesto
              </a>
            )}
            {venta?.order_note_state === 'finished' && (
              <a className="boton-secundario" href={urlReporte('sale_extension.order_note_template', venta.id)} target="_blank" rel="noreferrer">
                Imprimir nota de pedido
              </a>
            )}
            {hayCambios && !esNueva && (
              <button type="button" className="boton-secundario" onClick={descartarCambios}>Descartar</button>
            )}
            <button className="boton-primario" disabled={!hayCambios || guardar.isPending}>
              {guardar.isPending ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        }
      />

      {!esNueva && <BarraEtapas etapaActual={etapa} />}
      <AvisoError error={errorAlGuardar} />
      {actualizacionCotizacion?.updated && actualizacionCotizacion.rate && (
        <Aviso tipo="info">
          Se actualizó la cotización del dólar a {formatearMoneda(actualizacionCotizacion.rate)}
          {actualizacionCotizacion.previous ? ` (antes ${formatearMoneda(actualizacionCotizacion.previous)})` : ''}.
          Los precios en pesos se recalcularon.
        </Aviso>
      )}
      {actualizacionCotizacion?.error && (
        <Aviso tipo="error">{actualizacionCotizacion.error} Se mantiene la cotización anterior.</Aviso>
      )}
      {preciosEnDolares && !cabecera.quote_in_usd && <AvisoError error={errorCotizacionDelDia} />}

      <section className="tarjeta vidrio grilla-campos">
        <Campo etiqueta="Cliente" obligatorio>
          <SelectorRegistro
            modelo="res.partner"
            valor={cabecera.cliente}
            alCambiar={(cliente) => cambiar('cliente', cliente)}
            deshabilitado={!esEditable('partner_id')}
            textoGuia="Buscar cliente…"
          />
        </Campo>
        <Campo etiqueta="Fecha de cotización">
          <input type="date" value={cabecera.date_order} disabled={!esEditable('date_order')}
                 onChange={(evento) => cambiarFechaDeCotizacion(evento.target.value)} />
        </Campo>
        <Campo etiqueta="Vencimiento" ayuda={esEditable('validity_date') ? 'Se sugiere a 10 días de la cotización' : undefined}>
          <input type="date" value={cabecera.validity_date || ''} disabled={!esEditable('validity_date')}
                 onChange={(evento) => cambiar('validity_date', evento.target.value || false)} />
        </Campo>
        <Campo etiqueta="Fecha de entrega" ayuda={esNueva ? 'Se sugiere según el stock al guardar' : undefined}>
          <input type="date" value={cabecera.delivery_date || ''} disabled={!esEditable('delivery_date')}
                 onChange={(evento) => cambiar('delivery_date', evento.target.value || false)} />
        </Campo>
        <Campo etiqueta="Lugar de entrega">
          <SelectorOpcionVenta campo="delivery_method" valor={cabecera.delivery_method} deshabilitado={!esEditable('delivery_method')}
                               alCambiar={(valor) => cambiar('delivery_method', valor)} />
        </Campo>
        <Campo etiqueta="Descuento (%)">
          <input type="number" min={0} max={100} step="0.01" value={cabecera.discount} disabled={!esEditable('discount')}
                 onChange={(evento) => cambiar('discount', Number(evento.target.value))} />
        </Campo>
        <Campo etiqueta="Impuestos (%)">
          <input type="number" min={0} step="0.5" value={cabecera.taxes} disabled={!esEditable('taxes')}
                 onChange={(evento) => cambiar('taxes', Number(evento.target.value))} />
        </Campo>
        {preciosEnDolares && (
          <>
            <Campo etiqueta="Moneda" ayuda={cabecera.quote_in_usd ? 'Precios en dólares, sin conversión' : 'Precios USD × dólar oficial BNA'}>
              <span className="opcion-casilla">
                <input type="checkbox" checked={cabecera.quote_in_usd} disabled={!esEditable('quote_in_usd')}
                       onChange={(evento) => cambiar('quote_in_usd', evento.target.checked)} />
                Presupuesto en dólares
              </span>
            </Campo>
            {!cabecera.quote_in_usd && (
              <Campo etiqueta="Cotización del dólar" ayuda={ayudaCotizacion()}>
                <input type="number" min={0} step="0.01" value={cabecera.usd_rate || ''} disabled={!esEditable('usd_rate')}
                       onChange={(evento) => cambiar('usd_rate', Number(evento.target.value))} />
              </Campo>
            )}
          </>
        )}
        <Campo etiqueta="Estado de presupuesto">
          <SelectorOpcionVenta campo="quotation_status" permitirVacio={false} valor={cabecera.quotation_status}
                               alCambiar={(valor) => cambiar('quotation_status', valor)} />
        </Campo>
      </section>

      <TablaLineas
        lineas={lineas}
        lineasGuardadas={venta?.lineas ?? []}
        alCambiarLineas={setLineas}
        editable={lineasEditables}
        porcentajeDescuento={cabecera.discount}
        porcentajeImpuestos={cabecera.taxes}
        totales={totales}
        cabecera={cabecera}
        preciosEnDolares={preciosEnDolares}
      />

      {mostrarNotaDePedido && (
        <section className="tarjeta vidrio">
          <h2>Nota de pedido {venta?.order_note_id && <span className="texto-suave">{venta.order_note_id}</span>}</h2>
          <div className="grilla-campos">
            <Campo etiqueta="Estado nota de pedido">
              <SelectorOpcionVenta campo="order_note_state" valor={cabecera.order_note_state}
                                   alCambiar={(valor) => cambiar('order_note_state', valor)} />
            </Campo>
            <Campo etiqueta="Fecha de nota de pedido">
              <input type="date" value={cabecera.order_note_date || ''} disabled={!esEditable('order_note_date')}
                     onChange={(evento) => cambiar('order_note_date', evento.target.value || false)} />
            </Campo>
            <Campo etiqueta="Orden de compra del cliente">
              <SelectorOpcionVenta campo="buy_order" valor={cabecera.buy_order} deshabilitado={!esEditable('buy_order')}
                                   alCambiar={(valor) => cambiar('buy_order', valor)} />
            </Campo>
            {cabecera.buy_order === 'number' && (
              <Campo etiqueta="Número de orden de compra">
                <input type="number" value={cabecera.buy_order_number || ''} disabled={!esEditable('buy_order_number')}
                       onChange={(evento) => cambiar('buy_order_number', Number(evento.target.value))} />
              </Campo>
            )}
            <Campo etiqueta="Fecha orden de compra">
              <input type="date" value={cabecera.buy_order_date || ''} disabled={!esEditable('buy_order_date')}
                     onChange={(evento) => cambiar('buy_order_date', evento.target.value || false)} />
            </Campo>
          </div>
        </section>
      )}

      {mostrarRemito && (
        <section className="tarjeta vidrio">
          <h2>Remito</h2>
          <div className="grilla-campos">
            <Campo etiqueta="Estado remito">
              <SelectorOpcionVenta campo="remito_status" valor={cabecera.remito_status}
                                   alCambiar={(valor) => cambiar('remito_status', valor)} />
            </Campo>
            <Campo etiqueta="Número de remito">
              <input value={cabecera.remito_number || ''} disabled={!esEditable('remito_number')}
                     onChange={(evento) => cambiar('remito_number', evento.target.value || false)} />
            </Campo>
            <Campo etiqueta="Fecha de remito">
              <input type="date" value={cabecera.remito_date || ''} disabled={!esEditable('remito_date')}
                     onChange={(evento) => cambiar('remito_date', evento.target.value || false)} />
            </Campo>
          </div>
        </section>
      )}

      {mostrarFactura && (
        <section className="tarjeta vidrio">
          <h2>Factura</h2>
          <div className="grilla-campos">
            <Campo etiqueta="Estado de factura">
              <SelectorOpcionVenta campo="bill_status" valor={cabecera.bill_status}
                                   alCambiar={(valor) => cambiar('bill_status', valor)} />
            </Campo>
            <Campo etiqueta="Número de factura">
              <input type="number" value={cabecera.bill_number || ''} disabled={!esEditable('bill_number')}
                     onChange={(evento) => cambiar('bill_number', Number(evento.target.value))} />
            </Campo>
            <Campo etiqueta="Fecha de factura">
              <input type="date" value={cabecera.bill_date || ''} disabled={!esEditable('bill_date')}
                     onChange={(evento) => cambiar('bill_date', evento.target.value || false)} />
            </Campo>
          </div>
        </section>
      )}
    </form>
  )
}
