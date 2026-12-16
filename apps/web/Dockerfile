# Build from the repository root: docker build -f apps/web/Dockerfile -t whence-web .
FROM rust:1-bookworm AS wasm
# Download the pre-compiled wasm-bindgen binary from GitHub releases instead of
# building from crates.io — avoids a cargo install that needs network access to
# static.crates.io, which is unreachable from some Docker Desktop environments.
RUN rustup target add wasm32-unknown-unknown \
 && curl -fsSL \
      https://github.com/rustwasm/wasm-bindgen/releases/download/0.2.130/wasm-bindgen-0.2.130-x86_64-unknown-linux-musl.tar.gz \
    | tar -xz -C /usr/local/bin --strip-components=1 \
         wasm-bindgen-0.2.130-x86_64-unknown-linux-musl/wasm-bindgen
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY packages packages
COPY apps/cli apps/cli
RUN cargo build -p whence-wasm --release --target wasm32-unknown-unknown \
 && wasm-bindgen --target web --out-dir /pkg target/wasm32-unknown-unknown/release/whence_wasm.wasm

FROM node:22-bookworm-slim AS web
RUN corepack enable
WORKDIR /src
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile --filter whence-web...
COPY apps/web apps/web
COPY --from=wasm /pkg apps/web/src/pkg
RUN pnpm --filter whence-web exec vite build

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY apps/web/deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY apps/web/deploy/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=web /src/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
