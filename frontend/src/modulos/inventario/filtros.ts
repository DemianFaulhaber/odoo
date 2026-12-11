import type { EstadoStock, ItemInventario } from './api'
import type { CriterioOrden } from './columnas'
import { URGENCIA_DE_ESTADO } from './configuracion'

/** "reponer" = todo lo que tiene cantidad sugerida, sin importar el estado. */
export type FiltroEstado = EstadoStock | 'reponer' | null
export type Orden = { criterio: CriterioOrden | null; descendente: boolean }

export function contarPorEstado(items: ItemInventario[]) {
  const cantidades: Record<string, number> = { reponer: 0 }
  for (const item of items) {
    cantidades[item.state] = (cantidades[item.state] ?? 0) + 1
    if (item.suggested > 0) cantidades.reponer += 1
  }
  return cantidades
}

function coincideConFiltro(item: ItemInventario, filtroEstado: FiltroEstado, textoBuscado: string) {
  if (filtroEstado === 'reponer' && !(item.suggested > 0)) return false
  if (filtroEstado && filtroEstado !== 'reponer' && item.state !== filtroEstado) return false
  if (!textoBuscado) return true
  return [item.name, item.code, item.measure, item.used_for, item.supplier, item.process_ref]
    .some((valor) => valor.toLowerCase().includes(textoBuscado))
}

function valorParaOrdenar(item: ItemInventario, criterio: CriterioOrden): string | number {
  switch (criterio) {
    case 'nombre': return item.name.toLowerCase()
    case 'estado': return URGENCIA_DE_ESTADO[item.state]
    case 'stock': return item.qty
    case 'sugerido': return item.suggested
  }
}

export function filtrarYOrdenar(items: ItemInventario[], filtroEstado: FiltroEstado, texto: string, orden: Orden) {
  const textoBuscado = texto.trim().toLowerCase()
  const filtrados = items.filter((item) => coincideConFiltro(item, filtroEstado, textoBuscado))
  const { criterio } = orden
  if (!criterio) return filtrados
  return filtrados.sort((a, b) => {
    const [valorA, valorB] = [valorParaOrdenar(a, criterio), valorParaOrdenar(b, criterio)]
    const comparacion = valorA < valorB ? -1 : valorA > valorB ? 1 : 0
    return orden.descendente ? -comparacion : comparacion
  })
}

/** Clic en un encabezado: ascendente → descendente → sin orden. */
export function siguienteOrden(actual: Orden, criterio: CriterioOrden): Orden {
  if (actual.criterio !== criterio) return { criterio, descendente: false }
  return actual.descendente ? { criterio: null, descendente: false } : { criterio, descendente: true }
}
