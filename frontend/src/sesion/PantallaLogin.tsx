import { useState, type FormEvent } from 'react'
import { AvisoError } from '../componentes/Aviso'
import { BotonTema } from '../componentes/BotonTema'
import { Campo } from '../componentes/Campo'
import { useTema } from '../hooks/useTema'
import { useSesion } from './ProveedorSesion'

export function PantallaLogin() {
  const { ingresar } = useSesion()
  const { tema, alternarTema } = useTema()
  const [usuario, setUsuario] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [ingresando, setIngresando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIngresando(true)
    setError(null)
    try {
      await ingresar(usuario, contrasena)
    } catch {
      setError('Usuario o contraseña incorrectos.')
      setIngresando(false)
    }
  }

  return (
    <main className="pantalla-auth">
      <div className="auth-tema">
        <BotonTema tema={tema} alAlternar={alternarTema} />
      </div>
      <section className="tarjeta vidrio auth-tarjeta" aria-labelledby="titulo-login">
        <img className="auth-logo" src="/app/index-logo.png" alt="Index Technology" width="249" height="280" />
        <h1 id="titulo-login" className="auth-titulo">Iniciar sesión</h1>
        <form className="formulario" onSubmit={enviar}>
          <Campo etiqueta="Usuario">
            <input
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={usuario}
              onChange={(evento) => setUsuario(evento.target.value)}
              required
              autoFocus
            />
          </Campo>
          <Campo etiqueta="Contraseña">
            <input
              type="password"
              autoComplete="current-password"
              value={contrasena}
              onChange={(evento) => setContrasena(evento.target.value)}
              required
            />
          </Campo>
          <button type="submit" className="boton-primario" disabled={ingresando}>
            {ingresando ? 'Ingresando…' : 'Ingresar'}
          </button>
          {error && <AvisoError error={error} />}
        </form>
        <p className="auth-pie">Es el mismo usuario que en Odoo.</p>
      </section>
    </main>
  )
}
