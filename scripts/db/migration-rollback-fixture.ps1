# Explicit synthetic fixture. No published port, host binds, existing volumes,
# campaign database, arbitrary DDL or cleanup/removal. Container is stopped.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$network = "b5-rollback-net-$nonce"
$container = "b5-rollback-pg-$nonce"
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
ALTER ROLE b5executor SET statement_timeout = '8s';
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
GRANT SELECT ON public.fixture_sentinel TO b5reader;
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
  $check = @'
SELECT (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'fixture_rollback'), (SELECT count(*) FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typname = 'fixture_rollback'), (SELECT count(*) FROM public.fixture_sentinel WHERE value = 713), (SELECT count(*) FROM public.fixture_sentinel), (SELECT count(*) FROM pg_catalog.pg_event_trigger), (SELECT count(*) FROM pg_catalog.pg_extension WHERE extname <> 'plpgsql'), (SELECT pg_catalog.pg_get_userbyid(nspowner) FROM pg_catalog.pg_namespace WHERE nspname = 'public');
'@
  $before = $check | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null
  Require-Success 'Fixture precondition verification'
  if ("$before" -cne '0|0|1|1|0|0|pg_database_owner') { throw 'Fixture catalog or sentinel precondition failed.' }
  $normal = "BEGIN;`n$expectedSql`nROLLBACK;"
  $normal | docker exec -i -e "PGPASSWORD=$executorPassword" $containerId psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5executor -d b5fixture 2>$null | Out-Null
  Require-Success 'Rollback experiment'
  $after = $check | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null
  Require-Success 'Rollback observer verification'
  if ("$after" -cne "$before") { throw 'Rollback changed catalog or sentinel.' }
  # Continue past the fixed division-by-zero so the same session explicitly
  # rolls back; the post-rollback marker confirms the session reached it.
  $failure = "BEGIN;`n$expectedSql`nSELECT 1 / 0;`nROLLBACK;`nSELECT 'rollback_complete';"
  $priorPreference = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $completion = @($failure | docker exec -i -e "PGPASSWORD=$executorPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=0 -h 127.0.0.1 -U b5executor -d b5fixture 2>&1 | ForEach-Object { $_.ToString() })
    $failureStatus = $LASTEXITCODE
  } finally { $ErrorActionPreference = $priorPreference }
  if ($failureStatus -ne 0 -or $completion.Count -ne 2 -or $completion -cnotcontains 'ERROR:  division by zero' -or $completion -cnotcontains 'rollback_complete') { throw 'Expected injected failure and explicit rollback were not both observed.' }
  $afterFailure = $check | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null
  Require-Success 'Failed-transaction observer verification'
  if ("$afterFailure" -cne "$before") { throw 'Failed transaction changed catalog or sentinel.' }
  Write-Output 'Exact generated fixture DDL rolled back normally and after injected failure; independent observer found no relation/type or sentinel change.'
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
