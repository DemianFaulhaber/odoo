import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Aviso, AvisoError } from '../../componentes/Aviso'
import { Campo } from '../../componentes/Campo'
import { EncabezadoPagina } from '../../componentes/EncabezadoPagina'
import { urlBackoffice } from '../../odoo/enlaces'
import { crear, escribir, llamarBoton, llamarMetodo } from '../../odoo/orm'
import {
  type AccionVentana, type BotonFormulario, cargarDisenoFormulario, type DescripcionCampo, leerRegistro, valoresPorDefecto,
} from '../../odoo/vistas'
import { useAccion } from './api'
import { EntradaCampo, valorParaOdoo } from './componentes/EntradaCampo'
import { PantallaNoSoportada } from './componentes/PantallaNoSoportada'

/** Formulario de cualquier registro de Odoo, armado a partir de su vista formulario. */
export function FormularioGenerico() {
  const { idAccion, idRegistro } = useParams()
  const { data: accion, error } = useAccion(Number(idAccion))
  if (error) return <AvisoError error={error} />
  if (!accion) return <p className="vacio">Cargando…</p>
  if (!accion.supported) return <PantallaNoSoportada accion={accion} />
  const id = idRegistro === 'nuevo' ? false : Number(idRegistro)
  return <FormularioDeRegistro key={`${accion.id}-${id}`} accion={accion} idRegistro={id} />
}

/** Lo que devuelve un botón de Odoo; si no es "recargar", la pantalla siguiente está en el backoffice. */
type ResultadoBoton = false | null | { type?: string; tag?: string }
const soloRecarga = (resultado: ResultadoBoton) =>
  !resultado || resultado.type === 'ir.actions.act_window_close' || (resultado.type === 'ir.actions.client' && resultado.tag === 'reload')

