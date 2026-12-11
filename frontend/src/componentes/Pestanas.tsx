type Props<Valor extends string> = {
  opciones: { valor: Valor; texto: string }[]
  elegida: Valor
  alElegir: (valor: Valor) => void
  etiqueta: string
}

/** Botones tipo pestaña para filtrar (etapas de venta, tipos de inventario…). */
export function Pestanas<Valor extends string>({ opciones, elegida, alElegir, etiqueta }: Props<Valor>) {
  return (
    <nav className="pestanas" aria-label={etiqueta}>
      {opciones.map((opcion) => (
        <button
          key={opcion.valor}
          type="button"
          className={opcion.valor === elegida ? 'pestana activa' : 'pestana'}
          aria-pressed={opcion.valor === elegida}
          onClick={() => alElegir(opcion.valor)}
        >
          {opcion.texto}
        </button>
      ))}
    </nav>
  )
}
