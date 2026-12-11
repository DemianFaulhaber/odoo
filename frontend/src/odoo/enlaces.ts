// URLs de Odoo que el navegador abre directo (PDFs y backoffice).

export function urlReporte(nombreReporte: string, idRegistro: number) {
  return `/report/pdf/${nombreReporte}/${idRegistro}`
}

/** Abre la misma pantalla en el backoffice de Odoo (para lo que el frontend no cubre). */
export function urlBackoffice(idAccion: number, idRegistro?: number) {
  return idRegistro ? `/odoo/action-${idAccion}/${idRegistro}` : `/odoo/action-${idAccion}`
}

/** Ícono de una app de Odoo: viene como "modulo,ruta/al/icono.png". */
export function urlIconoApp(iconoWeb: string | false) {
  if (!iconoWeb) return null
  const [modulo, ruta] = iconoWeb.split(',')
  return ruta ? `/${modulo}/${ruta}` : null
}
