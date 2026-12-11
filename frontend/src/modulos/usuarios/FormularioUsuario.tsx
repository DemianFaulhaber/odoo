import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AvisoError } from '../../componentes/Aviso'
import { Campo } from '../../componentes/Campo'
import { EncabezadoPagina } from '../../componentes/EncabezadoPagina'
import { Insignia } from '../../componentes/Insignia'
import { useSesion } from '../../sesion/ProveedorSesion'
import {
  actualizarUsuario, cambiarActivo, camposDePermisos, crearUsuario, type DatosUsuario, obtenerIdiomasInstalados,
  obtenerSeccionesPermisos, obtenerUsuario, permisosPorDefecto, type ValoresPermisos,
} from './api'
import { CambioContrasena } from './componentes/CambioContrasena'
import { SeccionesPermisos } from './componentes/SeccionesPermisos'

const DATOS_VACIOS: DatosUsuario = { name: '', login: '', email: '', lang: 'es_AR' }

/** Solo las claves cuyo valor cambió. */
function cambiosEntre<Valores extends Record<string, unknown>>(actuales: Valores, guardados: Valores): Partial<Valores> {
  return Object.fromEntries(Object.entries(actuales).filter(([clave, valor]) => valor !== guardados[clave])) as Partial<Valores>
}

