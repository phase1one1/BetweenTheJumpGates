# Fresh synthetic PostgreSQL cluster only. Retains container/network/artifacts.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$id = [Guid]::NewGuid().ToString('N')
$network = "b5-backup-fixture-net-$id"
$container = "b5-backup-fixture-pg-$id"
$password = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$marker = [Guid]::NewGuid().ToString('N')
$restore = 'b5_test_restore_' + [Guid]::NewGuid().ToString('N').Substring(0,16)
$containerId = $null
$owned = $false
$failed = $false
function Require-Success([string] $description) {
  if ($LASTEXITCODE -ne 0) { throw "$description failed." }
}
try {
  $imageInfo = (docker image inspect $image | ConvertFrom-Json)[0]
  Require-Success 'Image inspection'
  if (-not $imageInfo.Id -or -not ($imageInfo.RepoDigests -contains "postgres@$digest")) { throw 'Pinned image unavailable.' }
  $networkId = docker network create $network
  Require-Success 'Fixture network creation'
  Write-Output "Retained network: $network"
  $networkInfo = (docker network inspect $networkId | ConvertFrom-Json)[0]
  Require-Success 'Network inspection'
  if ($networkInfo.Name -ne $network -or @($networkInfo.Containers.PSObject.Properties | Where-Object { $null -ne $_ }).Count -ne 0) { throw 'Network precondition failed.' }
  $containerId = docker run -d --pull=never --network $networkId --name $container --tmpfs '/var/lib/postgresql/data:rw,nosuid,nodev,noexec' -p '127.0.0.1::5432' -e POSTGRES_USER=b5fixtureowner -e "POSTGRES_PASSWORD=$password" -e POSTGRES_DB=b5_dev $image 2>$null
  Require-Success 'Fixture container creation'
  Write-Output "Retained container: $container"
  $info = (docker inspect $containerId | ConvertFrom-Json)[0]
  Require-Success 'Fixture inspection'
  if ($info.Name -ne "/$container" -or $info.Id -ne $containerId) { throw 'Container identity mismatch.' }
  $owned = $true
  if ($info.Image -ne $imageInfo.Id -or $info.Config.Image -ne $image) { throw 'Image identity mismatch.' }
  if (@($info.Mounts | Where-Object { $null -ne $_ -and $_.Type -ne 'tmpfs' }).Count -ne 0 -or @($info.HostConfig.Binds | Where-Object { $null -ne $_ }).Count -ne 0 -or -not $info.HostConfig.Tmpfs.'/var/lib/postgresql/data') { throw 'Unexpected mount configuration.' }
  if (@($info.NetworkSettings.Networks.PSObject.Properties).Count -ne 1 -or -not $info.NetworkSettings.Networks.$network) { throw 'Unexpected network attachment.' }
  $networkInfo = (docker network inspect $networkId | ConvertFrom-Json)[0]
  Require-Success 'Network peer inspection'
  $peers = @($networkInfo.Containers.PSObject.Properties)
  if ($peers.Count -ne 1 -or $peers[0].Name -ne $containerId) { throw 'Unexpected network peer.' }
  $binding = @($info.NetworkSettings.Ports.'5432/tcp' | Where-Object { $null -ne $_ })
  if ($binding.Count -ne 1 -or $binding[0].HostIp -ne '127.0.0.1' -or $binding[0].HostPort -notmatch '^\d+$') { throw 'Loopback host port not positively verified.' }
  $published = @($info.NetworkSettings.Ports.PSObject.Properties | Where-Object { @($_.Value | Where-Object { $null -ne $_ }).Count -gt 0 })
  if ($published.Count -ne 1 -or $published[0].Name -ne '5432/tcp') { throw 'Unexpected additional published ports.' }
  $port = [int]$binding[0].HostPort
  if ($port -lt 1024 -or $port -gt 65535 -or $port -eq 54329) { throw 'Unsafe host port.' }
  Write-Output "Verified pinned image, tmpfs, sole new network peer and 127.0.0.1:$port."
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    docker exec $containerId pg_isready -q -U b5fixtureowner -d b5_dev
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) { throw 'Fixture not ready.' }
  $fixtureSql = @"
COMMENT ON ROLE b5fixtureowner IS '$marker';
CREATE TABLE public.fixture_backup_rows (id integer PRIMARY KEY, value text NOT NULL);
INSERT INTO public.fixture_backup_rows VALUES (1, 'alpha'), (2, 'beta');
CREATE DATABASE $restore;
"@
  $fixtureSql | docker exec -i $containerId psql -X -q -v ON_ERROR_STOP=1 -U b5fixtureowner -d b5_dev 2>$null | Out-Null
  Require-Success 'Synthetic fixture setup'
  $payload = @{ port = $port; password = $password; marker = $marker; restore = $restore } | ConvertTo-Json -Compress
  $projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
  $payload | wsl -d Ubuntu-24.04 --cd $projectRoot -- .toolchain/node-v24.14.0-linux-x64/bin/node scripts/db/backup-real-fixture.mjs
  Require-Success 'Synthetic backup and restore checks'
} catch {
  # Do not print native command errors or fixture input: they can contain credentials.
  Write-Error 'Synthetic backup fixture stopped; created resources are retained.' -ErrorAction Continue
  $failed = $true
} finally {
  if ($owned) {
    $null = docker stop $containerId
    if ($LASTEXITCODE -ne 0) { Write-Error "Could not stop fixture $container" -ErrorAction Continue; $failed = $true }
    else { Write-Output "Stopped and retained: $container" }
  }
}
if ($failed) { exit 1 }
