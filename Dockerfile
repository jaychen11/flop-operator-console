FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build
ENV FLOP_BIND_HOST=0.0.0.0
ENV PORT=38471
ENV FLOP_CONSOLE_HOME=/data
EXPOSE 38471
CMD ["pnpm", "start"]
