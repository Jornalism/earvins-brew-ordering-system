FROM node:24-bookworm-slim@sha256:a5f4366e834695d5f363b920c104953a535d3a9864d1bdf74566a0ebe01daee5
RUN npm install --prefix /tools --no-audit --no-fund pg@8.23.1 wrangler@4.151.1
WORKDIR /tools
COPY client.mjs /tools/client.mjs
CMD ["node", "/tools/client.mjs"]
