# Odoo 18 + módulos de Index, construido desde el código de este repo.
# Contexto de build: la raíz del repo (ver docker-compose.yml).

# --- Dependencias de Python (se compilan acá, no llegan a la imagen final) ---
FROM python:3.12-slim-bookworm AS deps
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential libpq-dev libldap2-dev libsasl2-dev libxml2-dev libxslt1-dev \
        libjpeg-dev zlib1g-dev libffi-dev \
    && rm -rf /var/lib/apt/lists/*
RUN python -m venv /opt/venv
ENV PATH=/opt/venv/bin:$PATH
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

# --- Imagen final ---
FROM python:3.12-slim-bookworm
ARG TARGETARCH
ARG WKHTMLTOPDF_VERSION=0.12.6.1-3
RUN apt-get update && apt-get install -y --no-install-recommends \
        libpq5 libldap-2.5-0 libsasl2-2 libxml2 libxslt1.1 libjpeg62-turbo zlib1g \
        postgresql-client curl ca-certificates \
        fontconfig fonts-dejavu-core fonts-noto-core xfonts-75dpi xfonts-base libxrender1 libxext6 \
    && rm -rf /var/lib/apt/lists/*

# wkhtmltopdf (PDFs). Se descarga con descargar.py (ver ahí por qué no curl). Sin acceso a GitHub,
# dejá el .deb en docker/odoo/vendor/ (ver el README de esa carpeta) y se usa ese.
COPY docker/odoo/vendor/ /tmp/vendor/
COPY docker/odoo/descargar.py /tmp/descargar.py
RUN set -eu; \
    deb="wkhtmltox_${WKHTMLTOPDF_VERSION}.bookworm_${TARGETARCH:-amd64}.deb"; \
    if [ -f "/tmp/vendor/$deb" ]; then \
        echo "wkhtmltopdf: usando docker/odoo/vendor/$deb"; cp "/tmp/vendor/$deb" /tmp/wkhtmltox.deb; \
    else \
        echo "wkhtmltopdf: descargando $deb"; \
        python /tmp/descargar.py \
            "https://github.com/wkhtmltopdf/packaging/releases/download/${WKHTMLTOPDF_VERSION}/$deb" /tmp/wkhtmltox.deb; \
    fi; \
    apt-get update; \
    apt-get install -y --no-install-recommends /tmp/wkhtmltox.deb; \
    rm -rf /tmp/wkhtmltox.deb /tmp/vendor /tmp/descargar.py /var/lib/apt/lists/*

COPY --from=deps /opt/venv /opt/venv
ENV PATH=/opt/venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    ODOO_RC=/etc/odoo/odoo.conf

RUN useradd --system --create-home --home-dir /var/lib/odoo --shell /usr/sbin/nologin odoo \
    && mkdir -p /etc/odoo /var/lib/odoo/sales \
    && chown -R odoo:odoo /etc/odoo /var/lib/odoo

WORKDIR /opt/odoo
COPY --chown=odoo:odoo odoo-bin ./
COPY --chown=odoo:odoo odoo ./odoo
COPY --chown=odoo:odoo addons ./addons
COPY --chown=odoo:odoo custom_addons ./custom_addons
COPY --chown=odoo:odoo docker/odoo/entrypoint.sh docker/odoo/init_db.py ./docker/

USER odoo
VOLUME ["/var/lib/odoo"]
EXPOSE 8069 8072
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
    CMD curl -fsS http://localhost:8069/web/health || exit 1
ENTRYPOINT ["/opt/odoo/docker/entrypoint.sh"]
