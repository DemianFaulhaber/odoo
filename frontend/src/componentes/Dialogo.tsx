import { useEffect, useId, useRef, type ReactNode } from 'react'

type Props = {
  titulo: ReactNode
  alCerrar: () => void
  children: ReactNode
  /** "lateral" se abre desde la derecha (fichas); "centrado" es un modal común. */
  variante?: 'centrado' | 'lateral'
  pie?: ReactNode
}

/** Ventana encima de la pantalla: cierra con Escape o clic afuera, y devuelve el foco al cerrar. */
export function Dialogo({ titulo, alCerrar, children, variante = 'centrado', pie }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const idTitulo = useId()

  useEffect(() => {
    const elementoAnterior = document.activeElement as HTMLElement | null
    panel.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.dialogo-cerrar)')?.focus()
    const cerrarConEscape = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') alCerrar()
    }
    document.addEventListener('keydown', cerrarConEscape)
    return () => {
      document.removeEventListener('keydown', cerrarConEscape)
      elementoAnterior?.focus()
    }
  }, [alCerrar])

  return (
    <div className="fondo-dialogo" onMouseDown={(evento) => { if (evento.target === evento.currentTarget) alCerrar() }}>
      <div ref={panel} className={`dialogo dialogo-${variante}`} role="dialog" aria-modal="true" aria-labelledby={idTitulo}>
        <header className="dialogo-encabezado">
          <h2 id={idTitulo}>{titulo}</h2>
          <button type="button" className="boton-icono dialogo-cerrar" aria-label="Cerrar" onClick={alCerrar}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>
        <div className="dialogo-cuerpo">{children}</div>
        {pie && <footer className="dialogo-pie">{pie}</footer>}
      </div>
    </div>
  )
}
