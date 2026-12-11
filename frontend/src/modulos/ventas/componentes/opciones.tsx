import { useQuery } from '@tanstack/react-query'
import { Insignia, type Tono } from '../../../componentes/Insignia'
import { ETAPAS, type EtapaVenta, obtenerOpcionesDeSeleccion, type OpcionesDeSeleccion } from '../api'

/** Opciones de los campos de selección de la venta (se piden una sola vez). */
export function useOpcionesVenta() {
  return useQuery({ queryKey: ['opciones-venta'], queryFn: obtenerOpcionesDeSeleccion, staleTime: Infinity })
}

export function etiquetaDeOpcion(opciones: OpcionesDeSeleccion | undefined, campo: string, valor: string | false) {
  if (!valor) return '—'
  return opciones?.[campo]?.find(([clave]) => clave === valor)?.[1] ?? valor
}

const TONO_POR_CAMPO_Y_VALOR: Record<string, Record<string, Tono>> = {
  sale_status: { quotation: 'neutro', sale_order: 'info', remito: 'alerta', bill: 'ok' },
  order_note_state: { emitida: 'peligro', process: 'alerta', finished: 'ok' },
  remito_status: { pending: 'peligro', delivered: 'ok' },
  bill_status: { issued: 'peligro', billed: 'ok' },
}

export function InsigniaEstadoVenta({ campo, valor }: { campo: string; valor: string | false }) {
  const { data: opciones } = useOpcionesVenta()
  if (!valor) return <span className="texto-suave">—</span>
  const tono = TONO_POR_CAMPO_Y_VALOR[campo]?.[valor] ?? 'neutro'
  return <Insignia tono={tono} texto={etiquetaDeOpcion(opciones, campo, valor)} />
}

/** Las cuatro etapas de la venta, con la actual resaltada. */
export function BarraEtapas({ etapaActual }: { etapaActual: EtapaVenta }) {
  const { data: opciones } = useOpcionesVenta()
  const indiceActual = ETAPAS.indexOf(etapaActual)
  return (
    <ol className="barra-etapas" aria-label="Etapa de la venta">
      {ETAPAS.map((etapa, indice) => (
        <li
          key={etapa}
          className={indice === indiceActual ? 'actual' : indice < indiceActual ? 'hecha' : ''}
          aria-current={indice === indiceActual ? 'step' : undefined}
        >
          {etiquetaDeOpcion(opciones, 'sale_status', etapa)}
        </li>
      ))}
    </ol>
  )
}

type PropsSelector = {
  campo: string
  valor: string | false
  alCambiar: (valor: string | false) => void
  deshabilitado?: boolean
  permitirVacio?: boolean
}

/** <select> con las opciones de un campo de selección de la venta. */
export function SelectorOpcionVenta({ campo, valor, alCambiar, deshabilitado, permitirVacio = true }: PropsSelector) {
  const { data: opciones } = useOpcionesVenta()
  return (
    <select value={valor || ''} disabled={deshabilitado} onChange={(evento) => alCambiar(evento.target.value || false)}>
      {permitirVacio && <option value="">—</option>}
      {opciones?.[campo]?.map(([clave, etiqueta]) => <option key={clave} value={clave}>{etiqueta}</option>)}
    </select>
  )
}
