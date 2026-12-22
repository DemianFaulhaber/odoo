// Formatos para mostrar números y fechas como se usan en Argentina.

const formatoMoneda = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })
const formatoCantidad = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 })

const formatoDolares = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'USD' })

export const formatearMoneda = (importe: number) => formatoMoneda.format(importe)
export const formatearDolares = (importe: number) => formatoDolares.format(importe)
export const formatearCantidad = (cantidad: number) => formatoCantidad.format(cantidad)

/** "2026-12-09" o "2026-12-09 15:30:00" → "09/12/2026" */
export function formatearFecha(fecha: string | false | null | undefined) {
  if (!fecha) return '—'
  const [anio, mes, dia] = fecha.slice(0, 10).split('-')
  return `${dia}/${mes}/${anio}`
}

/** Fecha y hora UTC de Odoo ("2026-12-09 18:30:00") → hora local "09/12/2026 15:30". Armado a mano: no depende del idioma del navegador. */
export function formatearFechaHora(fechaUtc: string | false | null | undefined) {
  if (!fechaUtc) return '—'
  const fecha = new Date(fechaUtc.replace(' ', 'T') + 'Z')
  const dosCifras = (numero: number) => String(numero).padStart(2, '0')
  return `${dosCifras(fecha.getDate())}/${dosCifras(fecha.getMonth() + 1)}/${fecha.getFullYear()} ` +
    `${dosCifras(fecha.getHours())}:${dosCifras(fecha.getMinutes())}`
}

/** Hoy en la zona horaria local, "AAAA-MM-DD" (toISOString daría la fecha UTC: después de las 21 h, mañana). */
export function fechaDeHoy() {
  const hoy = new Date()
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
}

/** Suma días a una fecha "AAAA-MM-DD". Se calcula en UTC para no depender de la zona horaria. */
export function sumarDias(fecha: string, dias: number) {
  const resultado = new Date(`${fecha}T00:00:00Z`)
  resultado.setUTCDate(resultado.getUTCDate() + dias)
  return resultado.toISOString().slice(0, 10)
}
