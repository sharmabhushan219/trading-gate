FROM node:22-alpine AS deps

WORKDIR /app

COPY backend/package.json backend/package-lock.json ./backend/
COPY frontend/package.json frontend/package-lock.json ./frontend/

RUN npm ci --prefix backend
RUN npm ci --prefix frontend

FROM node:22-alpine AS builder

WORKDIR /app

COPY --from=deps /app/backend/node_modules ./backend/node_modules
COPY --from=deps /app/frontend/node_modules ./frontend/node_modules
COPY backend ./backend
COPY frontend ./frontend

RUN npm run build --prefix backend
RUN npm run build --prefix frontend

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/backend ./backend
COPY --from=builder /app/frontend/dist ./frontend/dist

EXPOSE 3001

CMD ["npm", "--prefix", "backend", "start"]