export function FormularioUsuario() {
  const { idUsuario: parametroId } = useParams()
  const idUsuario = parametroId ? Number(parametroId) : undefined
  const esNuevo = idUsuario === undefined
  const navegar = useNavigate()
  const clienteConsultas = useQueryClient()
  const { sesion } = useSesion()

  const { data: secciones, error: errorSecciones } = useQuery({
    queryKey: ['secciones-permisos'],
    queryFn: obtenerSeccionesPermisos,
    staleTime: Infinity,
  })
  const camposPermisos = secciones ? camposDePermisos(secciones) : []
  const { data: idiomas = [] } = useQuery({ queryKey: ['idiomas'], queryFn: obtenerIdiomasInstalados, staleTime: Infinity })

  // Datos guardados: los del usuario, o los valores por defecto si es nuevo.
  const { data: guardado, error: errorUsuario } = useQuery({
    queryKey: ['usuario', idUsuario ?? 'nuevo'],
    enabled: Boolean(secciones),
    queryFn: async () => {
      if (esNuevo) return { datos: DATOS_VACIOS, permisos: await permisosPorDefecto(camposPermisos), activo: true }
      const usuario = await obtenerUsuario(idUsuario, camposPermisos)
      const permisos = Object.fromEntries(camposPermisos.map((campo) => [campo, usuario[campo]])) as ValoresPermisos
      return {
        datos: { name: usuario.name, login: usuario.login, email: usuario.email || '', lang: usuario.lang },
        permisos,
        activo: usuario.active,
      }
    },
  })

  const [datos, setDatos] = useState<DatosUsuario>(DATOS_VACIOS)
  const [permisos, setPermisos] = useState<ValoresPermisos>({})
  const [contrasenaInicial, setContrasenaInicial] = useState('')

  useEffect(() => {
    if (!guardado) return
    setDatos(guardado.datos)
    setPermisos(guardado.permisos)
  }, [guardado])

  const datosCambiados = guardado ? cambiosEntre(datos, guardado.datos) : {}
  const permisosCambiados = guardado ? cambiosEntre(permisos, guardado.permisos) : {}
  const hayCambios = esNuevo || Object.keys(datosCambiados).length + Object.keys(permisosCambiados).length > 0

  const refrescarListas = () => clienteConsultas.invalidateQueries({ queryKey: ['usuarios'] })

  const guardar = useMutation({
    mutationFn: async () => {
      // Solo los permisos que se tocaron: el resto lo pone Odoo con la plantilla de usuario por defecto.
      // (Si se mandan todos, Odoo mezcla la plantilla con lo enviado y puede quedar un nivel más alto.)
      if (esNuevo) return crearUsuario(datos, permisosCambiados as ValoresPermisos, contrasenaInicial)
      await actualizarUsuario(idUsuario, { ...datosCambiados, ...permisosCambiados })
      return idUsuario
    },
    onSuccess: async (idGuardado) => {
      await refrescarListas()
      await clienteConsultas.invalidateQueries({ queryKey: ['usuario', idGuardado] })
      if (esNuevo) navegar(`/usuarios/${idGuardado}`, { replace: true })
    },
  })

  const archivar = useMutation({
    mutationFn: (activo: boolean) => cambiarActivo(idUsuario!, activo),
    onSuccess: async () => {
      await refrescarListas()
      await clienteConsultas.invalidateQueries({ queryKey: ['usuario', idUsuario] })
    },
  })

  const error = errorSecciones ?? errorUsuario
  if (error) return <AvisoError error={error} />
  if (!secciones || !guardado) return <p className="vacio">Cargando…</p>

  const esUnoMismo = idUsuario === sesion?.uid
  const cambiarDato = (clave: keyof DatosUsuario, valor: string) => setDatos((actuales) => ({ ...actuales, [clave]: valor }))

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    guardar.mutate()
  }

  return (
    <div className="pagina">
      <form onSubmit={enviar} className="pagina">
        <EncabezadoPagina
          volverA={{ ruta: '/usuarios', texto: 'Usuarios' }}
          titulo={
            <>
              {esNuevo ? 'Nuevo usuario' : guardado.datos.name}{' '}
              {!guardado.activo && <Insignia tono="neutro" texto="Archivado" />}
            </>
          }
          acciones={
            <>
              {!esNuevo && !esUnoMismo && (
                <button
                  type="button"
                  className="boton-secundario"
                  disabled={archivar.isPending}
                  onClick={() => archivar.mutate(!guardado.activo)}
                  title={guardado.activo ? 'No va a poder entrar, pero se conserva su historial' : undefined}
                >
                  {guardado.activo ? 'Archivar' : 'Reactivar'}
                </button>
              )}
              <button className="boton-primario" disabled={!hayCambios || guardar.isPending}>
                {guardar.isPending ? 'Guardando…' : esNuevo ? 'Crear usuario' : 'Guardar'}
              </button>
            </>
          }
        />

        <AvisoError error={guardar.error ?? archivar.error} />

        <section className="tarjeta vidrio">
          <h2>Datos</h2>
          <div className="grilla-campos">
            <Campo etiqueta="Nombre" obligatorio>
              <input required value={datos.name} onChange={(evento) => cambiarDato('name', evento.target.value)} />
            </Campo>
            <Campo etiqueta="Usuario para ingresar" obligatorio ayuda="Suele ser el email">
              <input required autoCapitalize="none" spellCheck={false} value={datos.login}
                     onChange={(evento) => cambiarDato('login', evento.target.value)} />
            </Campo>
            <Campo etiqueta="Email">
              <input type="email" value={datos.email} onChange={(evento) => cambiarDato('email', evento.target.value)} />
            </Campo>
            <Campo etiqueta="Idioma">
              <select value={datos.lang} onChange={(evento) => cambiarDato('lang', evento.target.value)}>
                {idiomas.map(([codigo, nombre]) => <option key={codigo} value={codigo}>{nombre}</option>)}
              </select>
            </Campo>
            {esNuevo && (
              <Campo etiqueta="Contraseña inicial" ayuda="Podés dejarla vacía y asignarla después">
                <input type="password" autoComplete="new-password" value={contrasenaInicial}
                       onChange={(evento) => setContrasenaInicial(evento.target.value)} />
              </Campo>
            )}
          </div>
        </section>

        <SeccionesPermisos
          secciones={secciones}
          valores={permisos}
          alCambiar={(campo, valor) => setPermisos((actuales) => ({ ...actuales, [campo]: valor }))}
        />
      </form>

      {!esNuevo && <CambioContrasena idUsuario={idUsuario} />}
    </div>
  )
}
