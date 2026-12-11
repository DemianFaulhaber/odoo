export type Tono = 'neutro' | 'info' | 'ok' | 'alerta' | 'peligro'

type Props = { tono: Tono; texto: string }

/** Etiqueta redondeada de color para estados (Óptimo, Bajo mínimo, Pendiente…). */
export function Insignia({ tono, texto }: Props) {
  return <span className={`insignia insignia-${tono}`}>{texto}</span>
}
