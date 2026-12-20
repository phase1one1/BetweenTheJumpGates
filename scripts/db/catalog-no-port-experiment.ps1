# Explicit synthetic fixture. No published port, host binds, existing volumes,
# campaign database, generated DDL or cleanup/removal. Container is stopped.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$network = "b5-catalog-net-$nonce"
$container = "b5-catalog-pg-$nonce"
$bootstrapPassword = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$readerPassword = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$marker = [Guid]::NewGuid().ToString('N')
$containerId = $null
$owned = $false
function Require-Success([string] $description) {
  if ($LASTEXITCODE -ne 0) { throw "$description failed; created resources retained." }
}
try {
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
ALTER ROLE b5reader SET default_transaction_read_only = on;
CREATE DATABASE b5fixture;
REVOKE ALL ON DATABASE b5fixture FROM PUBLIC;
GRANT CONNECT ON DATABASE b5fixture TO b5reader;
COMMENT ON DATABASE b5fixture IS '$marker';
"@
  $setup | docker exec -i $containerId psql -X -q -v ON_ERROR_STOP=1 -U b5bootstrap -d postgres 2>$null | Out-Null
  Require-Success 'Synthetic role/database setup'
  "REVOKE CREATE ON SCHEMA public FROM PUBLIC;" | docker exec -i $containerId psql -X -q -v ON_ERROR_STOP=1 -U b5bootstrap -d b5fixture 2>$null | Out-Null
  Require-Success 'Fixture schema privilege setup'
  $identity = @'
SELECT current_user, current_database(), current_setting('server_version_num'), current_setting('transaction_read_only'), r.rolsuper, r.rolcreatedb, r.rolcreaterole, r.rolinherit, shobj_description(d.oid, 'pg_database'), has_database_privilege(current_user, current_database(), 'CREATE'), has_database_privilege(current_user, current_database(), 'TEMPORARY'), has_schema_privilege(current_user, 'public', 'CREATE'), NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member = r.oid)
FROM pg_catalog.pg_roles r CROSS JOIN pg_catalog.pg_database d WHERE r.rolname = current_user AND d.datname = current_database();
'@
  $observed = $identity | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null
  Require-Success 'Reader identity verification'
  $f = "$observed".Split('|')
  if ($f.Count -ne 13 -or $f[0] -ne 'b5reader' -or $f[1] -ne 'b5fixture' -or $f[2] -notmatch '^17\d{4}$' -or $f[3] -ne 'on' -or ($f[4..7] -join '') -ne 'ffff' -or $f[8] -ne $marker -or ($f[9..11] -join '') -ne 'fff' -or $f[12] -ne 't') { throw 'Reader privilege or cluster identity check failed.' }
  $query = @'
BEGIN READ ONLY;
SELECT attname FROM pg_catalog.pg_attribute WHERE attrelid = 'pg_catalog.pg_class'::pg_catalog.regclass AND attnum < 0 AND NOT attisdropped ORDER BY attname;
ROLLBACK;
'@
  $columns = @($query | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture 2>$null)
  Require-Success 'Read-only catalog query'
  foreach ($name in @('ctid','tableoid','xmin','cmin','xmax','cmax')) { if ($columns -notcontains $name) { throw 'Expected catalog system column missing.' } }
  Write-Output 'Verified restricted read-only role on PostgreSQL 17 and six expected system columns; no generated migration SQL executed.'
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
