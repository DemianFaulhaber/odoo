// Todo lo que el módulo de ventas le pide a Odoo (modelo sale.order de sale_extension).
import { Comando, type Dominio, llamarMetodo, buscarYLeer, contar, leer, type MuchosAUno } from '../../odoo/orm'

export type EtapaVenta = 'quotation' | 'sale_order' | 'remito' | 'bill'
export const ETAPAS: EtapaVenta[] = ['quotation', 'sale_order', 'remito', 'bill']

export type ResumenVenta = {
  id: number
  name: string
  partner_id: MuchosAUno
  date_order: string
  delivery_date: string | false
  amount_total: number
  quote_in_usd: boolean
  sale_status: EtapaVenta
  quotation_status: string
  order_note_state: string | false
  remito_status: string | false
  bill_status: string | false
}

export type LineaVenta = {
  id: number
  product_id: MuchosAUno
  product_uom_qty: number
  price_unit: number
  price_unit_usd: number
  item_delivery_date: string | false
  display_type: string | false
}

export type Venta = ResumenVenta & {
  validity_date: string | false
  /** Falso solo en ventas anteriores a los precios en dólares: esas siguen con su precio en pesos. */
  usd_pricing: boolean
  quote_in_usd: boolean
  usd_rate: number
  usd_rate_date: string | false
  delivery_method: string | false
  discount: number
  taxes: number
  amount_untaxed_before_discount: number
  amount_discount: number
  amount_tax: number
  order_note_id: string | false
  buy_order: string | false
  buy_order_number: number
  buy_order_date: string | false
  order_note_date: string | false
  remito_number: string | false
  remito_date: string | false
  bill_number: number
  bill_date: string | false
  order_line: number[]
  lineas: LineaVenta[]
}

const CAMPOS_RESUMEN = [
  'name', 'partner_id', 'date_order', 'delivery_date', 'amount_total', 'quote_in_usd',
  'sale_status', 'quotation_status', 'order_note_state', 'remito_status', 'bill_status',
]
const CAMPOS_VENTA = [
  ...CAMPOS_RESUMEN,
  'validity_date', 'usd_pricing', 'usd_rate', 'usd_rate_date',
  'delivery_method', 'discount', 'taxes', 'amount_untaxed_before_discount', 'amount_discount', 'amount_tax',
  'order_note_id', 'buy_order', 'buy_order_number', 'buy_order_date', 'order_note_date',
  'remito_number', 'remito_date', 'bill_number', 'bill_date', 'order_line',
]
const CAMPOS_LINEA = ['product_id', 'product_uom_qty', 'price_unit', 'price_unit_usd', 'item_delivery_date', 'display_type']

// --- Lectura ----------------------------------------------------------------------

export type FiltroVentas = { etapa?: EtapaVenta; texto?: string; pagina: number; tamanoPagina: number }

export async function listarVentas({ etapa, texto, pagina, tamanoPagina }: FiltroVentas) {
  const dominio: Dominio = []
  if (etapa) dominio.push(['sale_status', '=', etapa])
  if (texto) {
    dominio.push('|', '|', ['name', 'ilike', texto], ['partner_id', 'ilike', texto], ['order_note_id', 'ilike', texto])
  }
  const [ventas, total] = await Promise.all([
    buscarYLeer<ResumenVenta>('sale.order', dominio, CAMPOS_RESUMEN, {
      limit: tamanoPagina,
      offset: (pagina - 1) * tamanoPagina,
      order: 'id desc',
    }),
    contar('sale.order', dominio),
  ])
  return { ventas, total }
}

export type ActualizacionCotizacion = {
  updated: boolean
  rate: number | false
  previous: number | false
  date: string | false
  error: string | false
}

/**
 * Al abrir un presupuesto en pesos no aprobado, el backend le pone la cotización del día
 * (y recalcula los precios). En cualquier otro caso no hace nada.
 */
export const actualizarCotizacion = (idVenta: number) =>
  llamarMetodo<ActualizacionCotizacion>('sale.order', 'action_refresh_usd_rate', [[idVenta]])

/** Dólar oficial BNA (venta) de hoy, para estimar precios de un presupuesto que todavía no se guardó. */
export const obtenerCotizacionDelDia = () =>
  llamarMetodo<{ rate: number; date: string }>('sale.order', 'get_usd_rate')

