import { useEffect, useRef, useState } from 'react'

// El <input type="date"> nativo muestra la fecha con el formato del idioma del navegador
// (en una PC en inglés: mm/dd/aaaa). Este campo muestra siempre dd/mm/aaaa y usa el
// selector nativo solo como calendario.

/** "2026-12-09" → "09/12/2026" */
export const isoADiaMesAnio = (iso: string) => {
  const [anio, mes, dia] = iso.slice(0, 10).split('-')
  return `${dia}/${mes}/${anio}`
}

/** "9/12/2026", "09-12-26", "9.12.2026" → "2026-12-09"; vacío → false; inválido → null. */
export function diaMesAnioAIso(texto: string): string | false | null {
  const limpio = texto.trim()
  if (!limpio) return false
  const partes = limpio.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/)
  if (!partes) return null
  const dia = Number(partes[1])
  const mes = Number(partes[2])
  const anio = partes[3].length === 2 ? 2000 + Number(partes[3]) : Number(partes[3])
  const fecha = new Date(Date.UTC(anio, mes - 1, dia))
  // Descarta 31/02, 13/13, etc. (Date los "corre" al mes siguiente)
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null
  return fecha.toISOString().slice(0, 10)
}

type Props = {
  /** "AAAA-MM-DD" o false */
  valor: string | false
  alCambiar: (valor: string | false) => void
  deshabilitado?: boolean
  requerido?: boolean
}

/** Campo de fecha que siempre se ve como dd/mm/aaaa, con botón de calendario. */
export function EntradaFecha({ valor, alCambiar, deshabilitado, requerido }: Props) {
  const [texto, setTexto] = useState(valor ? isoADiaMesAnio(valor) : '')
  const selector = useRef<HTMLInputElement>(null)

  // Si el valor cambia desde afuera (cargar, descartar, sugerencia de vencimiento), se muestra ese.
  useEffect(() => {
    setTexto((actual) => (diaMesAnioAIso(actual) === valor ? actual : valor ? isoADiaMesAnio(valor) : ''))
  }, [valor])

  const interpretado = diaMesAnioAIso(texto)
  const invalido = interpretado === null || (requerido && interpretado === false)

  function escribir(nuevoTexto: string) {
    setTexto(nuevoTexto)
    const iso = diaMesAnioAIso(nuevoTexto)
    if (iso !== null && iso !== valor) alCambiar(iso)
  }

  function abrirCalendario() {
    const entrada = selector.current
    if (!entrada) return
    try {
      entrada.showPicker()
    } catch {
      entrada.focus() // navegadores sin showPicker
    }
  }

  return (
    <span className="entrada-fecha">
      <input
        type="text"
        inputMode="numeric"
        placeholder="dd/mm/aaaa"
        value={texto}
        disabled={deshabilitado}
        required={requerido}
        aria-invalid={invalido || undefined}
        title={invalido ? 'Escribí la fecha como dd/mm/aaaa' : undefined}
        onChange={(evento) => escribir(evento.target.value)}
        // Al salir, se normaliza lo escrito ("9/1/27" → "09/01/2027").
        onBlur={() => interpretado && setTexto(isoADiaMesAnio(interpretado))}
      />
      <button type="button" className="boton-icono" aria-label="Elegir en el calendario"
              disabled={deshabilitado} onClick={abrirCalendario}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>
      <input
        ref={selector}
        type="date"
        className="entrada-fecha-selector"
        tabIndex={-1}
        aria-hidden="true"
        value={valor || ''}
        onChange={(evento) => {
          const iso = evento.target.value || false
          setTexto(iso ? isoADiaMesAnio(iso) : '')
          alCambiar(iso)
        }}
      />
    </span>
  )
}

type PropsFechaHora = {
  /** Fecha y hora local "AAAA-MM-DDTHH:MM" o false */
  valor: string | false
  alCambiar: (valor: string | false) => void
  deshabilitado?: boolean
  requerido?: boolean
}

/** Fecha dd/mm/aaaa + hora de 24 h (el input nativo de hora usa AM/PM en un navegador en inglés). */
export function EntradaFechaHora({ valor, alCambiar, deshabilitado, requerido }: PropsFechaHora) {
  const fecha = valor ? valor.slice(0, 10) : false
  const horaGuardada = valor ? valor.slice(11, 16) : ''
  const [hora, setHora] = useState(horaGuardada)
  useEffect(() => setHora(horaGuardada), [horaGuardada])

  const horaValida = (texto: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(texto.trim())
  const conCeros = (texto: string) => texto.trim().padStart(5, '0')

  return (
    <span className="entrada-fecha-hora">
      <EntradaFecha
        valor={fecha}
        deshabilitado={deshabilitado}
        requerido={requerido}
        alCambiar={(nuevaFecha) =>
          alCambiar(nuevaFecha ? `${nuevaFecha}T${horaValida(hora) ? conCeros(hora) : '00:00'}` : false)}
      />
      <input
        type="text"
        inputMode="numeric"
        placeholder="hh:mm"
        aria-label="Hora"
        value={hora}
        disabled={deshabilitado || !fecha}
        aria-invalid={(hora !== '' && !horaValida(hora)) || undefined}
        onChange={(evento) => {
          setHora(evento.target.value)
          if (fecha && horaValida(evento.target.value)) alCambiar(`${fecha}T${conCeros(evento.target.value)}`)
        }}
      />
    </span>
  )
}
