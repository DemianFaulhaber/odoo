import type { ModuloApp } from '../tipos'
import { FormularioVenta } from './FormularioVenta'
import { ListaVentas } from './ListaVentas'


export const moduloVentas: ModuloApp = {
  ruta: 'ventas',
  titulo: 'Ventas',
  descripcion: 'Presupuestos, notas de pedido, remitos y facturas.',
  rutas: [
    { index: true, element: <ListaVentas /> },
    { path: 'nueva', element: <FormularioVenta key="nueva" /> },
    { path: ':idVenta', element: <FormularioVenta /> },
  ],
}
