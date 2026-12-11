import { ESTADOS_STOCK } from '../configuracion'
import type { FiltroEstado } from '../filtros'

type Props = {
  cantidades: Record<string, number>
  filtroActivo: FiltroEstado
  alFiltrar: (estado: Exclude<FiltroEstado, null>) => void
}

/** Un contador por estado; al tocarlo filtra la tabla (y al tocarlo de nuevo, saca el filtro). */
export function TarjetasDeEstado({ cantidades, filtroActivo, alFiltrar }: Props) {
  const tarjetas = [
    { clave: 'reponer' as const, titulo: 'Para reponer', tono: 'acento' },
    ...ESTADOS_STOCK.map(({ estado, titulo, tono }) => ({ clave: estado, titulo, tono })),
  ]
  return (
    <div className="tarjetas-estado" role="group" aria-label="Filtrar por estado">
      {tarjetas.map((tarjeta) => (
        <button
          key={tarjeta.clave}
          type="button"
          className={`tarjeta-estado vidrio tono-${tarjeta.tono} ${filtroActivo === tarjeta.clave ? 'activa' : ''}`}
          aria-pressed={filtroActivo === tarjeta.clave}
          onClick={() => alFiltrar(tarjeta.clave)}
        >
          <span className="tarjeta-estado-cantidad">{cantidades[tarjeta.clave] ?? 0}</span>
          <span>{tarjeta.titulo}</span>
        </button>
      ))}
    </div>
  )
}