function FormularioDeRegistro({ accion, idRegistro }: { accion: AccionVentana; idRegistro: number | false }) {
  const navegar = useNavigate()
  const clienteConsultas = useQueryClient()
  const esNuevo = idRegistro === false
  const [cambios, setCambios] = useState<Record<string, unknown>>({})
  const [continuaEnOdoo, setContinuaEnOdoo] = useState(false)

  // El diseño depende del registro: Odoo oculta o bloquea campos según su estado.
  const { data: diseno, error: errorDiseno } = useQuery({
    queryKey: ['diseno-formulario', accion.model, accion.form_view_id, idRegistro],
    queryFn: () => cargarDisenoFormulario(accion.model, idRegistro, accion.form_view_id, accion.context),
  })
  const campos: DescripcionCampo[] = diseno?.sections.flatMap((seccion) => seccion.fields) ?? []

  const { data: registro, error: errorRegistro } = useQuery({
    queryKey: ['registro', accion.model, idRegistro, campos.map((campo) => campo.name).join()],
    enabled: Boolean(diseno),
    queryFn: () => (esNuevo
      ? valoresPorDefecto(accion.model, campos, accion.context)
      : leerRegistro(accion.model, idRegistro, campos, accion.context)),
  })

  useEffect(() => setCambios({}), [registro])

  const hayCambios = Object.keys(cambios).length > 0
  const valorActual = (campo: DescripcionCampo) => (campo.name in cambios ? cambios[campo.name] : registro?.[campo.name])

  const recargar = () => Promise.all([
    clienteConsultas.invalidateQueries({ queryKey: ['diseno-formulario', accion.model] }),
    clienteConsultas.invalidateQueries({ queryKey: ['registro', accion.model, idRegistro] }),
    clienteConsultas.invalidateQueries({ queryKey: ['registros', accion.id] }),
  ])

  /** Guarda y devuelve el id (en un alta, el del registro creado). */
  async function guardarCambios(): Promise<number> {
    const valores = Object.fromEntries(campos
      .filter((campo) => campo.name in cambios)
      .map((campo) => [campo.name, valorParaOdoo(campo, cambios[campo.name])]))
    if (esNuevo) {
      // En un alta van también los valores por defecto, como hace Odoo.
      const porDefecto = Object.fromEntries(campos
        .filter((campo) => !(campo.name in cambios) && registro?.[campo.name] !== undefined && !['one2many', 'many2many'].includes(campo.type))
        .map((campo) => [campo.name, valorParaOdoo(campo, registro![campo.name])]))
      return crear(accion.model, { ...porDefecto, ...valores }, accion.context)
    }
    if (hayCambios) await escribir(accion.model, [idRegistro], valores)
    return idRegistro
  }

  const guardar = useMutation({
    mutationFn: guardarCambios,
    onSuccess: async (idGuardado) => {
      if (esNuevo) {
        navegar(`../${idGuardado}`, { relative: 'path', replace: true })
        return
      }
      await recargar()
    },
  })

  // Como en Odoo: un botón primero guarda los cambios pendientes y después ejecuta su acción.
  const ejecutarBoton = useMutation({
    mutationFn: async (boton: BotonFormulario) => {
      const id = await guardarCambios()
      if (boton.type !== 'object') return { id, continuaEnOdoo: true }
      const resultado = await llamarBoton<ResultadoBoton>(accion.model, boton.name, [id], accion.context)
      return { id, continuaEnOdoo: !soloRecarga(resultado) }
    },
    onSuccess: async ({ id, continuaEnOdoo: abreOtraPantalla }) => {
      setContinuaEnOdoo(abreOtraPantalla)
      if (esNuevo) navegar(`../${id}`, { relative: 'path', replace: true })
      else await recargar()
    },
  })

  const eliminar = useMutation({
    mutationFn: () => llamarMetodo<boolean>(accion.model, 'unlink', [[idRegistro]]),
    onSuccess: () => {
      clienteConsultas.invalidateQueries({ queryKey: ['registros', accion.id] })
      navegar('..', { relative: 'path' })
    },
  })

  const error = errorDiseno ?? errorRegistro
  if (error) return <AvisoError error={error} />
  if (!diseno || !registro) return <p className="vacio">Cargando…</p>

  const titulo = esNuevo ? `Nuevo · ${accion.name}` : String(registro.display_name ?? registro.name ?? `#${idRegistro}`)

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    guardar.mutate()
  }

  function tocarBoton(boton: BotonFormulario) {
    if (boton.confirm && !window.confirm(boton.confirm)) return
    ejecutarBoton.mutate(boton)
  }

  return (
    <form className="pagina" onSubmit={enviar}>
      <EncabezadoPagina
        volverA={{ ruta: '..', texto: accion.name }}
        titulo={titulo}
        acciones={
          <>
            {!esNuevo && (
              <a className="boton-secundario" href={urlBackoffice(accion.id, idRegistro)} target="_blank" rel="noreferrer">Abrir en Odoo ↗</a>
            )}
            {!esNuevo && (
              <button type="button" className="boton-secundario" disabled={eliminar.isPending}
                      onClick={() => { if (window.confirm('¿Eliminar este registro? No se puede deshacer.')) eliminar.mutate() }}>
                Eliminar
              </button>
            )}
            {hayCambios && <button type="button" className="boton-secundario" onClick={() => setCambios({})}>Descartar</button>}
            <button className="boton-primario" disabled={(!hayCambios && !esNuevo) || guardar.isPending}>
              {guardar.isPending ? 'Guardando…' : 'Guardar'}
            </button>
          </>
        }
      />

      {diseno.buttons.length > 0 && (
        <div className="botones-formulario">
          {diseno.buttons.map((boton) => (
            <button key={boton.name} type="button" disabled={ejecutarBoton.isPending}
                    className={boton.highlight ? 'boton-primario' : 'boton-secundario'} onClick={() => tocarBoton(boton)}>
              {boton.label}
            </button>
          ))}
        </div>
      )}

      <AvisoError error={guardar.error ?? ejecutarBoton.error ?? eliminar.error} />
      {continuaEnOdoo && !esNuevo && (
        <Aviso tipo="info">
          Esta acción sigue en una pantalla de Odoo.{' '}
          <a href={urlBackoffice(accion.id, idRegistro)} target="_blank" rel="noreferrer">Continuar en el backoffice ↗</a>
        </Aviso>
      )}

      {diseno.sections.map((seccion, indice) => (
        <section key={indice} className="tarjeta vidrio">
          {seccion.title && <h2>{seccion.title}</h2>}
          <div className="grilla-campos">
            {seccion.fields.map((campo) => (
              <div key={campo.name} className={['text', 'html', 'one2many', 'many2many'].includes(campo.type) ? 'ocupa-fila' : undefined}>
                <Campo etiqueta={campo.label} obligatorio={campo.required && !campo.readonly}>
                  <EntradaCampo
                    campo={campo}
                    valor={valorActual(campo)}
                    alCambiar={(nuevoValor) => setCambios((actuales) => ({ ...actuales, [campo.name]: nuevoValor }))}
                  />
                </Campo>
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="pista">
        Algunas reglas de Odoo (campos que aparecen o se completan solos) se aplican al guardar. Las líneas y relaciones
        múltiples se editan en el backoffice.
      </p>
    </form>
  )
}
