# Build: docker build -t shifts .
# Run:   docker compose up -d   (see docker-compose.yml and the README)

FROM golang:1.26-bookworm AS build
WORKDIR /src

COPY go.mod go.sum ./
RUN go mod download
COPY . .

# swag (same version as in go.mod) generates docs/ (gitignored), which internal/web imports
RUN go install github.com/swaggo/swag/cmd/swag@$(go list -m -f '{{.Version}}' github.com/swaggo/swag) \
    && "$(go env GOPATH)/bin/swag" init -g cmd/shifts/main.go -o docs --parseDependency --parseInternal
RUN CGO_ENABLED=1 go build -trimpath -o /shifts ./cmd/shifts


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
