import type { ReactNode } from 'react'

export type TipoAviso = 'ok' | 'error' | 'info'

type Props = { tipo: TipoAviso; children: ReactNode }

export function Aviso({ tipo, children }: Props) {
  return (
    <div className={`aviso aviso-${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}

/** Muestra el mensaje de un error (de Odoo o de red), o nada. */
export function AvisoError({ error }: { error: unknown }) {
  if (!error) return null
  const mensaje = error instanceof Error ? error.message : String(error)
  return <Aviso tipo="error">{mensaje}</Aviso>
}
