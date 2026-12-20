# Explicit synthetic fixture. No published port, host binds, existing volumes,
# campaign database, arbitrary DDL or cleanup/removal. Container is stopped.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'fixture-argv.ps1')
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$network = "b5-ledger-death-net-$nonce"
$container = "b5-ledger-death-pg-$nonce"
$bootstrapPassword = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$readerPassword = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$executorPassword = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$marker = [Guid]::NewGuid().ToString('N')
$containerId = $null
$owned = $false
function Require-Success([string] $description) {
  if ($LASTEXITCODE -ne 0) { throw "$description failed; created resources retained." }
}
try {
  $expectedSql = 'CREATE TABLE "public"."fixture_rollback" ("value" integer NOT NULL);'
  $expectedHash = 'd6836e3ebd717f44076d789ca54ddd2c3142b47fa1be1bdc8115e145815c1df7'
  $compiler = @'
import { compileMigrationPlanDraft } from './tools/reference/migration-plan-draft.mjs';
const plan = {version:1,operations:[{kind:'create_table',table:'fixture_rollback',columns:[{name:'value',type:'integer',nullable:false}]}]};
console.log(JSON.stringify(compileMigrationPlanDraft(plan)));
'@
  $compiled = $compiler | node --input-type=module | ConvertFrom-Json
  Require-Success 'Offline compiler invocation'
  if (@($compiled.statements).Count -ne 1 -or $compiled.statements[0] -cne $expectedSql -or $compiled.sha256 -cne $expectedHash) { throw 'Compiler output does not match reviewed fixture constant.' }
  $imageInfo = (docker image inspect $image | ConvertFrom-Json)[0]
  Require-Success 'Local image inspection'
  if (-not $imageInfo.Id -or -not ($imageInfo.RepoDigests -contains "postgres@$digest")) { throw 'Pinned image digest not available locally.' }
  $networkId = docker network create --internal $network
  Require-Success 'Internal network creation'
  Write-Output "Retained network: $network"
  $networkInfo = (docker network inspect $networkId | ConvertFrom-Json)[0]
  Require-Success 'Internal network inspection'
  if (-not $networkInfo.Internal -or $networkInfo.Name -ne $network -or @($networkInfo.Containers.PSObject.Properties | Where-Object { $null -ne $_ }).Count -ne 0) { throw 'Network identity or isolation check failed.' }
  $containerId = docker run -d --pull=never --network $networkId --name $container --tmpfs '/var/lib/postgresql/data:rw,nosuid,nodev,noexec' -e POSTGRES_USER=b5bootstrap -e "POSTGRES_PASSWORD=$bootstrapPassword" -e POSTGRES_DB=postgres $image
  Require-Success 'Fixture container creation'
  Write-Output "Retained container: $container"
  $info = (docker inspect $containerId | ConvertFrom-Json)[0]
  Require-Success 'Fixture inspection'
  if ($info.Name -ne "/$container" -or $info.Id -ne $containerId) { throw 'Container identity mismatch.' }
  $owned = $true
  if ($info.Image -ne $imageInfo.Id -or $info.Config.Image -ne $image) { throw 'Image identity mismatch.' }
  if (@($info.Mounts | Where-Object { $null -ne $_ -and $_.Type -ne 'tmpfs' }).Count -ne 0 -or @($info.HostConfig.Binds | Where-Object { $null -ne $_ }).Count -ne 0 -or -not $info.HostConfig.Tmpfs.'/var/lib/postgresql/data') { throw 'Unexpected mount configuration.' }
  if (@($info.HostConfig.PortBindings.PSObject.Properties | Where-Object { $null -ne $_ }).Count -ne 0 -or @($info.NetworkSettings.Ports.PSObject.Properties | Where-Object { $null -ne $_ -and @($_.Value | Where-Object { $null -ne $_ }).Count -gt 0 }).Count -ne 0) { throw 'Unexpected published host port.' }
  if (@($info.NetworkSettings.Networks.PSObject.Properties).Count -ne 1 -or -not $info.NetworkSettings.Networks.$network) { throw 'Unexpected network attachment.' }
  $networkInfo = (docker network inspect $networkId | ConvertFrom-Json)[0]
  Require-Success 'Network peer inspection'
  $peers = @($networkInfo.Containers.PSObject.Properties)
  if (-not $networkInfo.Internal -or $peers.Count -ne 1 -or $peers[0].Name -ne $containerId) { throw 'Unexpected network peers.' }
  Write-Output 'Verified pinned image, tmpfs, sole internal-network attachment, and no published ports.'
  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    docker exec $containerId pg_isready -q -U b5bootstrap -d postgres
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) { throw 'Fixture PostgreSQL did not become ready.' }
  # Setup applies exclusively to the new isolated cluster. Input is stdin;
  # psql output is suppressed so passwords cannot appear in diagnostics.
  $setup = @"
