"""Descarga un archivo durante el build de la imagen: python descargar.py URL DESTINO

¿Por qué no curl? Detrás de una VPN con MTU chico (ej. WireGuard, 1420) la red de Docker
usa 1500: los paquetes grandes del handshake TLS se pierden y la conexión se cuelga
(curl: exit code 28). Pidiendo segmentos TCP más chicos (MSS) los paquetes entran.
"""
import socket
import sys
import time
import urllib.request

MSS = 1200
INTENTOS = 5


def conectar_con_mss_chico(direccion, timeout=None, source_address=None, **_):
    host, puerto = direccion
    ultimo_error = OSError(f"no se pudo resolver {host}")
    for familia, tipo, protocolo, _nombre, destino in socket.getaddrinfo(host, puerto, 0, socket.SOCK_STREAM):
        conexion = socket.socket(familia, tipo, protocolo)
        try:
            conexion.setsockopt(socket.IPPROTO_TCP, socket.TCP_MAXSEG, MSS)
            if timeout is not None:
                conexion.settimeout(timeout)
            if source_address:
                conexion.bind(source_address)
            conexion.connect(destino)
            return conexion
        except OSError as error:
            ultimo_error = error
            conexion.close()
    raise ultimo_error


def main(url, destino):
    socket.create_connection = conectar_con_mss_chico
    for intento in range(1, INTENTOS + 1):
        try:
            with urllib.request.urlopen(url, timeout=60) as respuesta, open(destino, 'wb') as archivo:
                while bloque := respuesta.read(1 << 16):
                    archivo.write(bloque)
            print(f"descargado {destino}")
            return
        except OSError as error:
            print(f"intento {intento}/{INTENTOS} falló: {error}", file=sys.stderr)
            if intento == INTENTOS:
                raise SystemExit(1)
            time.sleep(5 * intento)


if __name__ == '__main__':
    main(*sys.argv[1:3])
