// Todo lo que el módulo de inventario le pide a Odoo (métodos de index_inventory en product.template).
import { urlImagen } from '../../odoo/enlaces'
import { llamarMetodo } from '../../odoo/orm'

export type TipoInventario = 'finished' | 'semi' | 'raw'
export type EstadoStock = 'undefined' | 'out' | 'low' | 'mid' | 'ok' | 'excess'

/** Un ítem tal como lo devuelve inventory_overview. */
export type ItemInventario = {
  id: number
  name: string
  code: string
  measure: string
  uom: string
  used_for: string
  supplier: string
  lead_time: string
  /** Precio unitario en dólares */
  price: number
  qty: number
  min: number
  max: number
  in_process: number
  process_ref: string
  state: EstadoStock
  suggested: number
  /** Versión de la imagen, o '' si no tiene. La imagen en sí se pide con urlImagenItem. */
  image: string
}

/** Campos que se pueden editar desde la app (el backend valida la misma lista). */
export type ValoresItem = Partial<{
  name: string
  default_code: string
  inventory_measure: string
  inventory_used_for: string
  inventory_supplier: string
  inventory_lead_time: string
  inventory_price: number
  stock_min: number
  stock_max: number
  qty_in_process: number
  process_ref: string
}>

export type MovimientoHistorial = { date: string; qty: number; reason: string; user: string }

export type InformeImportacion = {
  rows: number
  created: number
  updated: number
  linked: number
  adjusted: number
  missing: number
  dry_run: boolean
  warnings: { row: string; message: string }[]
}

const MODELO = 'product.template'

export const listarItems = (tipo: TipoInventario) =>
  llamarMetodo<ItemInventario[]>(MODELO, 'inventory_overview', [tipo])

export const crearItem = (tipo: TipoInventario, valores: ValoresItem) =>
  llamarMetodo<ItemInventario>(MODELO, 'inventory_create', [tipo, valores])

export const actualizarItem = (idItem: number, valores: ValoresItem) =>
  llamarMetodo<ItemInventario>(MODELO, 'inventory_update', [[idItem], valores])

export const urlImagenItem = (item: ItemInventario, tamano: 128 | 512 | 1920) =>
  urlImagen(MODELO, item.id, tamano, item.image)

/** Carga o reemplaza la imagen; con null la quita. */
export const guardarImagen = async (idItem: number, archivo: File | null) =>
  llamarMetodo<ItemInventario>(MODELO, 'inventory_update', [
    [idItem], { image_1920: archivo ? await archivoEnBase64(archivo) : false },
  ])

/** Recuento: fija el stock en la cantidad contada. */
export const fijarCantidad = (idItem: number, cantidad: number, motivo?: string) =>
  llamarMetodo<ItemInventario>(MODELO, 'inventory_set_quantity', [[idItem], cantidad, motivo || null])

/** Entrada (positivo) o salida (negativo). */
export const sumarCantidad = (idItem: number, diferencia: number, motivo?: string) =>
  llamarMetodo<ItemInventario>(MODELO, 'inventory_add_quantity', [[idItem], diferencia, motivo || null])

export const obtenerHistorial = (idItem: number) =>
  llamarMetodo<MovimientoHistorial[]>(MODELO, 'inventory_history', [[idItem]])

/** Descarga la planilla de inventario (los tres tipos, con los datos actuales) para completar y volver a importar. */
export async function descargarPlanilla() {
  const { filename, content } = await llamarMetodo<{ filename: string; content: string }>(MODELO, 'inventory_export_xlsx')
  const bytes = Uint8Array.from(atob(content), (caracter) => caracter.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }))
  Object.assign(document.createElement('a'), { href: url, download: filename }).click()
  URL.revokeObjectURL(url)
}

/** Sube la planilla .xlsx. Con soloVistaPrevia no se guarda nada: devuelve qué pasaría. */
export async function importarPlanilla(tipo: TipoInventario, archivo: File, soloVistaPrevia: boolean) {
  return llamarMetodo<InformeImportacion>(MODELO, 'inventory_import_xlsx', [tipo, await archivoEnBase64(archivo)], {
    dry_run: soloVistaPrevia,
  })
}

async function archivoEnBase64(archivo: File) {
  const bytes = new Uint8Array(await archivo.arrayBuffer())
  let binario = ''
  // De a pedazos: String.fromCharCode con millones de argumentos rompe la pila.
  for (let inicio = 0; inicio < bytes.length; inicio += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(inicio, inicio + 0x8000))
  }
  return btoa(binario)
}
