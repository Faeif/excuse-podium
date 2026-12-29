FROM postgres:16-alpine

RUN apk add --no-cache curl jq ca-certificates \
  && addgroup -S backup && adduser -S backup -G backup

WORKDIR /app
COPY db-snapshot.sh /app/db-snapshot.sh
RUN chmod 0755 /app/db-snapshot.sh

USER backup
ENTRYPOINT ["/app/db-snapshot.sh"]