CREATE ROLE b5reader LOGIN PASSWORD '$readerPassword' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
CREATE ROLE b5executor LOGIN PASSWORD '$executorPassword' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
ALTER ROLE b5reader SET default_transaction_read_only = on;
ALTER ROLE b5executor SET statement_timeout = '20s';
ALTER ROLE b5reader SET statement_timeout = '8s';
CREATE DATABASE b5fixture;
REVOKE ALL ON DATABASE b5fixture FROM PUBLIC;
GRANT CONNECT ON DATABASE b5fixture TO b5reader;
GRANT CONNECT ON DATABASE b5fixture TO b5executor;
COMMENT ON DATABASE b5fixture IS '$marker';
"@
  $setup | docker exec -i $containerId psql -X -q -v ON_ERROR_STOP=1 -U b5bootstrap -d postgres 2>$null | Out-Null
  Require-Success 'Synthetic role/database setup'
  @'
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO b5executor;
GRANT USAGE ON SCHEMA public TO b5reader;
CREATE TABLE public.fixture_sentinel (value integer NOT NULL);
INSERT INTO public.fixture_sentinel VALUES (713);
CREATE TABLE public.fixture_ledger (name text PRIMARY KEY, plan_hash text NOT NULL);
GRANT SELECT ON public.fixture_sentinel TO b5reader;
GRANT SELECT ON public.fixture_ledger TO b5reader;
GRANT INSERT ON public.fixture_ledger TO b5executor;
'@ | docker exec -i $containerId psql -X -q -v ON_ERROR_STOP=1 -U b5bootstrap -d b5fixture 2>$null | Out-Null
  Require-Success 'Fixture schema privilege setup'
  $identity = @'
SELECT current_user, current_database(), current_setting('server_version_num'), current_setting('transaction_read_only'), r.rolsuper, r.rolcreatedb, r.rolcreaterole, r.rolinherit, shobj_description(d.oid, 'pg_database'), has_database_privilege(current_user, current_database(), 'CREATE'), has_database_privilege(current_user, current_database(), 'TEMPORARY'), has_schema_privilege(current_user, 'public', 'CREATE'), NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member = r.oid)
FROM pg_catalog.pg_roles r CROSS JOIN pg_catalog.pg_database d WHERE r.rolname = current_user AND d.datname = current_database();
'@
  $observed = $identity | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null
  Require-Success 'Reader identity verification'
  $f = "$observed".Split('|')
  if ($f.Count -ne 13 -or $f[0] -ne 'b5reader' -or $f[1] -ne 'b5fixture' -or $f[2] -notmatch '^17\d{4}$' -or $f[3] -ne 'on' -or ($f[4..7] -join '') -ne 'ffff' -or $f[8] -ne $marker -or ($f[9..11] -join '') -ne 'fff' -or $f[12] -ne 't') { throw 'Reader privilege or cluster identity check failed.' }
  $executorObserved = $identity | docker exec -i -e "PGPASSWORD=$executorPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5executor -d b5fixture 2>$null
  Require-Success 'Executor identity verification'
  $e = "$executorObserved".Split('|')
  if ($e.Count -ne 13 -or $e[0] -ne 'b5executor' -or $e[1] -ne 'b5fixture' -or $e[2] -notmatch '^17\d{4}$' -or $e[3] -ne 'off' -or ($e[4..7] -join '') -ne 'ffff' -or $e[8] -ne $marker -or ($e[9..11] -join '') -ne 'fft' -or $e[12] -ne 't') { throw 'Executor privilege or cluster identity check failed.' }
  $ledgerPrivileges = "SELECT has_table_privilege(current_user, 'public.fixture_ledger', 'INSERT');"
  $canInsert = $ledgerPrivileges | docker exec -i -e "PGPASSWORD=$executorPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5executor -d b5fixture 2>$null
  Require-Success 'Executor ledger privilege verification'
  if ("$canInsert" -cne 't') { throw 'Executor cannot insert the fixed fixture ledger row.' }
  $check = @'
