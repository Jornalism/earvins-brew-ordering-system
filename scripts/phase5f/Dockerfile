FROM postgres:17-alpine@sha256:b0f9560a2de083e2cc7382e75f808c7381a32852a7ec49117deedb300e552b24
RUN apk add --no-cache pgbouncer openssl
COPY entrypoint.sh /phase5f-entrypoint.sh
RUN chmod 755 /phase5f-entrypoint.sh
ENTRYPOINT ["/phase5f-entrypoint.sh"]
CMD ["db"]
