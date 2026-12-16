# Build: docker build -t shifts .
# Run:   docker compose up -d --build   (see docker-compose.yml and the README)

# Runs on the build machine and cross-compiles for the target platform (no emulation).
FROM --platform=$BUILDPLATFORM golang:1.26-bookworm AS build
ARG BUILDARCH
ARG TARGETARCH
RUN if [ "$TARGETARCH" != "$BUILDARCH" ]; then \
      apt-get update && apt-get install -y --no-install-recommends "crossbuild-essential-$TARGETARCH"; \
    fi

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .

RUN case "$TARGETARCH" in \
      "$BUILDARCH") cc=gcc ;; \
      amd64) cc=x86_64-linux-gnu-gcc ;; \
      arm64) cc=aarch64-linux-gnu-gcc ;; \
      *) echo "unsupported architecture: $TARGETARCH"; exit 1 ;; \
    esac \
    && CC="$cc" CGO_ENABLED=1 GOOS=linux GOARCH="$TARGETARCH" go build -trimpath -o /shifts ./cmd/shifts


FROM debian:bookworm-slim
RUN useradd --system --uid 10001 --home-dir /data shifts \
    && mkdir /data && chown shifts /data
COPY --from=build /shifts /usr/local/bin/shifts

# Everything is configured via SHIFTS_* variables (see README); no config file needed.
ENV SHIFTS_HOST=0.0.0.0 \
    SHIFTS_DB_PATH=/data/shifts.db
USER shifts
WORKDIR /data
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["shifts"]
