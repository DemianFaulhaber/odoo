import { Insignia } from '../../../componentes/Insignia'
import type { EstadoStock } from '../api'
import { datosDeEstado } from '../configuracion'

export function InsigniaEstadoStock({ estado }: { estado: EstadoStock }) {
  const { titulo, tono } = datosDeEstado(estado)
  return <Insignia tono={tono} texto={titulo} />
}
