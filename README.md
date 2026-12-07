# lekalo-mysql

Lekalo storage catalog service for MySQL and MariaDB. It compares column types supplied by the host for the `lekalo/storage-introspection/v0.4.0` evidence format. The process reads a single JSON request on stdin and writes a single JSON reply on stdout. Running the package requires Node.js 22 or later.

## Configure

Add the service to your project's `lekalo.yaml` and run `lekalo runtime lock` from that directory.

```yaml
services:
  storage-catalog/mysql: path:../lekalo-mysql
```

For a remote package, use `gh/ichinya/lekalo-mysql#<full-commit-SHA>` as the source. For an installed executable, set the source to a command. The service name after `storage-catalog/` is chosen by the project.

```yaml
services:
  storage-catalog/local:
    command:
      - lekalo-mysql
```

On Unix, install the executable with `install -m 755 bin/lekalo-mysql.cjs ~/.local/bin/lekalo-mysql`. On Windows, use a command with `node` and the absolute path to the script. The same package works for both database engines.

## Protocol

`describe` advertises `storage.compare-types`. Its input contains the catalog engine (`mysql` or `mariadb`) and an ordered array of pairs, for example:

```json
{"engine":"mysql","types":[{"declared":"varchar(64)","observed":"varchar(064)"},{"declared":"decimal(10,4)","observed":"decimal(10,2)"}]}
```

The result for these pairs is `{"equal":[true,false]}`. Family names must match. When both sides specify parameters, parameters compare by position and numeric value. A missing display width or an `unsigned` presentation suffix alone produces agreement under v0.4.0. Invalid requests exit with a nonzero status and a diagnostic on stderr. The service works from the supplied data without a database connection.

Run the suite with `node --test test/service.test.cjs`.
