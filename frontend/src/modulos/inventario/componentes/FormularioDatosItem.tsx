import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Campo } from '../../../componentes/Campo'
import { actualizarItem, crearItem, type ItemInventario, type TipoInventario, type ValoresItem } from '../api'

type DefinicionCampo = {
  /** Campo de Odoo que se escribe */
  campoOdoo: keyof ValoresItem
  etiqueta: string
  /** De qué dato del ítem sale el valor actual */
  datoDelItem: keyof ItemInventario
  esNumero?: boolean
}

const CAMPOS_DE_NIVELES: DefinicionCampo[] = [
  { campoOdoo: 'inventory_price', etiqueta: 'Precio (USD)', datoDelItem: 'price', esNumero: true },
  { campoOdoo: 'stock_min', etiqueta: 'Stock mínimo', datoDelItem: 'min', esNumero: true },
  { campoOdoo: 'stock_max', etiqueta: 'Stock máximo', datoDelItem: 'max', esNumero: true },
  { campoOdoo: 'qty_in_process', etiqueta: 'En proceso', datoDelItem: 'in_process', esNumero: true },
  { campoOdoo: 'process_ref', etiqueta: 'Referencia (OP / OC)', datoDelItem: 'process_ref' },
]

/** Qué datos se editan según el tipo: los mismos que tiene cada planilla. */
const CAMPOS_POR_TIPO: Record<TipoInventario, DefinicionCampo[]> = {
  finished: [
    { campoOdoo: 'name', etiqueta: 'Producto', datoDelItem: 'name' },
    { campoOdoo: 'inventory_measure', etiqueta: 'Medida', datoDelItem: 'measure' },
    { campoOdoo: 'default_code', etiqueta: 'Código', datoDelItem: 'code' },
    ...CAMPOS_DE_NIVELES,
  ],
  semi: [
    { campoOdoo: 'name', etiqueta: 'Insumo', datoDelItem: 'name' },
    { campoOdoo: 'inventory_used_for', etiqueta: 'Para', datoDelItem: 'used_for' },
    ...CAMPOS_DE_NIVELES,
  ],
  raw: [
    { campoOdoo: 'name', etiqueta: 'Descripción', datoDelItem: 'name' },
    { campoOdoo: 'inventory_used_for', etiqueta: 'Se usa en', datoDelItem: 'used_for' },
    { campoOdoo: 'inventory_supplier', etiqueta: 'Proveedor', datoDelItem: 'supplier' },
    { campoOdoo: 'inventory_lead_time', etiqueta: 'Tiempo de reposición', datoDelItem: 'lead_time' },
    ...CAMPOS_DE_NIVELES,
  ],
}

type Props = {
  tipo: TipoInventario
  item: ItemInventario | null
  alGuardar: (item: ItemInventario) => void
  alFallar: (error: unknown) => void
}

export function FormularioDatosItem({ tipo, item, alGuardar, alFallar }: Props) {
  const campos = CAMPOS_POR_TIPO[tipo]
  const valoresIniciales = Object.fromEntries(
    campos.map((campo) => [campo.campoOdoo, item ? item[campo.datoDelItem] : campo.esNumero ? 0 : '']),
  ) as Record<string, string | number>
  const [valores, setValores] = useState(valoresIniciales)

  const valoresCambiados = Object.fromEntries(
    Object.entries(valores).filter(([campo, valor]) => valor !== valoresIniciales[campo]),
  ) as ValoresItem

  const guardar = useMutation({
    mutationFn: () => (item ? actualizarItem(item.id, valoresCambiados) : crearItem(tipo, valores as ValoresItem)),
    onSuccess: alGuardar,
    onError: alFallar,
  })

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    guardar.mutate()
  }

  const sinCambios = item !== null && !Object.keys(valoresCambiados).length

  return (
    <form className="seccion-panel" onSubmit={enviar}>
      <h3>Datos</h3>
      <div className="grilla-dos-columnas">
        {campos.map((campo) => (
          <Campo key={campo.campoOdoo} etiqueta={campo.etiqueta} obligatorio={campo.campoOdoo === 'name'}>
            <input
              type={campo.esNumero ? 'number' : 'text'}
              step="any"
              min={campo.esNumero ? 0 : undefined}
              required={campo.campoOdoo === 'name'}
              value={valores[campo.campoOdoo]}
              onChange={(evento) => setValores((actuales) => ({
                ...actuales,
                [campo.campoOdoo]: campo.esNumero ? Number(evento.target.value) : evento.target.value,
              }))}
            />
          </Campo>
        ))}
      </div>
      <button className="boton-primario" disabled={guardar.isPending || sinCambios}>
        {guardar.isPending ? 'Guardando…' : item ? 'Guardar cambios' : 'Crear ítem'}
      </button>
    </form>
  )
}
