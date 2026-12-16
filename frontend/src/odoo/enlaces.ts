// URLs de Odoo que el navegador abre directo (PDFs y backoffice).

export function urlReporte(nombreReporte: string, idRegistro: number) {
  return `/report/pdf/${nombreReporte}/${idRegistro}`
}

/** Abre la misma pantalla en el backoffice de Odoo (para lo que el frontend no cubre). */
export function urlBackoffice(idAccion: number, idRegistro?: number) {
  return idRegistro ? `/odoo/action-${idAccion}/${idRegistro}` : `/odoo/action-${idAccion}`
}

/**
 * Imagen de un registro en el tamaño pedido (Odoo guarda varios).
 * La versión cambia con cada imagen nueva: así el navegador la puede cachear sin mostrar una vieja.
 */
export function urlImagen(modelo: string, idRegistro: number, tamano: 128 | 512 | 1920, version: string) {
  return `/web/image/${modelo}/${idRegistro}/image_${tamano}?unique=${version}`
}

/** Ícono de una app de Odoo: viene como "modulo,ruta/al/icono.png". */
export function urlIconoApp(iconoWeb: string | false) {
  if (!iconoWeb) return null
  const [modulo, ruta] = iconoWeb.split(',')
  return ruta ? `/${modulo}/${ruta}` : null
}
