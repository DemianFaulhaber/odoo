import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Aviso, AvisoError } from '../../../componentes/Aviso'
import { Campo } from '../../../componentes/Campo'
import { cambiarContrasena } from '../api'

const LARGO_MINIMO = 8

export function CambioContrasena({ idUsuario }: { idUsuario: number }) {
  const [contrasena, setContrasena] = useState('')
  const [repeticion, setRepeticion] = useState('')

  const cambiar = useMutation({
    mutationFn: () => cambiarContrasena(idUsuario, contrasena),
    onSuccess: () => {
      setContrasena('')
      setRepeticion('')
    },
  })

  const coinciden = contrasena === repeticion
  const esValida = contrasena.length >= LARGO_MINIMO && coinciden

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (esValida) cambiar.mutate()
  }

  return (
    <form className="tarjeta vidrio" onSubmit={enviar}>
      <h2>Contraseña</h2>
      <p className="pista">Asigná una contraseña nueva y pasásela a la persona. Mínimo {LARGO_MINIMO} caracteres.</p>
      <div className="grilla-campos" style={{ marginBottom: '1vw' }}>
        <Campo etiqueta="Contraseña nueva">
          <input type="password" autoComplete="new-password" value={contrasena} onChange={(evento) => setContrasena(evento.target.value)} />
        </Campo>
        <Campo etiqueta="Repetir contraseña" ayuda={repeticion && !coinciden ? 'No coinciden' : undefined}>
          <input type="password" autoComplete="new-password" value={repeticion} onChange={(evento) => setRepeticion(evento.target.value)} />
        </Campo>
      </div>
      <AvisoError error={cambiar.error} />
      {cambiar.isSuccess && <Aviso tipo="ok">Contraseña cambiada.</Aviso>}
      <button className="boton-secundario" disabled={!esValida || cambiar.isPending}
      style={{ marginTop: '1vw' }}>
        {cambiar.isPending ? 'Cambiando…' : 'Cambiar contraseña'}
      </button>
    </form>
  )
}
