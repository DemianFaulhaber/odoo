import type { SeccionPermisos, ValoresPermisos } from '../api'

type Props = {
  secciones: SeccionPermisos[]
  valores: ValoresPermisos
  alCambiar: (campo: string, valor: number | boolean) => void
}

/**
 * Permisos por aplicación, igual que en la ficha de usuario de Odoo:
 * - "selection": se elige un nivel (ej. Ventas → Usuario / Administrador),
 * - "boolean": casillas sueltas (permisos extra).
 * Si el usuario no es interno (portal / público), los permisos de aplicaciones no aplican.
 */
export function SeccionesPermisos({ secciones, valores, alCambiar }: Props) {
  const seccionTipoUsuario = secciones.find((seccion) => seccion.is_user_type)
  const campoTipoUsuario = seccionTipoUsuario?.fields[0]
  const esInterno = !campoTipoUsuario || valores[campoTipoUsuario.name] === seccionTipoUsuario.internal_option

  const seccionesDeAplicaciones = secciones.filter((seccion) => !seccion.is_user_type)
  const niveles = seccionesDeAplicaciones.filter((seccion) => seccion.kind === 'selection')
  const casillas = seccionesDeAplicaciones.filter((seccion) => seccion.kind === 'boolean')

  return (
    <>
      {campoTipoUsuario && (
        <section className="tarjeta vidrio">
          <h2>Tipo de usuario</h2>
          <div className="opciones-radio" role="radiogroup" aria-label="Tipo de usuario">
            {campoTipoUsuario.options.map(([idGrupo, nombre]) => (
              <label key={idGrupo} className="opcion-radio">
                <input
                  type="radio"
                  name={campoTipoUsuario.name}
                  checked={valores[campoTipoUsuario.name] === idGrupo}
                  onChange={() => alCambiar(campoTipoUsuario.name, idGrupo)}
                />
                {nombre}
              </label>
            ))}
          </div>
          {!esInterno && <p className="pista">Los usuarios de portal y públicos no usan los permisos de las aplicaciones.</p>}
        </section>
      )}

      <section className="tarjeta vidrio">
        <h2>Permisos por aplicación</h2>
        <p className="pista">Cada nivel incluye los permisos de los anteriores (ej. Administrador incluye Usuario).</p>
        <div className="grilla-campos">
          {niveles.map((seccion) => {
            const campo = seccion.fields[0]
            return (
              <label key={campo.name} className="campo-control">
                <span className="campo-etiqueta">{campo.label}</span>
                <select
                  value={String(valores[campo.name] || '')}
                  disabled={!esInterno}
                  onChange={(evento) => alCambiar(campo.name, evento.target.value ? Number(evento.target.value) : false)}
                >
                  <option value="">Sin acceso</option>
                  {campo.options.map(([idGrupo, nombre]) => <option key={idGrupo} value={idGrupo}>{nombre}</option>)}
                </select>
              </label>
            )
          })}
        </div>
      </section>

      {casillas.map((seccion) => (
        <section key={seccion.title} className="tarjeta vidrio">
          <h2>{seccion.title}</h2>
          <div className="grilla-casillas">
            {seccion.fields.map((campo) => (
              <label key={campo.name} className="opcion-casilla">
                <input
                  type="checkbox"
                  checked={Boolean(valores[campo.name])}
                  disabled={!esInterno}
                  onChange={(evento) => alCambiar(campo.name, evento.target.checked)}
                />
                {campo.label}
              </label>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
