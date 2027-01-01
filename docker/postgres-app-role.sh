#!/bin/sh
# Runs once, when the data directory is created. The application connects with this role, which
# owns its database but is not a superuser.
set -e
psql -v ON_ERROR_STOP=1 -v password="$APP_PASSWORD" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
create role app login password :'password';
alter database app owner to app;
SQL
