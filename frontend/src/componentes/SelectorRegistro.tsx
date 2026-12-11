import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePosicionFlotante } from '../hooks/usePosicionFlotante'
import { buscarPorNombre, type Dominio } from '../odoo/orm'

/** Cuántas opciones trae cada búsqueda (la lista se scrollea; escribiendo más se afina). */
const RESULTADOS_POR_BUSQUEDA = 20

export type RegistroElegido = { id: number; nombre: string }

type Props = {
  modelo: string
  valor: RegistroElegido | null
  alCambiar: (valor: RegistroElegido | null) => void
  dominio?: Dominio
  deshabilitado?: boolean
  textoGuia?: string
}

/** Autocompletar para elegir un registro de otro modelo (cliente, producto…), como los many2one de Odoo. */
export function SelectorRegistro({ modelo, valor, alCambiar, dominio = [], deshabilitado, textoGuia }: Props) {
  const [texto, setTexto] = useState(valor?.nombre ?? '')
  const [abierto, setAbierto] = useState(false)
  const [textoBuscado, setTextoBuscado] = useState('')
  const [indiceActivo, setIndiceActivo] = useState(0)
  const idLista = useId()
  const contenedor = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const mostrarLista = abierto && !deshabilitado
  const posicionLista = usePosicionFlotante(contenedor, mostrarLista)

  useEffect(() => setTexto(valor?.nombre ?? ''), [valor?.id, valor?.nombre])

  // Espera 200 ms sin teclear antes de buscar, para no consultar en cada letra.
  useEffect(() => {
    const temporizador = setTimeout(() => setTextoBuscado(texto), 200)
    return () => clearTimeout(temporizador)
  }, [texto])

  useEffect(() => {
    // La lista está fuera del contenedor (portal), así que un clic en ella tampoco cuenta como "afuera".
    const cerrarAlHacerClicAfuera = (evento: MouseEvent) => {
      const destino = evento.target as Node
      if (!contenedor.current?.contains(destino) && !lista.current?.contains(destino)) setAbierto(false)
    }
    document.addEventListener('mousedown', cerrarAlHacerClicAfuera)
    return () => document.removeEventListener('mousedown', cerrarAlHacerClicAfuera)
  }, [])

  const { data: opciones = [], isFetching } = useQuery({
    queryKey: ['buscar-por-nombre', modelo, textoBuscado, dominio],
    queryFn: () => buscarPorNombre(modelo, textoBuscado, dominio, RESULTADOS_POR_BUSQUEDA),
    enabled: abierto && !deshabilitado,
  })

  // Con las flechas, la opción marcada siempre queda a la vista dentro de la lista.
  useEffect(() => {
    lista.current?.children[indiceActivo]?.scrollIntoView({ block: 'nearest' })
  }, [indiceActivo])

  const elegir = (opcion: [number, string] | undefined) => {
    if (!opcion) return
    alCambiar({ id: opcion[0], nombre: opcion[1] })
    setTexto(opcion[1])
    setAbierto(false)
  }

  return (
    <div className="selector-registro" ref={contenedor}>
      <input
        role="combobox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        value={texto}
        disabled={deshabilitado}
        placeholder={textoGuia}
        onFocus={() => setAbierto(true)}
        onChange={(evento) => {
          setTexto(evento.target.value)
          setAbierto(true)
          setIndiceActivo(0)
          if (!evento.target.value) alCambiar(null)
        }}
        onKeyDown={(evento) => {
          if (evento.key === 'ArrowDown') { evento.preventDefault(); setIndiceActivo((i) => Math.min(i + 1, opciones.length - 1)) }
          if (evento.key === 'ArrowUp') { evento.preventDefault(); setIndiceActivo((i) => Math.max(i - 1, 0)) }
          if (evento.key === 'Enter' && abierto) { evento.preventDefault(); elegir(opciones[indiceActivo]) }
          if (evento.key === 'Escape') setAbierto(false)
        }}
      />
      {mostrarLista && createPortal(
        <ul ref={lista} className="selector-opciones" id={idLista} role="listbox" style={posicionLista}>
          {opciones.map((opcion, indice) => (
            <li
              key={opcion[0]}
              role="option"
              aria-selected={indice === indiceActivo}
              className={indice === indiceActivo ? 'activa' : ''}
              onMouseDown={(evento) => { evento.preventDefault(); elegir(opcion) }}
            >
              {opcion[1]}
            </li>
          ))}
          {!opciones.length && <li className="texto-suave">{isFetching ? 'Buscando…' : 'Sin resultados'}</li>}
        </ul>,
        document.body,
      )}
    </div>
  )
}
