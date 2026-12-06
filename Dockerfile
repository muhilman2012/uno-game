# Stage 1: Node.js UNO Application Server
FROM node:20-alpine AS app
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3883

COPY package.json server.cjs index.html ./
COPY public ./public

USER node
EXPOSE 3883

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3883) + '/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.cjs"]

# Stage 2: Nginx Reverse Proxy Web Server
FROM nginx:1.27-alpine AS web

COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY public /usr/share/nginx/html

EXPOSE 80
