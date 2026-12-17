import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AvisoError } from '../../../componentes/Aviso'
import { Dialogo } from '../../../componentes/Dialogo'
import { importarPlanilla, type InformeImportacion, type TipoInventario } from '../api'
import { datosDeTipo } from '../configuracion'

function ResumenInforme({ informe }: { informe: InformeImportacion }) {
  const esVistaPrevia = informe.dry_run
  const verbo = (futuro: string, pasado: string) => (esVistaPrevia ? `Se van a ${futuro}` : `Se ${pasado}`)
  const cantidadAvisos = informe.warnings.length
  return (
    <div className="informe-importacion">
      <ul>
        <li><strong>{informe.rows}</strong> filas leídas</li>
        <li>{verbo('crear', 'crearon')} <strong>{informe.created}</strong> ítems nuevos</li>
        {informe.linked > 0 && <li>{verbo('vincular', 'vincularon')} <strong>{informe.linked}</strong> con productos del catálogo de ventas</li>}
        {informe.updated > 0 && <li>{verbo('actualizar', 'actualizaron')} <strong>{informe.updated}</strong> ítems existentes</li>}
        <li><strong>{informe.adjusted}</strong> ajustes de stock (quedan en el historial de cada ítem)</li>
        {informe.missing > 0 && <li className="texto-suave">{informe.missing} ítems importados antes no están en esta planilla (no se borran)</li>}
      </ul>
      {cantidadAvisos > 0 && (
        <details open={cantidadAvisos <= 8}>
          <summary>{cantidadAvisos === 1 ? '1 dato' : `${cantidadAvisos} datos`} a revisar en la planilla</summary>
          <ul className="avisos-importacion">
            {informe.warnings.map((aviso, indice) => <li key={indice}><code>{aviso.row}</code> {aviso.message}</li>)}
          </ul>
        </details>
      )}
    </div>
  )
}

/** Importar la planilla de Depósito en dos pasos: vista previa (no guarda nada) y confirmación. */
export function DialogoImportacion({ tipo, alCerrar }: { tipo: TipoInventario; alCerrar: () => void }) {
  const clienteConsultas = useQueryClient()
  const [archivo, setArchivo] = useState<File | null>(null)
  const [vistaPrevia, setVistaPrevia] = useState<InformeImportacion | null>(null)
  const [resultado, setResultado] = useState<InformeImportacion | null>(null)
  const { titulo, planilla } = datosDeTipo(tipo)

  const importar = useMutation({
    mutationFn: (soloVistaPrevia: boolean) => importarPlanilla(tipo, archivo!, soloVistaPrevia),
    onSuccess: (informe) => {
      if (informe.dry_run) {
        setVistaPrevia(informe)
        return
      }
      setResultado(informe)
      // La planilla de la app trae los tres tipos: se refrescan todas las pestañas.
      clienteConsultas.invalidateQueries({ queryKey: ['inventario'] })
    },
  })

  const pie = resultado ? (
    <button type="button" className="boton-primario" onClick={alCerrar}>Listo</button>
  ) : (
    <>
      <button type="button" className="boton-secundario" onClick={alCerrar}>Cancelar</button>
      {vistaPrevia ? (
        <button type="button" className="boton-primario" disabled={importar.isPending} onClick={() => importar.mutate(false)}>
          {importar.isPending ? 'Importando…' : 'Confirmar importación'}
        </button>
      ) : (
        <button type="button" className="boton-primario" disabled={!archivo || importar.isPending} onClick={() => importar.mutate(true)}>
          {importar.isPending ? 'Leyendo…' : 'Previsualizar'}
        </button>
      )}
    </>
  )

  return (
    <Dialogo titulo="Importar planilla" alCerrar={alCerrar} pie={pie}>
      {!resultado && (
        <>
          <p className="pista">
            Elegí la planilla que se descarga con <strong>Descargar planilla</strong>, ya completada: actualiza los tres tipos de
            inventario a la vez. También sirve una planilla vieja de Depósito de {titulo.toLowerCase()}, por
            ejemplo <code>{planilla}</code>. Se puede importar las veces que haga falta: los ítems se actualizan (no se
            duplican) y el stock se ajusta con un movimiento en el historial.
          </p>
          <label className={`selector-archivo ${archivo ? 'con-archivo' : ''}`}>
            <input
              type="file"
              accept=".xlsx"
              aria-label="Archivo de planilla"
              onChange={(evento) => {
                setArchivo(evento.target.files?.[0] ?? null)
                setVistaPrevia(null)
                importar.reset()
              }}
            />
            <span className="selector-titulo">{archivo ? archivo.name : 'Elegir archivo .xlsx'}</span>
            <span className="selector-detalle">o arrastralo acá</span>
          </label>
        </>
      )}
      <AvisoError error={importar.error} />
      {vistaPrevia && !resultado && (
        <>
          <h3>Vista previa (todavía no se guardó nada)</h3>
          <ResumenInforme informe={vistaPrevia} />
        </>
      )}
      {resultado && (
        <>
          <h3>Importación terminada</h3>
          <ResumenInforme informe={resultado} />
        </>
      )}
    </Dialogo>
  )
}
