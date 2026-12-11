import type { ModuloApp } from '../tipos'
import { PaginaInventario } from './PaginaInventario'

export const moduloInventario: ModuloApp = {
  ruta: 'inventario',
  titulo: 'Inventario',
  descripcion: 'Stock de productos terminados, semielaborados y materia prima.',
  rutas: [{ index: true, element: <PaginaInventario /> }],
}