SELECT (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'fixture_rollback'), (SELECT count(*) FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'fixture_rollback'), (SELECT count(*) FROM public.fixture_sentinel WHERE value = 713), (SELECT count(*) FROM public.fixture_sentinel), (SELECT count(*) FROM pg_catalog.pg_event_trigger), (SELECT count(*) FROM pg_catalog.pg_extension WHERE extname <> 'plpgsql'), (SELECT pg_catalog.pg_get_userbyid(nspowner) FROM pg_catalog.pg_namespace WHERE nspname = 'public'), (SELECT count(*) FROM public.fixture_ledger), (SELECT count(*) FROM public.fixture_ledger WHERE name = 'fixture_rollback' AND plan_hash = 'd6836e3ebd717f44076d789ca54ddd2c3142b47fa1be1bdc8115e145815c1df7');
'@
  $before = $check | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null
  Require-Success 'Fixture precondition verification'
  if ("$before" -cne '0|0|1|1|0|0|pg_database_owner|0|0') { throw 'Fixture catalog, ledger or sentinel precondition failed.' }
  foreach ($phase in @('pre','post')) {
    # psql emits the marker only after the preceding DDL (and, for post,
    # COMMIT) has completed; the sleep holds that exact client for inspection.
    $ledgerInsert = "INSERT INTO public.fixture_ledger VALUES ('fixture_rollback', 'd6836e3ebd717f44076d789ca54ddd2c3142b47fa1be1bdc8115e145815c1df7');"
    if ($phase -eq 'pre') { $sql = "BEGIN;`n$expectedSql`n$ledgerInsert`n\! touch /tmp/b5-pre-ready`nSELECT pg_sleep(12);`nCOMMIT;" }
    else { $sql = "BEGIN;`n$expectedSql`n$ledgerInsert`nCOMMIT;`n\! touch /tmp/b5-post-ready`nSELECT pg_sleep(12);" }
    $path = "/tmp/b5-$phase.sql"
    $sql | docker exec -i -u postgres $containerId sh -c "cat > $path" 2>$null | Out-Null
    Require-Success 'Writing fixed fixture SQL'
    if ($phase -eq 'pre') { $launch = 'echo $$ > /tmp/b5-pre.pid; exec psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5executor -d b5fixture -f /tmp/b5-pre.sql' }
    else { $launch = 'echo $$ > /tmp/b5-post.pid; exec psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5executor -d b5fixture -f /tmp/b5-post.sql' }
    $null = docker exec -d -u postgres -e "PGPASSWORD=$executorPassword" -e "PGAPPNAME=b5_$phase" $containerId sh -c $launch
    Require-Success 'Starting fixture client'
    $ready = $false
    for ($attempt = 0; $attempt -lt 16; $attempt++) {
      docker exec -u postgres $containerId test -f "/tmp/b5-$phase-ready"
      if ($LASTEXITCODE -eq 0) { $ready = $true; break }
      Start-Sleep -Milliseconds 500
    }
    if (-not $ready) { throw 'Client boundary was not observed.' }
    $clientPid = docker exec -u postgres $containerId cat "/tmp/b5-$phase.pid"
    Require-Success 'Client PID read'
    if ("$clientPid" -notmatch '^[1-9][0-9]*$') { throw 'Invalid client PID.' }
    $exe = docker exec -u postgres $containerId sh -c "readlink /proc/$clientPid/exe"
    Require-Success 'Client executable verification'
    if ("$exe" -cne '/usr/lib/postgresql/17/bin/psql') { throw 'Unexpected client executable.' }
    $clientTokens = @(docker exec -u postgres $containerId sh -c "tr '\000' '\n' < /proc/$clientPid/cmdline")
    Require-Success 'Client command verification'
    if (-not (Test-FixtureClientArgv -Tokens $clientTokens -Phase $phase)) { throw 'Unexpected client command token sequence.' }
    $sessionSql = "SELECT count(*) FROM pg_catalog.pg_stat_activity WHERE datname = 'b5fixture' AND usename = 'b5executor' AND application_name = 'b5_$phase';"
    $session = $sessionSql | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null
    Require-Success 'Fixture session verification'
    if ("$session" -cne '1') { throw 'Expected unique fixture backend was not observed.' }
    docker exec -u postgres $containerId sh -c "kill -KILL $clientPid"
    Require-Success 'Terminating verified fixture client'
    $gone = $false
    for ($attempt = 0; $attempt -lt 36; $attempt++) {
      $session = $sessionSql | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null
      Require-Success 'Waiting for fixture session to disappear'
      if ("$session" -ceq '0') { $gone = $true; break }
      Start-Sleep -Milliseconds 500
    }
    if (-not $gone) { throw 'Killed client backend did not disappear within the bound.' }
    $after = $check | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null
    Require-Success 'Independent observer verification'
    if ($phase -eq 'pre' -and "$after" -cne "$before") { throw 'Pre-commit death left unexpected catalog state.' }
    if ($phase -eq 'post' -and "$after" -cne '1|1|1|1|0|0|pg_database_owner|1|1') { throw 'Post-commit death lost the committed fixture/ledger or changed sentinel.' }
    if ($phase -eq 'post' -and "$after" -ceq "$before") { throw 'Negative absence control failed to detect the committed fixture.' }
    Write-Output "Verified $phase-commit client death and observer state."
  }
} catch {
  Write-Error "Catalog experiment stopped: $($_.Exception.Message)" -ErrorAction Continue
  $global:LASTEXITCODE = 1
  $failed = $true
} finally {
  if ($owned) {
    $null = docker stop $containerId
    if ($LASTEXITCODE -ne 0) { Write-Error "Could not stop retained fixture $container" -ErrorAction Continue; $failed = $true }
    else { Write-Output "Stopped and retained: $container" }
  }
}
if ($failed) { exit 1 }
