# Explicit opt-in synthetic experiment. Not yet executed or independently approved.
# Creates a new no-network PostgreSQL container; never accesses campaign data.
# Stopping retains container metadata but destroys its tmpfs database and files.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$container = "b5-journal-race-$nonce"
$password = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$marker = [Guid]::NewGuid().ToString('N')
$containerId = $null
$creationSucceeded = $false
$failed = $false
function Require-Success([string] $label) { if ($LASTEXITCODE -ne 0) { throw "$label failed; resources retained." } }
function Query([string] $sql) {
  $out = $sql | docker exec -i -e "PGPASSWORD=$password" $containerId psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture 2>$null
  Require-Success 'Fixture query'
  return "$out"
}
try {
  $imageInfo = (docker image inspect $image | ConvertFrom-Json)[0]
  Require-Success 'Image inspection'
  if (-not $imageInfo.Id -or -not ($imageInfo.RepoDigests -contains "postgres@$digest")) { throw 'Pinned image absent.' }
  $containerId = docker run -d --pull=never --network none --name $container --tmpfs '/var/lib/postgresql/data:rw,nosuid,nodev,noexec' -e POSTGRES_USER=b5bootstrap -e "POSTGRES_PASSWORD=$password" -e POSTGRES_DB=b5fixture $image
  Require-Success 'Fixture creation'
  $creationSucceeded = $true
  Write-Output "Retained container: $container"
  $info = (docker inspect $containerId | ConvertFrom-Json)[0]
  Require-Success 'Container inspection'
  if ($info.Name -cne "/$container" -or $info.Id -cne $containerId) { throw 'Container identity mismatch.' }
  if ($info.Image -cne $imageInfo.Id -or $info.Config.Image -cne $image -or $info.HostConfig.NetworkMode -cne 'none') { throw 'Image or network mismatch.' }
  if (@($info.Mounts | Where-Object { $null -ne $_ -and $_.Type -ne 'tmpfs' }).Count -ne 0 -or @($info.HostConfig.Binds | Where-Object { $null -ne $_ }).Count -ne 0 -or -not $info.HostConfig.Tmpfs.'/var/lib/postgresql/data') { throw 'Mount isolation failed.' }
  if (@($info.HostConfig.PortBindings.PSObject.Properties | Where-Object { $null -ne $_ }).Count -ne 0 -or @($info.NetworkSettings.Ports.PSObject.Properties | Where-Object { $null -ne $_ -and @($_.Value | Where-Object { $null -ne $_ }).Count -gt 0 }).Count -ne 0 -or @($info.NetworkSettings.Networks.PSObject.Properties | Where-Object { $_.Name -ne 'none' }).Count -ne 0) { throw 'Port or network isolation failed.' }
  $ready = $false
  for ($n=0; $n -lt 30; $n++) { docker exec $containerId pg_isready -q -U b5bootstrap -d b5fixture; if ($LASTEXITCODE -eq 0) { $ready=$true; break }; Start-Sleep -Milliseconds 500 }
  if (-not $ready) { throw 'Synthetic cluster did not become ready.' }
  # Bootstrap connects only inside the verified container and stamps its database.
  "COMMENT ON DATABASE b5fixture IS '$marker';" | docker exec -i $containerId psql -X -q -v ON_ERROR_STOP=1 -U b5bootstrap -d b5fixture 2>$null | Out-Null
  Require-Success 'Cluster marker'
  $identity = Query "SELECT current_database(),current_user,current_setting('server_version_num'),shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database();"
  if ($identity -cne "b5fixture|b5bootstrap|170012|$marker") { throw 'Cluster identity mismatch.' }
  $schema = @'
SET statement_timeout='45s';
CREATE TABLE public.race_unique (campaign text NOT NULL, room text NOT NULL, generation int NOT NULL, tick int NOT NULL, source text NOT NULL, UNIQUE(campaign,room,generation,tick));
CREATE TABLE public.race_broken (campaign text NOT NULL, room text NOT NULL, generation int NOT NULL, tick int NOT NULL, source text NOT NULL);
'@
  $null = Query $schema
  foreach ($phase in @('unique','broken')) {
    if ($phase -eq 'unique') { $table='race_unique'; $conflict=' ON CONFLICT DO NOTHING' } else { $table='race_broken'; $conflict='' }
    # SQL is composed only from the two fixed allowlisted table names above.
    $guard = "DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$;"
    $a = "$guard SET statement_timeout='45s'; BEGIN; INSERT INTO public.$table VALUES ('c','r',1,1,'a'); SELECT pg_sleep(25); COMMIT;"
    $b = "$guard SET statement_timeout='45s'; BEGIN; INSERT INTO public.$table VALUES ('c','r',1,1,'b')$conflict; COMMIT;"
    foreach ($worker in @('a','b')) {
      $sql = if ($worker -eq 'a') { $a } else { $b }
      $sql | docker exec -i -u postgres $containerId sh -c "cat > /tmp/b5-$phase-$worker.sql" 2>$null | Out-Null
      Require-Success 'Writing fixed SQL'
    }
    $null = docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_${phase}_a" $containerId sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-$phase-a.sql > /dev/null 2>&1 && touch /tmp/b5-$phase-a.ok"
    Require-Success 'Starting first writer'
    $observed = $false
    for ($n=0; $n -lt 30; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_${phase}_a' AND state='active' AND query LIKE '%pg_sleep(25)%';") -ceq '1') { $observed=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $observed) { throw 'First writer not observed holding its transaction.' }
    $null = docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_${phase}_b" $containerId sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-$phase-b.sql > /dev/null 2>&1 && touch /tmp/b5-$phase-b.ok"
    Require-Success 'Starting second writer'
    $overlap = $false
    for ($n=0; $n -lt 40; $n++) {
      if ($phase -eq 'unique') { $probe = "SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_unique_a' AND b.application_name='b5_unique_b' AND a.datname='b5fixture' AND b.datname='b5fixture';" }
      else { $probe = "SELECT CASE WHEN (SELECT count(*) FROM public.race_broken WHERE source='b')=1 AND EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name='b5_broken_a' AND datname='b5fixture' AND state='active' AND query LIKE '%pg_sleep(25)%') THEN 1 ELSE 0 END;" }
      if ((Query $probe) -ceq '1') { $overlap=$true; break }; Start-Sleep -Milliseconds 200
    }
    if (-not $overlap) { throw 'Required overlapping transaction state was not observed.' }
    $finished=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_${phase}_a','b5_${phase}_b');") -ceq '0') { $finished=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $finished) { throw 'Writers did not finish within the bound.' }
    foreach ($worker in @('a','b')) { docker exec -u postgres $containerId test -f "/tmp/b5-$phase-$worker.ok"; if ($LASTEXITCODE -ne 0) { throw 'A fixture writer did not report successful completion.' } }
    $rows = Query "SELECT count(*) FROM public.$table WHERE campaign='c' AND room='r' AND generation=1 AND tick=1;"
    if (($phase -eq 'unique' -and $rows -cne '1') -or ($phase -eq 'broken' -and $rows -cne '2')) { throw 'Unexpected fixture outcome.' }
    Write-Output "Verified $phase concurrency outcome: $rows committed rows."
  }
} catch {
  Write-Error "Fixture stopped: $($_.Exception.Message)" -ErrorAction Continue
  if (-not $creationSucceeded) { Write-Output "Creation was not confirmed; inspect $container manually if needed." }
  $failed=$true
}
finally {
  # A later verification can fail before isolation is established. Reinspect
  # the returned full ID and unique name before stopping; never guess a target.
  if ($creationSucceeded -and $containerId) {
    $verified = $false
    if ("$containerId" -cmatch '^[0-9a-f]{64}$') {
      try {
        $cleanupInfo = (docker inspect $containerId 2>$null | ConvertFrom-Json)[0]
        if ($LASTEXITCODE -eq 0 -and $cleanupInfo.Id -ceq $containerId -and $cleanupInfo.Name -ceq "/$container") { $verified = $true }
      } catch { $verified = $false }
    }
    if (-not $verified) { Write-Error "Cannot verify fixture identity for stopping; inspect $container manually." -ErrorAction Continue; $failed=$true }
    else {
      $null = docker stop $containerId
      if ($LASTEXITCODE -ne 0) { Write-Error "Unable to stop retained fixture $container." -ErrorAction Continue; $failed=$true }
      else { Write-Output "Stopped and retained container metadata: $container; tmpfs contents were discarded." }
    }
  }
}
if ($failed) { exit 1 }
