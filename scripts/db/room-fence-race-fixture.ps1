# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-room-fence-$nonce"
$password = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$marker = [Guid]::NewGuid().ToString('N')
$id = $null; $created = $false; $failed = $false
function Check([string] $what) { if ($LASTEXITCODE -ne 0) { throw "$what failed." } }
function Query([string] $sql) {
  $result = $sql | docker exec -i -e "PGPASSWORD=$password" $id psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture 2>$null
  Check 'Observer query'; return "$result"
}
try {
  $imageInfo = (docker image inspect $image | ConvertFrom-Json)[0]; Check 'Image inspection'
  if (-not $imageInfo.Id -or -not ($imageInfo.RepoDigests -contains "postgres@$digest")) { throw 'Pinned image unavailable.' }
  $id = docker run -d --pull=never --network none --name $name --tmpfs '/var/lib/postgresql/data:rw,nosuid,nodev,noexec' -e POSTGRES_USER=b5bootstrap -e "POSTGRES_PASSWORD=$password" -e POSTGRES_DB=b5fixture $image
  Check 'Container creation'; $created = $true
  Write-Output "Retained container: $name"
  $info = (docker inspect $id | ConvertFrom-Json)[0]; Check 'Container inspection'
  if ($info.Id -cne $id -or $info.Name -cne "/$name" -or $info.Image -cne $imageInfo.Id -or $info.Config.Image -cne $image -or $info.HostConfig.NetworkMode -cne 'none') { throw 'Identity, image or network mismatch.' }
  if (@($info.Mounts | Where-Object { $null -ne $_ -and $_.Type -ne 'tmpfs' }).Count -ne 0 -or @($info.HostConfig.Binds | Where-Object { $null -ne $_ }).Count -ne 0 -or -not $info.HostConfig.Tmpfs.'/var/lib/postgresql/data') { throw 'Mount isolation failed.' }
  if (@($info.HostConfig.PortBindings.PSObject.Properties | Where-Object { $null -ne $_ }).Count -ne 0 -or @($info.NetworkSettings.Ports.PSObject.Properties | Where-Object { $null -ne $_ -and @($_.Value | Where-Object { $null -ne $_ }).Count -gt 0 }).Count -ne 0 -or @($info.NetworkSettings.Networks.PSObject.Properties | Where-Object { $_.Name -ne 'none' }).Count -ne 0) { throw 'Port or network isolation failed.' }
  $ready=$false
  for ($n=0; $n -lt 30; $n++) { docker exec $id pg_isready -q -U b5bootstrap -d b5fixture; if ($LASTEXITCODE -eq 0) { $ready=$true; break }; Start-Sleep -Milliseconds 500 }
  if (-not $ready) { throw 'Cluster not ready.' }
  "COMMENT ON DATABASE b5fixture IS '$marker';" | docker exec -i $id psql -X -q -v ON_ERROR_STOP=1 -U b5bootstrap -d b5fixture 2>$null | Out-Null; Check 'Marker setup'
  if ((Query "SELECT current_database(),current_user,current_setting('server_version_num'),shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database();") -cne "b5fixture|b5bootstrap|170012|$marker") { throw 'Cluster identity mismatch.' }
  $null = Query "CREATE TABLE public.authority (phase text PRIMARY KEY, generation integer NOT NULL); INSERT INTO public.authority VALUES ('writer_first',1),('replacement_first',1),('broken',1); CREATE TABLE public.journal (phase text NOT NULL, generation integer NOT NULL);"
  $guard = "DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  foreach ($phase in @('writer_first','replacement_first','broken')) {
    # Hard-coded operations for three fixed rows. First client sleeps while its
    # transaction is open, letting the observer verify the real interleaving.
    if ($phase -eq 'writer_first') {
      $a = "BEGIN ISOLATION LEVEL READ COMMITTED; SELECT generation FROM public.authority WHERE phase='writer_first' FOR UPDATE; INSERT INTO public.journal VALUES ('writer_first',1); SELECT pg_sleep(25); COMMIT;"
      $b = "BEGIN ISOLATION LEVEL READ COMMITTED; UPDATE public.authority SET generation=2 WHERE phase='writer_first'; COMMIT;"
    } elseif ($phase -eq 'replacement_first') {
      $a = "BEGIN ISOLATION LEVEL READ COMMITTED; UPDATE public.authority SET generation=2 WHERE phase='replacement_first'; SELECT pg_sleep(25); COMMIT;"
      $b = "BEGIN ISOLATION LEVEL READ COMMITTED; WITH held AS MATERIALIZED (SELECT generation FROM public.authority WHERE phase='replacement_first' FOR UPDATE) INSERT INTO public.journal SELECT 'replacement_first',1 FROM held WHERE generation=1; COMMIT;"
    } else {
      $a = "BEGIN ISOLATION LEVEL READ COMMITTED; SELECT generation FROM public.authority WHERE phase='broken'; SELECT pg_sleep(25); INSERT INTO public.journal VALUES ('broken',1); COMMIT;"
      $b = "BEGIN ISOLATION LEVEL READ COMMITTED; UPDATE public.authority SET generation=2 WHERE phase='broken'; COMMIT;"
    }
    foreach ($worker in @('a','b')) {
      $sql = if ($worker -eq 'a') { $a } else { $b }
      "$guard $sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-$phase-$worker.sql" 2>$null | Out-Null; Check 'Writing fixture SQL'
    }
    foreach ($worker in @('a','b')) {
      $null = docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_${phase}_$worker" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-$phase-$worker.sql > /dev/null 2>&1 && touch /tmp/b5-$phase-$worker.ok"; Check 'Starting worker'
      if ($worker -eq 'a') {
        $seen=$false
        for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_${phase}_a' AND state='active' AND query LIKE '%pg_sleep(25)%';") -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200 }
        if (-not $seen) { throw 'First transaction boundary not observed.' }
      }
    }
    $overlap=$false
    for ($n=0; $n -lt 40; $n++) {
      if ($phase -eq 'broken') { $probe = "SELECT CASE WHEN (SELECT generation FROM public.authority WHERE phase='broken')=2 AND EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name='b5_broken_a' AND datname='b5fixture' AND state='active' AND query LIKE '%pg_sleep(25)%') THEN 1 ELSE 0 END;" }
      else { $probe = "SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_${phase}_a' AND b.application_name='b5_${phase}_b' AND a.datname='b5fixture' AND b.datname='b5fixture';" }
      if ((Query $probe) -ceq '1') { $overlap=$true; break }; Start-Sleep -Milliseconds 200
    }
    if (-not $overlap) { throw 'Required concurrent state not observed.' }
    $done=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_${phase}_a','b5_${phase}_b');") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $done) { throw 'Worker timeout.' }
    foreach ($worker in @('a','b')) { docker exec -u postgres $id test -f "/tmp/b5-$phase-$worker.ok"; if ($LASTEXITCODE -ne 0) { throw 'Worker did not complete successfully.' } }
    $expected = if ($phase -eq 'replacement_first') { '2|0' } else { '2|1' }
    if ((Query "SELECT (SELECT generation FROM public.authority WHERE phase='$phase'),(SELECT count(*) FROM public.journal WHERE phase='$phase' AND generation=1);") -cne $expected) { throw 'Unexpected fixture state.' }
    Write-Output "Observed $phase interleaving and expected result."
  }
} catch {
  Write-Error "Fixture stopped: $($_.Exception.Message)" -ErrorAction Continue; $failed=$true
  if (-not $created) { Write-Output "Creation unconfirmed; inspect $name manually if needed." }
} finally {
  if ($created -and $id) {
    $verified=$false
    if ("$id" -cmatch '^[0-9a-f]{64}$') { try { $cleanup=(docker inspect $id 2>$null | ConvertFrom-Json)[0]; if ($LASTEXITCODE -eq 0 -and $cleanup.Id -ceq $id -and $cleanup.Name -ceq "/$name") { $verified=$true } } catch { $verified=$false } }
    if (-not $verified) { Write-Error "Cannot verify fixture identity; inspect $name manually." -ErrorAction Continue; $failed=$true }
    else { $null=docker stop $id; if ($LASTEXITCODE -ne 0) { Write-Error "Unable to stop $name." -ErrorAction Continue; $failed=$true } else { Write-Output "Stopped and retained metadata: $name; tmpfs contents discarded." } }
  }
}
if ($failed) { exit 1 }
