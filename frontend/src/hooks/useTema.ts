import { useEffect, useState } from 'react'

export type Tema = 'light' | 'dark'

const CLAVE_GUARDADO = 'index_tema'

function temaInicial(): Tema {
  try {
    const guardado = localStorage.getItem(CLAVE_GUARDADO)
    if (guardado === 'light' || guardado === 'dark') return guardado
  } catch {
    /* sin storage se usa el oscuro */
  }
  return 'dark'
}

/** Tema claro/oscuro: arranca en oscuro y recuerda la elección (igual que el dashboard de Index). */
export function useTema() {
  const [tema, setTema] = useState<Tema>(temaInicial)

  useEffect(() => {
    document.documentElement.dataset.theme = tema
  }, [tema])

  const alternarTema = () => {
    const nuevoTema: Tema = tema === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(CLAVE_GUARDADO, nuevoTema)
    } catch {
      /* se aplica igual, solo no se recuerda */
    }
    setTema(nuevoTema)
  }

  return { tema, alternarTema }
}
