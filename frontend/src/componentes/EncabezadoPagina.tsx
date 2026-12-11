import type { ReactNode } from 'react'
import { Link } from 'react-router'

type Props = {
  titulo: ReactNode
  /** Enlace "← volver" arriba del título */
  volverA?: { ruta: string; texto: string }
  acciones?: ReactNode
}

export function EncabezadoPagina({ titulo, volverA, acciones }: Props) {
  return (
    <header className="encabezado-pagina">
      <div>
        {/* relative="path": ".." sube un nivel en la URL, no en el árbol de rutas */}
        {volverA && <Link to={volverA.ruta} relative="path" className="enlace-volver">← {volverA.texto}</Link>}
        <h1>{titulo}</h1>
      </div>
      {acciones && <div className="acciones">{acciones}</div>}
    </header>
  )
}
