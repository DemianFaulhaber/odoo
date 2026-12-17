// Lógica pura del formulario de venta (sin React ni llamadas a Odoo): fácil de leer y de probar.
import type { RegistroElegido } from '../../componentes/SelectorRegistro'
import { fechaDeHoy, sumarDias } from '../../utilidades/formato'
import type { BorradorLinea, ValoresVenta, Venta } from './api'

/** Campos de estado: siempre editables, son los que hacen avanzar o retroceder la venta. */
export const CAMPOS_DE_ESTADO = ['quotation_status', 'order_note_state', 'remito_status', 'bill_status']

/** Igual que QUOTATION_VALIDITY_DAYS en el backend: acá es para mostrar la sugerencia antes de guardar. */
const DIAS_DE_VALIDEZ = 10

export const vencimientoSugerido = (fechaDeCotizacion: string) =>
  fechaDeCotizacion ? sumarDias(fechaDeCotizacion, DIAS_DE_VALIDEZ) : false

/** Datos de cabecera mientras se editan. Las claves son los nombres de campo de Odoo. */
export type CabeceraVenta = {
  cliente: RegistroElegido | null
  date_order: string
  validity_date: string | false
  quote_in_usd: boolean
  usd_rate: number
  delivery_date: string | false
  delivery_method: string | false
  discount: number
  taxes: number
  quotation_status: string | false
  buy_order: string | false
  buy_order_number: number
  buy_order_date: string | false
  order_note_state: string | false
  order_note_date: string | false
  remito_status: string | false
  remito_number: string | false
  remito_date: string | false
  bill_status: string | false
  bill_number: number
  bill_date: string | false
}

export function cabeceraDesdeVenta(venta: Venta | undefined): CabeceraVenta {
  return {
    cliente: venta?.partner_id ? { id: venta.partner_id[0], nombre: venta.partner_id[1] } : null,
    date_order: venta?.date_order?.slice(0, 10) ?? fechaDeHoy(),
    validity_date: venta ? venta.validity_date : vencimientoSugerido(fechaDeHoy()),
    quote_in_usd: venta?.quote_in_usd ?? false,
    usd_rate: venta?.usd_rate ?? 0,
    delivery_date: venta?.delivery_date ?? false,
    delivery_method: venta?.delivery_method ?? false,
    discount: venta?.discount ?? 0,
    taxes: venta?.taxes ?? 21,
    quotation_status: venta?.quotation_status ?? 'confirmed',
    buy_order: venta?.buy_order ?? false,
    buy_order_number: venta?.buy_order_number ?? 0,
    buy_order_date: venta?.buy_order_date ?? false,
    order_note_state: venta?.order_note_state ?? false,
    order_note_date: venta?.order_note_date ?? false,
    remito_status: venta?.remito_status ?? false,
    remito_number: venta?.remito_number ?? false,
    remito_date: venta?.remito_date ?? false,
    bill_status: venta?.bill_status ?? false,
    bill_number: venta?.bill_number ?? 0,
    bill_date: venta?.bill_date ?? false,
  }
}

export function lineasDesdeVenta(venta: Venta | undefined): BorradorLinea[] {
  return (venta?.lineas ?? []).map((linea) => ({
    id: linea.id,
    claveLocal: String(linea.id),
    producto: linea.product_id ? { id: linea.product_id[0], nombre: linea.product_id[1] } : null,
    cantidad: linea.product_uom_qty,
    precioUnitario: linea.price_unit,
    precioUsd: linea.price_unit_usd,
  }))
}

/** Si las líneas toman su precio en dólares. Falso solo en ventas viejas, que siguen en pesos. */
export const usaPreciosEnDolares = (venta: Venta | undefined) => venta?.usd_pricing ?? true

/** Precio unitario en la moneda del presupuesto, igual que lo calcula el backend (USD × cotización, a centavos). */
export function precioDeLinea(linea: BorradorLinea, cabecera: CabeceraVenta, preciosEnDolares: boolean) {
  if (!preciosEnDolares) return linea.precioUnitario
  if (cabecera.quote_in_usd) return linea.precioUsd
  return Math.round(linea.precioUsd * cabecera.usd_rate * 100) / 100
}

/** Solo lo que cambió y se puede editar en la etapa actual, listo para mandar a Odoo. */
export function valoresCambiados(
  cabecera: CabeceraVenta,
  cabeceraGuardada: CabeceraVenta,
  esEditable: (campo: string) => boolean,
): ValoresVenta {
  const valores: ValoresVenta = {}
  for (const clave of Object.keys(cabecera) as (keyof CabeceraVenta)[]) {
    const valorActual = cabecera[clave]
    const valorGuardado = cabeceraGuardada[clave]
    if (clave === 'cliente') {
      const idActual = cabecera.cliente?.id ?? false
      if (esEditable('partner_id') && idActual !== (cabeceraGuardada.cliente?.id ?? false)) valores.partner_id = idActual
    } else if (esEditable(clave) && valorActual !== valorGuardado) {
      // date_order es fecha y hora en Odoo: se guarda al mediodía para no cambiar de día por la zona horaria.
      valores[clave] = clave === 'date_order' ? `${valorActual} 12:00:00` : valorActual
    }
  }
  // Al cambiar date_order el backend vuelve a sugerir el vencimiento: mandamos siempre el que se ve en pantalla.
  if ('date_order' in valores) valores.validity_date = cabecera.validity_date
  return valores
}

/** Compara líneas ignorando la clave local (que solo sirve para React). */
export function lineasDistintas(a: BorradorLinea[], b: BorradorLinea[]) {
  const sinClave = (lineas: BorradorLinea[]) => JSON.stringify(lineas.map(({ claveLocal: _clave, ...resto }) => resto))
  return sinClave(a) !== sinClave(b)
}

export type Totales = { subtotal: number; descuento: number; impuestos: number; total: number; esEstimado: boolean }

/** Totales del servidor si no hay cambios; si los hay, una estimación local hasta guardar. */
export function calcularTotales(
  venta: Venta | undefined, hayCambios: boolean, lineas: BorradorLinea[], cabecera: CabeceraVenta, preciosEnDolares: boolean,
): Totales {
  if (venta && !hayCambios) {
    return {
      subtotal: venta.amount_untaxed_before_discount,
      descuento: venta.amount_discount,
      impuestos: venta.amount_tax,
      total: venta.amount_total,
      esEstimado: false,
    }
  }
  const subtotal = lineas.reduce((suma, linea) => suma + (linea.producto ? linea.cantidad * precioDeLinea(linea, cabecera, preciosEnDolares) : 0), 0)
  const descuento = subtotal * (cabecera.discount / 100)
  const impuestos = (subtotal - descuento) * (cabecera.taxes / 100)
  return { subtotal, descuento, impuestos, total: subtotal - descuento + impuestos, esEstimado: true }
}
