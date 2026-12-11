import type { ReactNode } from 'react'

type Props = {
  etiqueta: string
  /** El control: <input>, <select>, <SelectorRegistro>… */
  children: ReactNode
  ayuda?: string
  obligatorio?: boolean
}

/**
 * Etiqueta + control + ayuda. El <label> envuelve al control (así no hacen falta ids);
 * la ayuda queda afuera para no ensuciar el nombre que leen los lectores de pantalla.
 */
export function Campo({ etiqueta, children, ayuda, obligatorio }: Props) {
  return (
    <div className="campo">
      <label className="campo-control">
        <span className="campo-etiqueta">
          {etiqueta}
          {obligatorio && <span className="campo-obligatorio" aria-hidden="true"> *</span>}
        </span>
        {children}
      </label>
      {ayuda && <small className="campo-ayuda">{ayuda}</small>}
    </div>
  )
}
