import type { ItemInventario, TipoInventario } from './api'
import { datosDeEstado } from './configuracion'

/** Descarga los ítems visibles como CSV (separado por ; para que Excel en castellano lo abra bien). */
export function exportarCsv(tipo: TipoInventario, items: ItemInventario[]) {
  const encabezados = [
    'Nombre', 'Código', 'Medida', 'Unidad', 'Se usa en', 'Proveedor', 'Precio USD', 'Stock', 'Mínimo', 'Máximo',
    'En proceso', 'Ref. proceso', 'Estado', 'Sugerido', 'Reposición',
  ]
  const filas = items.map((item) => [
    item.name, item.code, item.measure, item.uom, item.used_for, item.supplier, item.price, item.qty, item.min, item.max,
    item.in_process, item.process_ref, datosDeEstado(item.state).titulo, item.suggested, item.lead_time,
  ])
  const entreComillas = (valor: unknown) => `"${String(valor ?? '').replace(/"/g, '""')}"`
  const contenido = [encabezados, ...filas].map((fila) => fila.map(entreComillas).join(';')).join('\r\n')

  // El BOM (﻿) hace que Excel reconozca los acentos.
  const url = URL.createObjectURL(new Blob(['﻿' + contenido], { type: 'text/csv;charset=utf-8' }))
  const enlace = Object.assign(document.createElement('a'), {
    href: url,
    download: `inventario-${tipo}-${new Date().toISOString().slice(0, 10)}.csv`,
  })
  enlace.click()
  URL.revokeObjectURL(url)
}
