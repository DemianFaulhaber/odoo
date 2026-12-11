# --- Build del front ---
FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- nginx: sirve React en /app y hace de proxy a Odoo para todo lo demás ---
FROM nginx:stable-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/40-app-config.sh /docker-entrypoint.d/40-app-config.sh
COPY --from=build /src/dist /usr/share/nginx/html/app
RUN chmod +x /docker-entrypoint.d/40-app-config.sh
