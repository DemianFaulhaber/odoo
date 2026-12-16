import { useMutation } from '@tanstack/react-query'
import type { ChangeEvent } from 'react'
import { guardarImagen, type ItemInventario, urlImagenItem } from '../api'

type Props = {
  item: ItemInventario
  alGuardar: (item: ItemInventario) => void
  alFallar: (error: unknown) => void
}

/** Imagen del ítem en la ficha: verla (clic = tamaño completo), cargarla, cambiarla o quitarla. */
export function ImagenItem({ item, alGuardar, alFallar }: Props) {
  const guardar = useMutation({
    mutationFn: (archivo: File | null) => guardarImagen(item.id, archivo),
    onSuccess: alGuardar,
    onError: alFallar,
  })

  function elegirArchivo(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0]
    evento.target.value = '' // permite volver a elegir el mismo archivo
    if (archivo) guardar.mutate(archivo)
  }

  function quitar() {
    if (window.confirm('¿Quitar la imagen de este ítem?')) guardar.mutate(null)
  }

  return (
    <div className="imagen-item">
      {item.image ? (
        <a href={urlImagenItem(item, 1920)} target="_blank" rel="noreferrer" title="Ver en tamaño completo">
          <img src={urlImagenItem(item, 512)} alt={`Imagen de ${item.name}`} />
        </a>
      ) : <div className="imagen-vacia">Sin imagen</div>}

      <div className="imagen-acciones">
        <label className={`boton-secundario ${guardar.isPending ? 'deshabilitado' : ''}`}>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={guardar.isPending}
            onChange={elegirArchivo}
          />
          {guardar.isPending ? 'Guardando…' : item.image ? 'Cambiar imagen' : 'Cargar imagen'}
        </label>
        {item.image && (
          <button type="button" className="boton-secundario" disabled={guardar.isPending} onClick={quitar}>Quitar</button>
        )}
      </div>
    </div>
  )
}
