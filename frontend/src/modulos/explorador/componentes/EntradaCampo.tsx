import { SelectorRegistro } from '../../../componentes/SelectorRegistro'
import type { DescripcionCampo, ValorRelacionado } from '../../../odoo/vistas'
import { ValorCampo } from './ValorCampo'

// Odoo guarda fecha y hora en UTC ("2026-12-09 18:30:00"); el input usa hora local ("2026-12-09T15:30").
function utcAInputLocal(fechaUtc: string) {
  const fecha = new Date(fechaUtc.replace(' ', 'T') + 'Z')
  const local = new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}
function inputLocalAUtc(valorInput: string) {
  return new Date(valorInput).toISOString().slice(0, 19).replace('T', ' ')
}

/** Tipos que se pueden editar acá; el resto se muestra y se edita en el backoffice. */
const TIPOS_EDITABLES = new Set(['char', 'text', 'integer', 'float', 'monetary', 'boolean', 'date', 'datetime', 'selection', 'many2one'])

export const esEditableAca = (campo: DescripcionCampo) => !campo.readonly && TIPOS_EDITABLES.has(campo.type)

type Props = {
  campo: DescripcionCampo
  valor: unknown
  alCambiar: (valor: unknown) => void
}

/** Control para editar un campo de Odoo según su tipo. */
export function EntradaCampo({ campo, valor, alCambiar }: Props) {
  if (!esEditableAca(campo)) return <div className="valor-solo-lectura"><ValorCampo campo={campo} valor={valor} /></div>

  switch (campo.type) {
    case 'boolean':
      return <input type="checkbox" className="casilla" checked={Boolean(valor)} onChange={(evento) => alCambiar(evento.target.checked)} />
    case 'integer':
    case 'float':
    case 'monetary':
      return (
        <input
          type="number"
          step={campo.type === 'integer' ? 1 : 'any'}
          value={valor === false || valor === null ? '' : Number(valor)}
          required={campo.required}
          onChange={(evento) => alCambiar(evento.target.value === '' ? false : Number(evento.target.value))}
        />
      )
    case 'date':
      return <input type="date" value={valor ? String(valor) : ''} required={campo.required}
                    onChange={(evento) => alCambiar(evento.target.value || false)} />
    case 'datetime':
      return <input type="datetime-local" value={valor ? utcAInputLocal(String(valor)) : ''} required={campo.required}
                    onChange={(evento) => alCambiar(evento.target.value ? inputLocalAUtc(evento.target.value) : false)} />
    case 'selection':
      return (
        <select value={valor ? String(valor) : ''} required={campo.required} onChange={(evento) => alCambiar(evento.target.value || false)}>
          {!campo.required && <option value="">—</option>}
          {campo.selection.map(([clave, etiqueta]) => <option key={clave} value={clave}>{etiqueta}</option>)}
        </select>
      )
    case 'many2one': {
      const relacionado = valor as ValorRelacionado | false
      return (
        <SelectorRegistro
          modelo={campo.relation!}
          valor={relacionado ? { id: relacionado.id, nombre: relacionado.display_name } : null}
          alCambiar={(elegido) => alCambiar(elegido ? { id: elegido.id, display_name: elegido.nombre } : false)}
        />
      )
    }
    case 'text':
      return <textarea rows={3} value={valor ? String(valor) : ''} required={campo.required}
                       onChange={(evento) => alCambiar(evento.target.value || false)} />
    default:
      return <input value={valor ? String(valor) : ''} required={campo.required}
                    onChange={(evento) => alCambiar(evento.target.value || false)} />
  }
}

/** Pasa un valor editado al formato que espera write/create de Odoo (many2one → id). */
export function valorParaOdoo(campo: DescripcionCampo, valor: unknown) {
  if (campo.type === 'many2one') return valor ? (valor as ValorRelacionado).id : false
  return valor
}
