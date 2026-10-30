#!/bin/sh
set -eu
cp /experiment/server.key /run/certs/server.key
cp /experiment/server.crt /run/certs/server.crt
cp /experiment/ca.crt /run/certs/ca.crt
chown -R postgres:postgres /run/certs
chmod 600 /run/certs/server.key
if [ "$1" = "pool" ]; then
  exec gosu postgres pgbouncer "/experiment/$2.ini"
fi
exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/run/certs/server.crt -c ssl_key_file=/run/certs/server.key -c ssl_ca_file=/run/certs/ca.crt -c hba_file=/experiment/pg_hba.conf -c max_connections=24 -c shared_buffers=32MB -c log_statement=none -c log_min_error_statement=panic
