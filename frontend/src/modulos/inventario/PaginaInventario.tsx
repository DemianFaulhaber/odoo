import { useMutation, useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AvisoError } from '../../componentes/Aviso'
import { EncabezadoPagina } from '../../componentes/EncabezadoPagina'
import { Pestanas } from '../../componentes/Pestanas'
import { descargarPlanilla, type ItemInventario, listarItems, type TipoInventario } from './api'
import { columnasDe } from './columnas'
import { DialogoImagenesLote } from './componentes/DialogoImagenesLote'
import { DialogoImportacion } from './componentes/DialogoImportacion'
import { PanelItem } from './componentes/PanelItem'
import { TarjetasDeEstado } from './componentes/TarjetasDeEstado'
import { TIPOS_INVENTARIO } from './configuracion'
import { exportarCsv } from './exportarCsv'
import { contarPorEstado, type FiltroEstado, filtrarYOrdenar, type Orden, siguienteOrden } from './filtros'

export function PaginaInventario() {
  const [parametros, setParametros] = useSearchParams()
  const tipo = (parametros.get('tipo') as TipoInventario | null) ?? 'finished'
  const filtroEstado = parametros.get('estado') as FiltroEstado
  const [textoBuscado, setTextoBuscado] = useState('')
  const [orden, setOrden] = useState<Orden>({ criterio: null, descendente: false })
  const [itemAbierto, setItemAbierto] = useState<ItemInventario | 'nuevo' | null>(null)
  const [importando, setImportando] = useState(false)
  const [cargandoImagenes, setCargandoImagenes] = useState(false)
  const descarga = useMutation({ mutationFn: descargarPlanilla })

  const cambiarParametro = (clave: 'tipo' | 'estado', valor: string | null) => {
    const nuevosParametros = new URLSearchParams(parametros)
    if (valor) nuevosParametros.set(clave, valor)
    else nuevosParametros.delete(clave)
    if (clave === 'tipo') nuevosParametros.delete('estado')
    setParametros(nuevosParametros, { replace: true })
  }

  const { data: items = [], isPending, error } = useQuery({
    queryKey: ['inventario', tipo],
    queryFn: () => listarItems(tipo),
  })

  const cantidadesPorEstado = useMemo(() => contarPorEstado(items), [items])
  const itemsVisibles = useMemo(
    () => filtrarYOrdenar([...items], filtroEstado, textoBuscado, orden),
    [items, filtroEstado, textoBuscado, orden],
  )
  const columnas = columnasDe(tipo)

  return (
    <section className="pagina">
      <EncabezadoPagina
        titulo="Inventario"
        acciones={
          <>
            <button type="button" className="boton-secundario" onClick={() => exportarCsv(tipo, itemsVisibles)} disabled={!itemsVisibles.length}>
              Exportar CSV
            </button>
            <button type="button" className="boton-secundario" onClick={() => descarga.mutate()} disabled={descarga.isPending}>
              {descarga.isPending ? 'Preparando…' : 'Descargar planilla'}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setImportando(true)}>Importar planilla</button>
            <button type="button" className="boton-secundario" onClick={() => setCargandoImagenes(true)} disabled={!items.length}>
              Imágenes en lote
            </button>
            <button type="button" className="boton-primario" onClick={() => setItemAbierto('nuevo')}>Nuevo ítem</button>
          </>
        }
      />

      <Pestanas
        etiqueta="Tipo de inventario"
        opciones={TIPOS_INVENTARIO.map(({ tipo: valor, titulo }) => ({ valor, texto: titulo }))}
        elegida={tipo}
        alElegir={(valor) => cambiarParametro('tipo', valor)}
      />

      <TarjetasDeEstado
        cantidades={cantidadesPorEstado}
        filtroActivo={filtroEstado}
        alFiltrar={(estado) => cambiarParametro('estado', estado === filtroEstado ? null : estado)}
      />

      <div className="barra-herramientas">
        <input
          type="search"
          className="buscador"
          placeholder="Buscar nombre, código, destino, proveedor…"
          value={textoBuscado}
          onChange={(evento) => setTextoBuscado(evento.target.value)}
          aria-label="Buscar en inventario"
        />
        <span className="texto-suave chico">{itemsVisibles.length} de {items.length} ítems</span>
      </div>

      <AvisoError error={error ?? descarga.error} />

      <div className="tabla-contenedor vidrio">
        <table className="tabla">
          <thead>
            <tr>
              {columnas.map((columna) => {
                const ordenadaPorEsta = columna.ordenarPor && orden.criterio === columna.ordenarPor
                return (
                  <th
                    key={columna.clave}
                    className={columna.esNumero ? 'numero' : undefined}
                    aria-sort={ordenadaPorEsta ? (orden.descendente ? 'descending' : 'ascending') : undefined}
                  >
                    {columna.ordenarPor ? (
                      <button type="button" className="boton-orden" onClick={() => setOrden((actual) => siguienteOrden(actual, columna.ordenarPor!))}>
                        {columna.titulo}{ordenadaPorEsta ? (orden.descendente ? ' ↓' : ' ↑') : ''}
                      </button>
                    ) : columna.titulo}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {isPending && <tr><td colSpan={columnas.length} className="celda-vacia">Cargando…</td></tr>}
            {itemsVisibles.map((item) => (
              <tr
                key={item.id}
                className="fila-clic"
                tabIndex={0}
                onClick={() => setItemAbierto(item)}
                onKeyDown={(evento) => { if (evento.key === 'Enter') setItemAbierto(item) }}
              >
                {columnas.map((columna) => (
                  <td key={columna.clave} className={columna.esNumero ? 'numero' : undefined}>{columna.mostrar(item)}</td>
                ))}
              </tr>
            ))}
            {!isPending && !itemsVisibles.length && (
              <tr>
                <td colSpan={columnas.length} className="celda-vacia">
                  {items.length ? 'Ningún ítem coincide con el filtro.' : 'Todavía no hay ítems. Podés importar la planilla actual.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {itemAbierto && (
        <PanelItem
          tipo={tipo}
          item={itemAbierto === 'nuevo' ? null : itemAbierto}
          alCerrar={() => setItemAbierto(null)}
          alGuardar={(itemGuardado) => setItemAbierto(itemGuardado)}
        />
      )}
      {importando && <DialogoImportacion tipo={tipo} alCerrar={() => setImportando(false)} />}
      {cargandoImagenes && <DialogoImagenesLote tipo={tipo} items={items} alCerrar={() => setCargandoImagenes(false)} />}
    </section>
  )
}
