import type { ReactNode } from 'react'
import { formatearCantidad, formatearDolares } from '../../utilidades/formato'
import { type ItemInventario, type TipoInventario, urlImagenItem } from './api'
import { InsigniaEstadoStock } from './componentes/InsigniaEstadoStock'
import { datosDeTipo } from './configuracion'

export type CriterioOrden = 'nombre' | 'stock' | 'estado' | 'sugerido'

export type Columna = {
  clave: string
  titulo: string
  esNumero?: boolean
  ordenarPor?: CriterioOrden
  mostrar: (item: ItemInventario) => ReactNode
}

const mostrarONada = (valor: string) => valor || '—'
const cantidadONada = (cantidad: number) => (cantidad ? formatearCantidad(cantidad) : '—')

const imagen: Columna = {
  clave: 'image', titulo: 'Imagen',
  mostrar: (item) => (item.image
    ? <img className="miniatura" src={urlImagenItem(item, 128)} alt="" loading="lazy" />
    : <span className="miniatura" aria-hidden="true" />),
}

/** Columnas de la tabla según el tipo: la imagen y las mismas de cada planilla de Depósito. */
export function columnasDe(tipo: TipoInventario): Columna[] {
  const columnasDeStock: Columna[] = [
    {
      clave: 'price', titulo: 'Precio USD', esNumero: true,
      mostrar: (item) => (item.price ? formatearDolares(item.price) : '—'),
    },
    {
      clave: 'qty', titulo: 'Stock', esNumero: true, ordenarPor: 'stock',
      mostrar: (item) => <span className={item.qty < 0 ? 'negativo' : ''}>{formatearCantidad(item.qty)}</span>,
    },
    { clave: 'min', titulo: 'Mín', esNumero: true, mostrar: (item) => cantidadONada(item.min) },
    { clave: 'max', titulo: 'Máx', esNumero: true, mostrar: (item) => cantidadONada(item.max) },
  ]
  const enProceso: Columna = {
    clave: 'in_process', titulo: 'En proceso', esNumero: true,
    mostrar: (item) => (item.in_process
      ? <>{formatearCantidad(item.in_process)}{item.process_ref && <span className="texto-suave chico"> · {item.process_ref}</span>}</>
      : '—'),
  }
  const estado: Columna = {
    clave: 'state', titulo: 'Estado', ordenarPor: 'estado', mostrar: (item) => <InsigniaEstadoStock estado={item.state} />,
  }
  const sugerido: Columna = {
    clave: 'suggested', titulo: datosDeTipo(tipo).tituloSugerido, esNumero: true, ordenarPor: 'sugerido',
    mostrar: (item) => (item.suggested ? <strong>{formatearCantidad(item.suggested)}</strong> : <span className="texto-suave">—</span>),
  }

  if (tipo === 'finished') {
    return [
      imagen,
      { clave: 'name', titulo: 'Producto', ordenarPor: 'nombre', mostrar: (item) => item.name },
      { clave: 'measure', titulo: 'Medida', mostrar: (item) => mostrarONada(item.measure) },
      { clave: 'code', titulo: 'Código', mostrar: (item) => <code>{mostrarONada(item.code)}</code> },
      ...columnasDeStock, enProceso, estado, sugerido,
    ]
  }
  if (tipo === 'semi') {
    return [
      imagen,
      { clave: 'used_for', titulo: 'Para', mostrar: (item) => mostrarONada(item.used_for) },
      { clave: 'name', titulo: 'Insumo', ordenarPor: 'nombre', mostrar: (item) => item.name },
      { clave: 'uom', titulo: 'Unidad', mostrar: (item) => item.uom },
      ...columnasDeStock, enProceso, estado, sugerido,
    ]
  }
  return [
    imagen,
    { clave: 'name', titulo: 'Descripción', ordenarPor: 'nombre', mostrar: (item) => item.name },
    { clave: 'used_for', titulo: 'Se usa en', mostrar: (item) => mostrarONada(item.used_for) },
    { clave: 'supplier', titulo: 'Proveedor', mostrar: (item) => mostrarONada(item.supplier) },
    { clave: 'uom', titulo: 'Unidad', mostrar: (item) => item.uom },
    ...columnasDeStock, estado, sugerido,
    { clave: 'lead_time', titulo: 'Reposición', mostrar: (item) => mostrarONada(item.lead_time) },
  ]
}
