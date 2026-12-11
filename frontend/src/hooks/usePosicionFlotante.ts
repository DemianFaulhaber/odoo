import { type CSSProperties, type RefObject, useLayoutEffect, useState } from 'react'

const SEPARACION = 4
const ALTO_MAXIMO = 300

/**
 * Posición en pantalla para una lista flotante (ej. opciones de un autocompletar) pegada a un campo.
 *
 * La lista se dibuja fuera de las tarjetas y tablas (con un portal), así ninguna caja la recorta
 * ni la tapa. Por eso hay que calcular dónde va: debajo del campo, o arriba si abajo no entra.
 * Se recalcula al hacer scroll o cambiar el tamaño de la ventana.
 */
export function usePosicionFlotante(ancla: RefObject<HTMLElement | null>, abierta: boolean): CSSProperties {
  const [estilo, setEstilo] = useState<CSSProperties>({})

  useLayoutEffect(() => {
    if (!abierta) return
    const ubicar = () => {
      const caja = ancla.current?.getBoundingClientRect()
      if (!caja) return
      const espacioAbajo = window.innerHeight - caja.bottom - SEPARACION * 2
      const espacioArriba = caja.top - SEPARACION * 2
      // Abajo por defecto; arriba solo si abajo no entra completa y arriba hay más lugar.
      const abrirHaciaArriba = espacioAbajo < ALTO_MAXIMO && espacioArriba > espacioAbajo
      setEstilo({
        position: 'fixed',
        left: caja.left,
        width: caja.width,
        maxHeight: Math.min(ALTO_MAXIMO, abrirHaciaArriba ? espacioArriba : espacioAbajo),
        ...(abrirHaciaArriba
          ? { bottom: window.innerHeight - caja.top + SEPARACION }
          : { top: caja.bottom + SEPARACION }),
      })
    }
    ubicar()
    // true: también escucha el scroll de contenedores internos (tablas, diálogos).
    window.addEventListener('scroll', ubicar, true)
    window.addEventListener('resize', ubicar)
    return () => {
      window.removeEventListener('scroll', ubicar, true)
      window.removeEventListener('resize', ubicar)
    }
  }, [ancla, abierta])

  return estilo
}
