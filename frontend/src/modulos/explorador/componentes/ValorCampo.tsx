import { Insignia } from '../../../componentes/Insignia'
import type { DescripcionCampo, ValorRelacionado } from '../../../odoo/vistas'
import { formatearCantidad, formatearFecha, formatearFechaHora, formatearMoneda } from '../../../utilidades/formato'

/** Saca las etiquetas de un HTML para mostrarlo como texto (sin ejecutar nada). */
function textoDeHtml(html: string) {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent ?? ''
}

type Props = { campo: DescripcionCampo; valor: unknown; enTabla?: boolean }

/** Muestra (sin editar) el valor de cualquier campo de Odoo según su tipo. */
export function ValorCampo({ campo, valor, enTabla }: Props) {
  if (campo.type === 'boolean') return <span>{valor ? 'Sí' : 'No'}</span>
  if (valor === false || valor === null || valor === undefined || valor === '') return <span className="texto-suave">—</span>

  switch (campo.type) {
    case 'integer':
    case 'float':
      return <span className="numero">{formatearCantidad(Number(valor))}</span>
    case 'monetary':
      return <span className="numero">{formatearMoneda(Number(valor))}</span>
    case 'date':
      return <span>{formatearFecha(String(valor))}</span>
    case 'datetime':
      return <span>{formatearFechaHora(String(valor))}</span>
    case 'selection': {
      const etiqueta = campo.selection.find(([clave]) => clave === valor)?.[1] ?? String(valor)
      return campo.widget === 'badge' || campo.widget === 'statusbar' ? <Insignia tono="neutro" texto={etiqueta} /> : <span>{etiqueta}</span>
    }
    case 'many2one':
      return <span>{(valor as ValorRelacionado).display_name}</span>
    case 'one2many':
    case 'many2many': {
      const relacionados = valor as ValorRelacionado[]
      if (enTabla) return <span>{relacionados.length ? `${relacionados.length} registro(s)` : '—'}</span>
      return (
        <ul className="lista-etiquetas">
          {relacionados.map((relacionado) => <li key={relacionado.id}>{relacionado.display_name}</li>)}
          {!relacionados.length && <li className="texto-suave">Ninguno</li>}
        </ul>
      )
    }
    case 'html':
      return <span className="texto-multilinea">{textoDeHtml(String(valor))}</span>
    case 'binary':
    case 'image':
      return <span className="texto-suave">Archivo adjunto</span>
    default:
      return <span className={enTabla ? undefined : 'texto-multilinea'}>{String(valor)}</span>
  }
}
