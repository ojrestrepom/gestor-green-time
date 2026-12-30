\set ON_ERROR_STOP on
-- Solo alta inicial mediante psql en postgres con la cuenta de instalación.
DO $$
BEGIN
  IF current_database() <> 'postgres' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
     OR inet_client_addr() IS DISTINCT FROM '127.0.0.1'::inet OR inet_server_port() <> 5432
     OR current_setting('server_version_num')::int / 10000 <> 18
     OR EXISTS (SELECT FROM pg_database WHERE datname = 'green_time')
     OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('green_time_prod_owner','green_time_prod_app'))
  THEN RAISE EXCEPTION 'Destino o estado inicial no autorizado'; END IF;
END $$;
SET password_encryption = 'scram-sha-256';
BEGIN;
CREATE ROLE green_time_prod_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE green_time_prod_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
\password green_time_prod_owner
\password green_time_prod_app
COMMIT;
CREATE DATABASE green_time OWNER green_time_prod_owner TEMPLATE template0 ENCODING 'UTF8';
REVOKE ALL ON DATABASE green_time FROM PUBLIC;
GRANT CONNECT ON DATABASE green_time TO green_time_prod_app;
ALTER DATABASE green_time SET search_path = public;
