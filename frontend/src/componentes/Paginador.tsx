type Props = {
  pagina: number
  tamanoPagina: number
  total: number
  alCambiar: (pagina: number) => void
}

export function Paginador({ pagina, tamanoPagina, total, alCambiar }: Props) {
  const totalPaginas = Math.max(1, Math.ceil(total / tamanoPagina))
  if (total <= tamanoPagina) return null
  return (
    <nav className="paginador" aria-label="Paginación">
      <button type="button" className="boton-secundario" disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)}>
        Anterior
      </button>
      <span>Página {pagina} de {totalPaginas} · {total} registros</span>
      <button type="button" className="boton-secundario" disabled={pagina >= totalPaginas} onClick={() => alCambiar(pagina + 1)}>
        Siguiente
      </button>
    </nav>
  )
}
