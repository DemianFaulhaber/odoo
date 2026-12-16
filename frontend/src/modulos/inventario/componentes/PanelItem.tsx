import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AvisoError } from '../../../componentes/Aviso'
import { Dialogo } from '../../../componentes/Dialogo'
import { formatearCantidad, formatearFechaHora } from '../../../utilidades/formato'
import { type ItemInventario, obtenerHistorial, type TipoInventario } from '../api'
import { FormularioDatosItem } from './FormularioDatosItem'
import { FormularioMovimiento } from './FormularioMovimiento'
import { ImagenItem } from './ImagenItem'
import { InsigniaEstadoStock } from './InsigniaEstadoStock'

type Props = {
  tipo: TipoInventario
  /** null = ítem nuevo */
  item: ItemInventario | null
  alCerrar: () => void
  alGuardar: (item: ItemInventario) => void
}

/** Ficha lateral de un ítem: stock actual, movimientos, datos e historial. */
export function PanelItem({ tipo, item, alCerrar, alGuardar }: Props) {
  const clienteConsultas = useQueryClient()
  const [error, setError] = useState<unknown>(null)

  const { data: historial = [] } = useQuery({
    queryKey: ['historial-inventario', item?.id],
    queryFn: () => obtenerHistorial(item!.id),
    enabled: Boolean(item),
  })

  /** Actualiza la tabla sin volver a pedirla entera, y refresca el historial. */
  const alGuardarItem = (itemGuardado: ItemInventario) => {
    clienteConsultas.setQueryData<ItemInventario[]>(['inventario', tipo], (items = []) =>
      items.some((existente) => existente.id === itemGuardado.id)
        ? items.map((existente) => (existente.id === itemGuardado.id ? itemGuardado : existente))
        : [...items, itemGuardado])
    clienteConsultas.invalidateQueries({ queryKey: ['historial-inventario', itemGuardado.id] })
    setError(null)
    alGuardar(itemGuardado)
  }

  return (
    <Dialogo
      variante="lateral"
      alCerrar={alCerrar}
      titulo={item ? <>{item.name} {item.measure && <span className="texto-suave">{item.measure}</span>}</> : 'Nuevo ítem'}
    >
      <AvisoError error={error} />

      {item
        ? <ImagenItem key={item.id} item={item} alGuardar={alGuardarItem} alFallar={setError} />
        : <p className="pista">La imagen se carga después de crear el ítem, desde esta misma ficha.</p>}

      {item && (
        <section className="seccion-panel">
          <div className="resumen-stock">
            <div>
              <span className="texto-suave chico">Stock actual</span>
              <div className={`stock-grande ${item.qty < 0 ? 'negativo' : ''}`}>
                {formatearCantidad(item.qty)} <span className="texto-suave chico">{item.uom}</span>
              </div>
            </div>
            <div className="derecha">
              <InsigniaEstadoStock estado={item.state} />
              {item.suggested > 0 && <div className="chico">Sugerido: <strong>{formatearCantidad(item.suggested)}</strong></div>}
            </div>
          </div>
          <FormularioMovimiento idItem={item.id} alRegistrar={alGuardarItem} alFallar={setError} />
        </section>
      )}

      <FormularioDatosItem key={item?.id ?? 'nuevo'} tipo={tipo} item={item} alGuardar={alGuardarItem} alFallar={setError} />

      {item && (
        <section className="seccion-panel">
          <h3>Últimos movimientos</h3>
          {historial.length ? (
            <ul className="historial">
              {historial.map((movimiento, indice) => (
                <li key={indice}>
                  <span className={movimiento.qty >= 0 ? 'cantidad-entrada' : 'cantidad-salida'}>
                    {movimiento.qty >= 0 ? '+' : ''}{formatearCantidad(movimiento.qty)}
                  </span>
                  <span>{movimiento.reason}</span>
                  <span className="texto-suave chico">{formatearFechaHora(movimiento.date)} · {movimiento.user}</span>
                </li>
              ))}
            </ul>
          ) : <p className="pista">Sin movimientos todavía.</p>}
        </section>
      )}
    </Dialogo>
  )
}
