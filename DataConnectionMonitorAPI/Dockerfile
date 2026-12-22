# Pinned upstream release binaries (CGO disabled), with release SHA-256 checks.
FROM debian:trixie-slim AS speedtest-cli
ARG TARGETARCH
ARG TARGETVARIANT
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
RUN set -eux; \
    case "${TARGETARCH}${TARGETVARIANT}" in \
      amd64) arch=amd64; checksum=78c94e6e9cdd69bc4c3fb393ef12a132363a0e9b3f725c5cfd193de5b66e11de ;; \
      arm64|arm64v8) arch=arm64; checksum=ebba182d9bc9cda28f2e1c3be829d71acd2440d4794b7aa7998ce4e40e8a2f0f ;; \
      armv7) arch=armv7; checksum=57a758b81cd48cef43c072d059813fc69a5983a4bef6955ea1078163ef562288 ;; \
      *) echo "Unsupported LibreSpeed architecture: ${TARGETARCH}${TARGETVARIANT}" >&2; exit 1 ;; \
    esac; \
    curl -fsSL --retry 3 -o /tmp/cli.tar.gz "https://github.com/librespeed/speedtest-cli/releases/download/v1.0.15/librespeed-cli_1.0.15_linux_${arch}.tar.gz"; \
    echo "${checksum}  /tmp/cli.tar.gz" | sha256sum -c -; \
    mkdir /tmp/cli; tar -xzf /tmp/cli.tar.gz -C /tmp/cli; \
    install -m 0755 /tmp/cli/librespeed-cli /usr/local/bin/librespeed-cli

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build-env

WORKDIR /app

COPY *.csproj ./

RUN dotnet restore

COPY . ./

RUN dotnet publish -c Release -o out

FROM mcr.microsoft.com/dotnet/aspnet:10.0

WORKDIR /app

COPY --from=speedtest-cli /usr/local/bin/librespeed-cli /usr/local/bin/librespeed-cli
COPY --from=speedtest-cli /tmp/cli/LICENSE /usr/share/doc/librespeed-cli/LICENSE
COPY --from=build-env /app/out .

ENTRYPOINT ["dotnet", "DataConnectionMonitorAPI.dll"]
