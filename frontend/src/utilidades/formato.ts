// Formatos para mostrar números y fechas como se usan en Argentina.

const formatoMoneda = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })
const formatoCantidad = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 })

export const formatearMoneda = (importe: number) => formatoMoneda.format(importe)
export const formatearCantidad = (cantidad: number) => formatoCantidad.format(cantidad)

/** "2026-12-09" o "2026-12-09 15:30:00" → "09/12/2026" */
export function formatearFecha(fecha: string | false | null | undefined) {
  if (!fecha) return '—'
  const [anio, mes, dia] = fecha.slice(0, 10).split('-')
  return `${dia}/${mes}/${anio}`
}

/** Fecha y hora UTC de Odoo ("2026-12-09 18:30:00") → hora local. */
export function formatearFechaHora(fechaUtc: string | false | null | undefined) {
  if (!fechaUtc) return '—'
  return new Date(fechaUtc.replace(' ', 'T') + 'Z').toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
}

export const fechaDeHoy = () => new Date().toISOString().slice(0, 10)
