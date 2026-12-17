import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialogo } from '../../../componentes/Dialogo'
import { guardarImagen, type ItemInventario, type TipoInventario } from '../api'
import { datosDeTipo } from '../configuracion'
import { crearBuscadorDeItems, etiquetaDeItem, type MotivoCoincidencia } from '../imagenesLote'

type EstadoSubida = 'pendiente' | 'subiendo' | 'lista' | 'error'

type Fila = {
  clave: string
  archivo: File
  vistaPrevia: string
  idItem: number | null
  motivo: MotivoCoincidencia
  subir: boolean
  estado: EstadoSubida
  error?: string
}

const TEXTO_MOTIVO: Record<MotivoCoincidencia, string> = {
  codigo: 'por código',
  id: 'por ID',
  nombre: 'por nombre',
  manual: 'elegido a mano',
  ambigua: 'hay varios con ese nombre: elegí cuál',
  ninguna: 'no se encontró: elegí el ítem',
}

type Props = {
  tipo: TipoInventario
  items: ItemInventario[]
  alCerrar: () => void
}

/** Muchas imágenes de una vez: cada archivo se asocia a un ítem por su nombre, se revisa y se sube. */
export function DialogoImagenesLote({ tipo, items, alCerrar }: Props) {
  const clienteConsultas = useQueryClient()
  const [filas, setFilas] = useState<Fila[]>([])
  const [subiendo, setSubiendo] = useState(false)
  const buscarItem = useMemo(() => crearBuscadorDeItems(items), [items])
  const itemsOrdenados = useMemo(() => [...items].sort((a, b) => a.name.localeCompare(b.name, 'es')), [items])
  const itemPorId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])

  // Vistas previas en memoria: se liberan al elegir otros archivos o al cerrar.
  const vistasPrevias = useRef<string[]>([])
  const liberarVistasPrevias = () => {
    vistasPrevias.current.forEach((url) => URL.revokeObjectURL(url))
    vistasPrevias.current = []
  }
  useEffect(() => liberarVistasPrevias, [])

  function elegirArchivos(archivos: FileList | null) {
    liberarVistasPrevias()
    const nuevas = [...(archivos ?? [])]
      .filter((archivo) => archivo.type.startsWith('image/'))
      .map((archivo, indice): Fila => {
        const { idItem, motivo } = buscarItem(archivo.name)
        return {
          clave: `${archivo.name}-${archivo.size}-${indice}`,
          archivo,
          vistaPrevia: URL.createObjectURL(archivo),
          idItem,
          motivo,
          subir: idItem !== null,
          estado: 'pendiente',
        }
      })
    vistasPrevias.current = nuevas.map((fila) => fila.vistaPrevia)
    setFilas(nuevas)
  }

  const cambiarFila = (clave: string, cambios: Partial<Fila>) =>
    setFilas((actuales) => actuales.map((fila) => (fila.clave === clave ? { ...fila, ...cambios } : fila)))

  // Dos archivos para el mismo ítem: quedaría solo el último.
  const repetidos = new Set<number>()
  const vistos = new Set<number>()
  for (const fila of filas) {
    if (!fila.subir || fila.idItem === null) continue
    if (vistos.has(fila.idItem)) repetidos.add(fila.idItem)
    vistos.add(fila.idItem)
  }

  const aSubir = filas.filter((fila) => fila.subir && fila.idItem !== null && fila.estado !== 'lista')
  const terminadas = filas.filter((fila) => fila.estado === 'lista').length
  const conError = filas.filter((fila) => fila.estado === 'error').length

  async function subirTodas() {
    setSubiendo(true)
    // De a una: son archivos pesados y así se ve el avance.
    for (const fila of aSubir) {
      cambiarFila(fila.clave, { estado: 'subiendo', error: undefined })
      try {
        const itemGuardado = await guardarImagen(fila.idItem!, fila.archivo)
        clienteConsultas.setQueryData<ItemInventario[]>(['inventario', tipo], (actuales = []) =>
          actuales.map((item) => (item.id === itemGuardado.id ? itemGuardado : item)))
        cambiarFila(fila.clave, { estado: 'lista' })
      } catch (error) {
        cambiarFila(fila.clave, { estado: 'error', error: error instanceof Error ? error.message : String(error) })
      }
    }
    setSubiendo(false)
  }

  const pie = (
    <>
      <button type="button" className="boton-secundario" onClick={alCerrar} disabled={subiendo}>
        {terminadas ? 'Cerrar' : 'Cancelar'}
      </button>
      <button type="button" className="boton-primario" disabled={!aSubir.length || subiendo} onClick={subirTodas}>
        {subiendo
          ? `Subiendo ${terminadas + conError + 1} de ${terminadas + conError + aSubir.length}…`
          : `Subir ${aSubir.length} ${aSubir.length === 1 ? 'imagen' : 'imágenes'}`}
      </button>
    </>
  )

  return (
    <Dialogo titulo={`Imágenes en lote · ${datosDeTipo(tipo).titulo}`} alCerrar={subiendo ? () => {} : alCerrar} pie={pie}>
      <p className="pista">
        Elegí varias imágenes juntas. Cada una se asocia a un ítem de esta pestaña por el nombre del archivo: el
        <strong> código</strong> (<code>UDHH1N.jpg</code>), el <strong>ID</strong> de la planilla (<code>123.jpg</code>) o
        el <strong>nombre</strong> del ítem. Revisá la lista antes de subir; las que no coinciden se eligen a mano.
        Si el ítem ya tenía imagen, se reemplaza.
      </p>

      {!subiendo && !terminadas && (
        <label className={`selector-archivo ${filas.length ? 'con-archivo' : ''}`}>
          <input
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            aria-label="Imágenes"
            onChange={(evento) => elegirArchivos(evento.target.files)}
          />
          <span className="selector-titulo">{filas.length ? `${filas.length} imágenes elegidas` : 'Elegir imágenes'}</span>
          <span className="selector-detalle">o arrastralas acá</span>
        </label>
      )}

      {filas.length > 0 && (
        <div className="tabla-contenedor">
          <table className="tabla tabla-imagenes-lote">
            <thead>
              <tr>
                <th>Subir</th>
                <th>Imagen</th>
                <th>Ítem</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => {
                const item = fila.idItem !== null ? itemPorId.get(fila.idItem) : undefined
                const repetido = fila.subir && fila.idItem !== null && repetidos.has(fila.idItem)
                return (
                  <tr key={fila.clave}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Subir ${fila.archivo.name}`}
                        checked={fila.subir}
                        disabled={fila.idItem === null || fila.estado === 'lista' || subiendo}
                        onChange={(evento) => cambiarFila(fila.clave, { subir: evento.target.checked })}
                      />
                    </td>
                    <td>
                      <div className="archivo-lote">
                        <img className="miniatura" src={fila.vistaPrevia} alt="" />
                        <span className="chico">{fila.archivo.name}</span>
                      </div>
                    </td>
                    <td>
                      <select
                        aria-label={`Ítem para ${fila.archivo.name}`}
                        value={fila.idItem ?? ''}
                        disabled={fila.estado === 'lista' || subiendo}
                        onChange={(evento) => {
                          const idItem = evento.target.value ? Number(evento.target.value) : null
                          cambiarFila(fila.clave, { idItem, motivo: idItem ? 'manual' : 'ninguna', subir: idItem !== null })
                        }}
                      >
                        <option value="">— Elegir ítem —</option>
                        {itemsOrdenados.map((opcion) => <option key={opcion.id} value={opcion.id}>{etiquetaDeItem(opcion)}</option>)}
                      </select>
                      {item?.image && fila.estado !== 'lista' && <span className="texto-suave chico"> Reemplaza la imagen actual.</span>}
                    </td>
                    <td className="chico">
                      {fila.estado === 'lista' && <span className="cantidad-entrada">Subida</span>}
                      {fila.estado === 'subiendo' && 'Subiendo…'}
                      {fila.estado === 'error' && <span className="cantidad-salida">Error: {fila.error}</span>}
                      {fila.estado === 'pendiente' && (repetido
                        ? <span className="cantidad-salida">Otra imagen va al mismo ítem: queda la última</span>
                        : <span className={fila.idItem === null ? 'cantidad-salida' : 'texto-suave'}>{TEXTO_MOTIVO[fila.motivo]}</span>)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {!subiendo && terminadas > 0 && (
        <p className="pista">
          Se subieron {terminadas} {terminadas === 1 ? 'imagen' : 'imágenes'}
          {conError ? `; ${conError} con error (podés reintentar)` : ''}.
        </p>
      )}
    </Dialogo>
  )
}
