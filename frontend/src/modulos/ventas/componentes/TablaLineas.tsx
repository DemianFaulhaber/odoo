import { SelectorRegistro, type RegistroElegido } from '../../../componentes/SelectorRegistro'
import { formatearDolares, formatearFecha, formatearMoneda } from '../../../utilidades/formato'
import { type BorradorLinea, type LineaVenta, obtenerPrecioProducto } from '../api'
import { type CabeceraVenta, precioDeLinea, type Totales } from '../borradorVenta'

type Props = {
  lineas: BorradorLinea[]
  lineasGuardadas: LineaVenta[]
  alCambiarLineas: (cambiar: (lineas: BorradorLinea[]) => BorradorLinea[]) => void
  editable: boolean
  porcentajeDescuento: number
  porcentajeImpuestos: number
  totales: Totales
  /** Moneda y cotización del presupuesto. */
  cabecera: CabeceraVenta
  /** Falso en ventas viejas: el precio se carga directo en pesos. */
  preciosEnDolares: boolean
}

let contadorLineasNuevas = 0
const nuevaClaveLocal = () => `nueva-${++contadorLineasNuevas}`

/** Productos de la venta con sus totales. */
export function TablaLineas({
  lineas, lineasGuardadas, alCambiarLineas, editable, porcentajeDescuento, porcentajeImpuestos, totales,
  cabecera, preciosEnDolares,
}: Props) {
  const formatear = preciosEnDolares && cabecera.quote_in_usd ? formatearDolares : formatearMoneda
  // Presupuesto en pesos con precios en dólares: se ve el precio USD (editable) y el precio en pesos.
  const muestraConversion = preciosEnDolares && !cabecera.quote_in_usd

  const modificarLinea = (claveLocal: string, cambios: Partial<BorradorLinea>) =>
    alCambiarLineas((actuales) => actuales.map((linea) => (linea.claveLocal === claveLocal ? { ...linea, ...cambios } : linea)))

  async function elegirProducto(claveLocal: string, producto: RegistroElegido | null) {
    const precio = producto ? await obtenerPrecioProducto(producto.id) : { pesos: 0, dolares: 0 }
    modificarLinea(claveLocal, { producto, precioUnitario: precio.pesos, precioUsd: precio.dolares })
  }

  const agregarLinea = () =>
    alCambiarLineas((actuales) => [...actuales, { claveLocal: nuevaClaveLocal(), producto: null, cantidad: 1, precioUnitario: 0, precioUsd: 0 }])

  const quitarLinea = (claveLocal: string) =>
    alCambiarLineas((actuales) => actuales.filter((linea) => linea.claveLocal !== claveLocal))

  return (
    <section className="tarjeta vidrio">
      <h2>Productos</h2>
      <div className="tabla-contenedor">
        <table className="tabla tabla-lineas">
          <thead>
            <tr>
              <th>Producto</th>
              <th className="numero">Cantidad</th>
              {preciosEnDolares && <th className="numero">Precio USD</th>}
              {(!preciosEnDolares || muestraConversion) && <th className="numero">Precio unitario</th>}
              <th className="numero">Subtotal</th>
              <th>Entrega</th>
              {editable && <th aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody>
            {lineas.map((linea) => {
              const lineaGuardada = lineasGuardadas.find((guardada) => guardada.id === linea.id)
              const precio = precioDeLinea(linea, cabecera, preciosEnDolares)
              return (
                <tr key={linea.claveLocal}>
                  <td>
                    <SelectorRegistro
                      modelo="product.product"
                      dominio={[['sale_ok', '=', true]]}
                      valor={linea.producto}
                      alCambiar={(producto) => elegirProducto(linea.claveLocal, producto)}
                      deshabilitado={!editable}
                      textoGuia="Buscar producto…"
                    />
                  </td>
                  <td className="numero">
                    <input type="number" min={0} step="any" value={linea.cantidad} disabled={!editable}
                           aria-label="Cantidad"
                           onChange={(evento) => modificarLinea(linea.claveLocal, { cantidad: Number(evento.target.value) })} />
                  </td>
                  {preciosEnDolares ? (
                    <td className="numero">
                      <input type="number" min={0} step="0.01" value={linea.precioUsd} disabled={!editable}
                             aria-label="Precio USD"
                             onChange={(evento) => modificarLinea(linea.claveLocal, { precioUsd: Number(evento.target.value) })} />
                    </td>
                  ) : (
                    <td className="numero">
                      <input type="number" min={0} step="0.01" value={linea.precioUnitario} disabled={!editable}
                             aria-label="Precio unitario"
                             onChange={(evento) => modificarLinea(linea.claveLocal, { precioUnitario: Number(evento.target.value) })} />
                    </td>
                  )}
                  {muestraConversion && <td className="numero">{formatearMoneda(precio)}</td>}
                  <td className="numero">
                    {formatear(linea.cantidad * precio * (1 - porcentajeDescuento / 100))}
                  </td>
                  <td>{lineaGuardada ? formatearFecha(lineaGuardada.item_delivery_date) : <span className="texto-suave">al guardar</span>}</td>
                  {editable && (
                    <td>
                      <button type="button" className="boton-icono" aria-label="Quitar línea" onClick={() => quitarLinea(linea.claveLocal)}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                      </button>
                    </td>
                  )}
                </tr>
              )
            })}
            {!lineas.length && <tr><td colSpan={muestraConversion ? 7 : 6} className="celda-vacia">Sin productos.</td></tr>}
          </tbody>
        </table>
      </div>
      {editable ? (
        <button type="button" className="boton-secundario" onClick={agregarLinea}>+ Agregar producto</button>
      ) : (
        <p className="pista">Las líneas solo se editan mientras la venta es un presupuesto.</p>
      )}

      <dl className="totales">
        <dt>Subtotal</dt><dd>{formatear(totales.subtotal)}</dd>
        {porcentajeDescuento > 0 && <><dt>Descuento ({porcentajeDescuento}%)</dt><dd>−{formatear(totales.descuento)}</dd></>}
        {porcentajeImpuestos > 0 && <><dt>Impuestos ({porcentajeImpuestos}%)</dt><dd>{formatear(totales.impuestos)}</dd></>}
        <dt className="total">Total</dt><dd className="total">{formatear(totales.total)}</dd>
      </dl>
      {totales.esEstimado && <p className="pista derecha">Estimado: el total final lo calcula Odoo al guardar.</p>}
    </section>
  )
}
