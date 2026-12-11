type Props = { subtitulo?: string }

export function Marca({ subtitulo }: Props) {
  return (
    <div className="marca">
      <img className="marca-logo" src="/app/index-isotipo.png" alt="" width="36" height="36" />
      <div>
        <p className="marca-titulo">
          Index<span className="marca-sufijo"> Gestión</span>
        </p>
        {subtitulo && <p className="marca-subtitulo">{subtitulo}</p>}
      </div>
    </div>
  )
}