export async function obtenerVenta(idVenta: number): Promise<Venta> {
  const [venta] = await leer<Omit<Venta, 'lineas'>>('sale.order', [idVenta], CAMPOS_VENTA)
  if (!venta) throw new Error('La venta no existe o no tenés acceso.')
  const lineas = await leer<LineaVenta>('sale.order.line', venta.order_line, CAMPOS_LINEA)
  // Las secciones y notas (display_type) no se editan desde acá.
  return { ...venta, lineas: lineas.filter((linea) => !linea.display_type) }
}

/** Qué campos se pueden editar en cada etapa. La regla vive en el backend (STAGE_EDITABLE_FIELDS). */
export function obtenerCamposEditablesPorEtapa() {
  return llamarMetodo<Record<EtapaVenta, string[]>>('sale.order', 'get_stage_rules')
}

export type OpcionesDeSeleccion = Record<string, [string, string][]>

/** Opciones de los campos de selección, con las etiquetas traducidas que define el backend. */
export async function obtenerOpcionesDeSeleccion(): Promise<OpcionesDeSeleccion> {
  const campos = await llamarMetodo<Record<string, { selection?: [string, string][] }>>(
    'sale.order', 'fields_get',
    [['sale_status', 'quotation_status', 'order_note_state', 'remito_status', 'bill_status', 'delivery_method', 'buy_order']],
    { attributes: ['selection'] },
  )
  return Object.fromEntries(Object.entries(campos).map(([nombre, campo]) => [nombre, campo.selection ?? []]))
}

/** Precio de lista en pesos (ventas viejas) y Precio (USD) del ítem de inventario. */
export async function obtenerPrecioProducto(idProducto: number) {
  const [producto] = await leer<{ lst_price: number; inventory_price: number }>(
    'product.product', [idProducto], ['lst_price', 'inventory_price'],
  )
  return { pesos: producto?.lst_price ?? 0, dolares: producto?.inventory_price ?? 0 }
}

// --- Escritura ------------------------------------------------------------------------

/** Una línea mientras se edita en el formulario. */
export type BorradorLinea = {
  /** id en Odoo si la línea ya existe; undefined si es nueva. */
  id?: number
  claveLocal: string
  producto: { id: number; nombre: string } | null
  cantidad: number
  /** En pesos; en ventas con precios en dólares lo calcula el backend (USD × cotización). */
  precioUnitario: number
  precioUsd: number
}

/**
 * Compara las líneas editadas con las guardadas y arma los comandos para Odoo.
 * Con precios en dólares se manda solo el precio USD: el precio final lo calcula el backend.
 */
export function comandosDeLineas(lineasGuardadas: LineaVenta[], borradores: BorradorLinea[], preciosEnDolares: boolean) {
  const comandos: unknown[] = []
  const idsQueQuedan = new Set(borradores.map((borrador) => borrador.id).filter(Boolean))
  for (const linea of lineasGuardadas) {
    if (!idsQueQuedan.has(linea.id)) comandos.push(Comando.borrar(linea.id))
  }
  for (const borrador of borradores) {
    if (!borrador.producto) continue
    const valores = {
      product_id: borrador.producto.id,
      product_uom_qty: borrador.cantidad,
      ...(preciosEnDolares ? { price_unit_usd: borrador.precioUsd } : { price_unit: borrador.precioUnitario }),
    }
    if (!borrador.id) {
      comandos.push(Comando.crear(valores))
      continue
    }
    const guardada = lineasGuardadas.find((linea) => linea.id === borrador.id)
    const cambio =
      !guardada ||
      (guardada.product_id && guardada.product_id[0]) !== borrador.producto.id ||
      guardada.product_uom_qty !== borrador.cantidad ||
      (preciosEnDolares ? guardada.price_unit_usd !== borrador.precioUsd : guardada.price_unit !== borrador.precioUnitario)
    if (cambio) comandos.push(Comando.actualizar(borrador.id, valores))
  }
  return comandos
}

export type ValoresVenta = Record<string, unknown>

export const crearVenta = (valores: ValoresVenta) => llamarMetodo<number>('sale.order', 'create', [valores])

export async function actualizarVenta(idVenta: number, valores: ValoresVenta) {
  if (Object.keys(valores).length) await llamarMetodo<boolean>('sale.order', 'write', [[idVenta], valores])
}
