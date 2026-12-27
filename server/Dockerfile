# syntax=docker/dockerfile:1
FROM node:22-alpine AS builder
WORKDIR /app/server

COPY package*.json ./
RUN npm ci --ignore-scripts

COPY prisma ./prisma
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app/server
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY --from=builder /app/server/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/server/dist ./dist
COPY prisma ./prisma

EXPOSE 5000

CMD ["npm", "run", "start:prod"]
