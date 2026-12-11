// Configuración de runtime: en Docker la genera el contenedor (ver docker/40-app-config.sh).
declare global {
  interface Window {
    __APP_CONFIG__?: { odooDb?: string }
  }
}

export const BASE_DE_DATOS = window.__APP_CONFIG__?.odooDb ?? 'index'
