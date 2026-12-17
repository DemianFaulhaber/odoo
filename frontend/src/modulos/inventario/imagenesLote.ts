// Lógica pura de la carga de imágenes en lote: a qué ítem corresponde cada archivo según su nombre.
import type { ItemInventario } from './api'

export type MotivoCoincidencia = 'id' | 'codigo' | 'nombre' | 'ambigua' | 'ninguna' | 'manual'

export type Coincidencia = { idItem: number | null; motivo: MotivoCoincidencia }

/** "Unión Doble_1-2\".JPG" → "union doble 1 2": sin acentos, mayúsculas ni signos. */
export function normalizar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const sinExtension = (nombreArchivo: string) => nombreArchivo.replace(/\.[^.]+$/, '')

/** Agrupa los ítems por una o más claves normalizadas (un ítem puede tener varias). */
function indicePor(items: ItemInventario[], claves: (item: ItemInventario) => string[]) {
  const indice = new Map<string, Set<number>>()
  for (const item of items) {
    for (const clave of claves(item).map(normalizar).filter(Boolean)) {
      if (!indice.has(clave)) indice.set(clave, new Set())
      indice.get(clave)!.add(item.id)
    }
  }
  return indice
}

/**
 * Devuelve una función que, dado un nombre de archivo, encuentra su ítem. Prueba en orden:
 * 1. el código del ítem ("UDHH1N.jpg"), si no está repetido;
 * 2. el ID de la planilla al principio del nombre ("123.jpg", "123 - Capuchón.png");
 * 3. el nombre del ítem, solo o con su medida o destino ("Capuchones Flexible 1-2.jpg").
 * Si más de un ítem coincide, no elige: queda para elegir a mano.
 */
export function crearBuscadorDeItems(items: ItemInventario[]) {
  const porId = new Set(items.map((item) => item.id))
  const porCodigo = indicePor(items, (item) => [item.code])
  const porNombre = indicePor(items, (item) => [
    item.name,
    `${item.name} ${item.measure}`,
    `${item.name} ${item.used_for}`,
    `${item.used_for} ${item.name}`,
  ])

  return (nombreArchivo: string): Coincidencia => {
    const base = normalizar(sinExtension(nombreArchivo))
    const porElCodigo = porCodigo.get(base)
    if (porElCodigo?.size === 1) return { idItem: [...porElCodigo][0], motivo: 'codigo' }

    const id = Number(/^(\d+)(?: |$)/.exec(base)?.[1])
    if (porId.has(id)) return { idItem: id, motivo: 'id' }

    const porElNombre = porNombre.get(base)
    if (porElNombre?.size === 1) return { idItem: [...porElNombre][0], motivo: 'nombre' }

    return { idItem: null, motivo: porElCodigo || porElNombre ? 'ambigua' : 'ninguna' }
  }
}

/** Texto para elegir un ítem en una lista: nombre y lo que lo distingue de otros con el mismo nombre. */
export function etiquetaDeItem(item: ItemInventario) {
  const detalle = [item.measure, item.used_for, item.code].filter(Boolean).join(' · ')
  return `${item.name}${detalle ? ` (${detalle})` : ''} · ID ${item.id}`
}
