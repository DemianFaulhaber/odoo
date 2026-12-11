import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Campo } from '../../../componentes/Campo'
import { fijarCantidad, type ItemInventario, sumarCantidad } from '../api'

type TipoMovimiento = 'entrada' | 'salida' | 'recuento'

const TIPOS_MOVIMIENTO: { valor: TipoMovimiento; titulo: string; ayuda: string }[] = [
  { valor: 'entrada', titulo: 'Entrada', ayuda: 'Suma al stock (compra, producción terminada…)' },
  { valor: 'salida', titulo: 'Salida', ayuda: 'Resta del stock (consumo, entrega…)' },
  { valor: 'recuento', titulo: 'Recuento', ayuda: 'Fija el stock contado físicamente' },
]

/** Acepta coma o punto decimal: "35,25" → 35.25 */
const leerNumero = (texto: string) => Number(texto.trim().replace(',', '.'))

type Props = {
  idItem: number
  alRegistrar: (item: ItemInventario) => void
  alFallar: (error: unknown) => void
}

export function FormularioMovimiento({ idItem, alRegistrar, alFallar }: Props) {
  const [tipoMovimiento, setTipoMovimiento] = useState<TipoMovimiento>('entrada')
  const [cantidadEscrita, setCantidadEscrita] = useState('')
  const [motivo, setMotivo] = useState('')

  const cantidad = leerNumero(cantidadEscrita)
  const cantidadValida = cantidadEscrita.trim() !== '' && !Number.isNaN(cantidad) &&
    (tipoMovimiento === 'recuento' || cantidad > 0)

  const registrar = useMutation({
    mutationFn: () => {
      if (tipoMovimiento === 'recuento') return fijarCantidad(idItem, cantidad, motivo)
      return sumarCantidad(idItem, tipoMovimiento === 'entrada' ? cantidad : -cantidad, motivo)
    },
    onSuccess: (item) => {
      alRegistrar(item)
      setCantidadEscrita('')
      setMotivo('')
    },
    onError: alFallar,
  })

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (cantidadValida) registrar.mutate()
  }

  return (
    <form onSubmit={enviar}>
      <div className="segmentado" role="radiogroup" aria-label="Tipo de movimiento">
        {TIPOS_MOVIMIENTO.map((opcion) => (
          <button
            key={opcion.valor}
            type="button"
            role="radio"
            aria-checked={tipoMovimiento === opcion.valor}
            className={tipoMovimiento === opcion.valor ? 'activo' : ''}
            title={opcion.ayuda}
            onClick={() => setTipoMovimiento(opcion.valor)}
          >
            {opcion.titulo}
          </button>
        ))}
      </div>
      <div className="fila-movimiento">
        <Campo etiqueta={tipoMovimiento === 'recuento' ? 'Cantidad contada' : 'Cantidad'}>
          <input inputMode="decimal" value={cantidadEscrita} onChange={(evento) => setCantidadEscrita(evento.target.value)} placeholder="0" />
        </Campo>
        <Campo etiqueta="Motivo (opcional)">
          <input value={motivo} onChange={(evento) => setMotivo(evento.target.value)} placeholder="Ej. OC 123, OP 260518, consumo línea MIVI" />
        </Campo>
        <button className="boton-primario" disabled={!cantidadValida || registrar.isPending}>
          {registrar.isPending ? 'Guardando…' : 'Registrar'}
        </button>
      </div>
    </form>
  )
}
