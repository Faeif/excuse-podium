FROM tailscale/tailscale:stable

RUN apk add --no-cache bash socat \
  && adduser -D -u 10001 tailscale

COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod 0755 /usr/local/bin/entrypoint.sh

USER 10001

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
