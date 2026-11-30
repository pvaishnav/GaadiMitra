FROM node:20-alpine
WORKDIR /app
# The app has no npm dependencies, so there is nothing to install.
COPY package.json server.js ./
COPY lib ./lib
COPY public ./public
RUN mkdir -p /data && chown -R node:node /data /app
ENV PORT=3000 DATA_DIR=/data NODE_ENV=production
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
