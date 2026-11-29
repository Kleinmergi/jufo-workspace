FROM node:24-bookworm-slim AS toolchain
ARG TARGETARCH
ENV ARDUINO_DIRECTORIES_DATA=/opt/arduino ARDUINO_UPDATER_ENABLE_NOTIFICATION=false
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl bzip2 \
    && case "$TARGETARCH" in \
      amd64) platform=64bit; checksum=a5ad085d1b02fd4010df18b1bbf20453276efe6c6e2ac323baa0cac4e96a85b4 ;; \
      arm64) platform=ARM64; checksum=4aa3b383db5184f61ecb93b7f0448d91d706effc8ea6f26290fb9b1a37ab8096 ;; \
      *) exit 1 ;; \
    esac \
    && curl --fail --silent --show-error --location "https://downloads.arduino.cc/arduino-cli/arduino-cli_1.2.2_Linux_${platform}.tar.gz" --output /tmp/arduino.tgz \
    && echo "${checksum}  /tmp/arduino.tgz" | sha256sum -c - \
    && tar -xzf /tmp/arduino.tgz -C /usr/local/bin arduino-cli \
    && mkdir -p /opt/arduino \
    && arduino-cli core update-index \
    && arduino-cli core install arduino:avr@1.8.6 \
    && rm -rf /opt/arduino/staging

FROM node:24-bookworm-slim
ENV ARDUINO_DIRECTORIES_DATA=/opt/arduino ARDUINO_UPDATER_ENABLE_NOTIFICATION=false HOME=/tmp
COPY --from=toolchain /usr/local/bin/arduino-cli /usr/local/bin/
COPY --from=toolchain /opt/arduino /opt/arduino
COPY deploy/uno-compiler.mjs /app/
USER node
CMD ["node","/app/uno-compiler.mjs"]
