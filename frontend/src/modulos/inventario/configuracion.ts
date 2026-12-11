import type { Tono } from '../../componentes/Insignia'
import type { EstadoStock, TipoInventario } from './api'

export const TIPOS_INVENTARIO: { tipo: TipoInventario; titulo: string; tituloSugerido: string; planilla: string }[] = [
  {
    tipo: 'finished',
    titulo: 'Productos terminados',
    tituloSugerido: 'Sugerido a completar',
    planilla: 'Deposito/Stock de Productos Terminados/Stock productos terminados.xlsx',
  },
  {
    tipo: 'semi',
    titulo: 'Semielaborados',
    tituloSugerido: 'Sugerido a OP',
    planilla: 'Deposito/Stock de Semielaborados/Semi elaborado.xlsx',
  },
  {
    tipo: 'raw',
    titulo: 'Materia prima',
    tituloSugerido: 'Sugerido a comprar',
    planilla: 'Deposito/Stock de Insumos/Stock Materia prima.xlsx',
  },
]

export const datosDeTipo = (tipo: TipoInventario) => TIPOS_INVENTARIO.find((dato) => dato.tipo === tipo)!

/** Estados en el orden de las tarjetas. La regla de cálculo está en el backend (compute_stock_state). */
export const ESTADOS_STOCK: { estado: EstadoStock; titulo: string; tono: Tono }[] = [
  { estado: 'out', titulo: 'Sin stock', tono: 'peligro' },
  { estado: 'low', titulo: 'Bajo mínimo', tono: 'peligro' },
  { estado: 'mid', titulo: 'Rango medio', tono: 'alerta' },
  { estado: 'ok', titulo: 'Óptimo', tono: 'ok' },
  { estado: 'excess', titulo: 'Excedente', tono: 'info' },
  { estado: 'undefined', titulo: 'Sin definir', tono: 'neutro' },
]

export const datosDeEstado = (estado: EstadoStock) => ESTADOS_STOCK.find((dato) => dato.estado === estado)!

/** Para ordenar por urgencia: primero lo que falta. */
export const URGENCIA_DE_ESTADO: Record<EstadoStock, number> = { out: 0, low: 1, mid: 2, undefined: 3, ok: 4, excess: 5 }
