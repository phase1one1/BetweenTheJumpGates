# Explicit synthetic catalog experiment. Creates and retains an isolated
# container/network; no host bind mounts, existing volumes, or campaign DB.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$id = [Guid]::NewGuid().ToString('N')
$network = "b5-catalog-net-$id"
$container = "b5-catalog-pg-$id"
$bootstrapPassword = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$readerPassword = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$marker = [Guid]::NewGuid().ToString('N')
function Require-Success([string] $description) {
  if ($LASTEXITCODE -ne 0) { throw "$description failed; any created resources were retained." }
}
try {
  $imageInfo = (docker image inspect $image | ConvertFrom-Json)[0]
  Require-Success 'Local image inspection'
  if (-not $imageInfo.Id -or -not ($imageInfo.RepoDigests -contains "postgres@$digest")) { throw 'Pinned digest not present locally.' }
  $networkId = docker network create --internal $network
  Require-Success 'Internal network creation'
  Write-Output "Retained network: $network"
  $internal = docker network inspect --format '{{.Internal}}' $networkId
  Require-Success 'Internal network inspection'
  if ($internal -ne 'true') { throw 'Network is not internal.' }
  $containerId = docker run -d --pull=never --network $networkId --name $container --tmpfs '/var/lib/postgresql/data:rw,nosuid,nodev,noexec' -p '127.0.0.1::5432' -e POSTGRES_USER=b5bootstrap -e "POSTGRES_PASSWORD=$bootstrapPassword" -e POSTGRES_DB=postgres $image
  Require-Success 'Fixture container creation'
  Write-Output "Retained container: $container"
  $info = (docker inspect $containerId | ConvertFrom-Json)[0]
  Require-Success 'Fixture container inspection'
  if ($info.Image -ne $imageInfo.Id -or $info.Config.Image -ne $image) { throw 'Image identity mismatch.' }
  if (@($info.Mounts | Where-Object { $null -ne $_ -and $_.Type -ne 'tmpfs' }).Count -ne 0 -or @($info.HostConfig.Binds | Where-Object { $null -ne $_ }).Count -ne 0) { throw 'Unexpected bind or volume mount.' }
  if (-not $info.HostConfig.Tmpfs.'/var/lib/postgresql/data') { throw 'PostgreSQL data is not on the required tmpfs.' }
  $ports = @($info.NetworkSettings.Ports.'5432/tcp')
  if ($ports.Count -ne 1 -or $ports[0].HostIp -ne '127.0.0.1' -or $ports[0].HostPort -notmatch '^\d+$') { throw 'Unexpected PostgreSQL port binding.' }
  if (@($info.NetworkSettings.Networks.PSObject.Properties).Count -ne 1 -or -not $info.NetworkSettings.Networks.$network) { throw 'Unexpected network attachment.' }
  Write-Output "Verified pinned image, tmpfs, internal network, and 127.0.0.1:$($ports[0].HostPort)."
  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    docker exec $containerId pg_isready -q -U b5bootstrap -d postgres
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) { throw 'Fixture PostgreSQL did not become ready.' }
  # Only this newly created cluster receives role/database setup. SQL is sent
  # via stdin; fresh passwords are not printed or embedded in command args.
  $setup = @"
CREATE ROLE b5reader LOGIN PASSWORD '$readerPassword' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
ALTER ROLE b5reader SET default_transaction_read_only = on;
CREATE DATABASE b5fixture;
REVOKE CONNECT ON DATABASE b5fixture FROM PUBLIC;
GRANT CONNECT ON DATABASE b5fixture TO b5reader;
COMMENT ON DATABASE b5fixture IS '$marker';
"@
  $setup | docker exec -i $containerId psql -X -q -v ON_ERROR_STOP=1 -U b5bootstrap -d postgres
  Require-Success 'Fixture role and database setup'
  $check = @'
SELECT current_user, current_database(), current_setting('server_version_num'), current_setting('transaction_read_only'), r.rolsuper, r.rolcreatedb, r.rolcreaterole, r.rolinherit, shobj_description(d.oid, 'pg_database')
FROM pg_catalog.pg_roles AS r CROSS JOIN pg_catalog.pg_database AS d
WHERE r.rolname = current_user AND d.datname = current_database();
'@
  $observed = $check | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture
  Require-Success 'Reader identity verification'
  $fields = "$observed".Split('|')
  if ($fields.Count -ne 9 -or $fields[0] -ne 'b5reader' -or $fields[1] -ne 'b5fixture' -or $fields[2] -notmatch '^17\d{4}$' -or $fields[3] -ne 'on' -or ($fields[4..7] -join '') -ne 'ffff' -or $fields[8] -ne $marker) { throw 'Reader or cluster identity check failed.' }
  $query = @'
BEGIN READ ONLY;
SELECT attname FROM pg_catalog.pg_attribute WHERE attrelid = 'pg_catalog.pg_class'::pg_catalog.regclass AND attnum < 0 AND NOT attisdropped ORDER BY attname;
ROLLBACK;
'@
  $columns = @($query | docker exec -i -e "PGPASSWORD=$readerPassword" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5reader -d b5fixture)
  Require-Success 'Read-only catalog query'
  foreach ($name in @('ctid','tableoid','xmin','cmin','xmax','cmax')) { if ($columns -notcontains $name) { throw 'Expected catalog system column missing.' } }
  Write-Output 'Verified restricted read-only role on PostgreSQL 17 and observed the six expected catalog system-column names. No generated migration SQL was executed.'
} catch {
  Write-Error "Catalog experiment stopped: $($_.Exception.Message)"
  exit 1
}
