# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-coupled-tick-$nonce"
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
  # Fixed synthetic lock order and schema for this experiment only.
  $null = Query "CREATE TABLE public.room_authority (phase text PRIMARY KEY, generation int NOT NULL); CREATE TABLE public.ship_authority (phase text NOT NULL, ship text NOT NULL, generation int NOT NULL, PRIMARY KEY(phase,ship)); CREATE TABLE public.tick (phase text PRIMARY KEY); CREATE TABLE public.shot (phase text PRIMARY KEY); CREATE TABLE public.damage (phase text PRIMARY KEY); CREATE TABLE public.campaign_fact (id text PRIMARY KEY); INSERT INTO public.campaign_fact VALUES ('existing'); INSERT INTO public.room_authority VALUES ('writer_first',1),('transfer_first',1),('broken',1); INSERT INTO public.ship_authority VALUES ('writer_first','a',1),('writer_first','b',1),('transfer_first','a',1),('transfer_first','b',1),('broken','a',1),('broken','b',1);"
  $guard = "DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  foreach ($phase in @('writer_first','transfer_first','broken')) {
    # Writer's fixed validation locks room then ships in lexical order before effects.
    $writer = @"
BEGIN ISOLATION LEVEL READ COMMITTED;
DO `$body`$ DECLARE rg int; ag int; bg int; BEGIN
  SELECT generation INTO rg FROM public.room_authority WHERE phase='$phase' FOR UPDATE;
  SELECT generation INTO ag FROM public.ship_authority WHERE phase='$phase' AND ship='a' FOR UPDATE;
  SELECT generation INTO bg FROM public.ship_authority WHERE phase='$phase' AND ship='b' FOR UPDATE;
  IF rg IS DISTINCT FROM 1 OR ag IS DISTINCT FROM 1 OR bg IS DISTINCT FROM 1 THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_stale_authority'; END IF;
  INSERT INTO public.tick VALUES ('$phase');
  INSERT INTO public.shot VALUES ('$phase');
  INSERT INTO public.damage VALUES ('$phase');
END `$body`$;
"@
    if ($phase -eq 'writer_first') {
      $a = "$writer`nSELECT pg_sleep(25);`nCOMMIT;"
      $b = "BEGIN ISOLATION LEVEL READ COMMITTED;`nUPDATE public.ship_authority SET generation=2 WHERE phase='writer_first' AND ship='b';`nCOMMIT;"
    } elseif ($phase -eq 'transfer_first') {
      $a = "BEGIN ISOLATION LEVEL READ COMMITTED;`nUPDATE public.ship_authority SET generation=2 WHERE phase='transfer_first' AND ship='b';`nSELECT pg_sleep(25);`nCOMMIT;"
      $b = "$writer`nCOMMIT;"
    } else {
      # Broken control records and checks the old generation, then unsafely
      # filters only damage against the later generation after transfer.
      $a = @'
BEGIN ISOLATION LEVEL READ COMMITTED;
CREATE TEMP TABLE fixture_precheck (generation int NOT NULL);
INSERT INTO fixture_precheck SELECT generation FROM public.ship_authority WHERE phase='broken' AND ship='b';
DO $body$ BEGIN
  IF (SELECT count(*) FROM fixture_precheck WHERE generation=1) <> 1 OR (SELECT count(*) FROM fixture_precheck) <> 1 THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_bad_precheck'; END IF;
END $body$;
SELECT pg_sleep(25);
INSERT INTO public.tick VALUES ('broken');
INSERT INTO public.shot VALUES ('broken');
INSERT INTO public.damage SELECT 'broken' FROM public.ship_authority WHERE phase='broken' AND ship='b' AND generation=(SELECT generation FROM fixture_precheck);
COMMIT;
'@
      $b = "BEGIN ISOLATION LEVEL READ COMMITTED;`nUPDATE public.ship_authority SET generation=2 WHERE phase='broken' AND ship='b';`nCOMMIT;"
    }
    foreach ($worker in @('a','b')) {
      $sql=if ($worker -eq 'a') { $a } else { $b }
      "\set VERBOSITY verbose`n$guard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-coupled-$phase-$worker.sql" 2>$null | Out-Null; Check 'Writing fixed fixture SQL'
    }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_${phase}_a" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-coupled-$phase-a.sql > /dev/null 2>&1 && touch /tmp/b5-coupled-$phase-a.ok"; Check 'Starting first worker'
    $seen=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_${phase}_a' AND state='active' AND xact_start IS NOT NULL AND query LIKE '%pg_sleep(25)%';") -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $seen) { throw 'First worker boundary not observed.' }
    if ($phase -eq 'transfer_first') {
      $pattern='^psql:/tmp/b5-coupled-transfer_first-b\.sql:[0-9]+: ERROR: +P0002: fixture_stale_authority$'
      $launch="psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-coupled-$phase-b.sql > /tmp/b5-coupled-$phase-b.log 2>&1; status=`$?; if [ `$status -ne 0 ] && grep -Eq '$pattern' /tmp/b5-coupled-$phase-b.log; then touch /tmp/b5-coupled-$phase-b.ok; fi"
    } else { $launch="psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-coupled-$phase-b.sql > /dev/null 2>&1 && touch /tmp/b5-coupled-$phase-b.ok" }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_${phase}_b" $id sh -c $launch; Check 'Starting second worker'
    $observed=$false
    for ($n=0; $n -lt 40; $n++) {
      if ($phase -eq 'broken') { $probe="SELECT CASE WHEN (SELECT generation FROM public.ship_authority WHERE phase='broken' AND ship='b')=2 AND EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name='b5_broken_a' AND datname='b5fixture' AND state='active' AND query LIKE '%pg_sleep(25)%') THEN 1 ELSE 0 END;" }
      else { $probe="SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_${phase}_a' AND b.application_name='b5_${phase}_b' AND a.datname='b5fixture' AND b.datname='b5fixture' AND a.usename='b5bootstrap' AND b.usename='b5bootstrap';" }
      if ((Query $probe) -ceq '1') { $observed=$true; break }; Start-Sleep -Milliseconds 200
    }
    if (-not $observed) { throw 'Required race boundary not observed.' }
    $done=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_${phase}_a','b5_${phase}_b');") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $done) { throw 'Worker timeout.' }
    foreach ($file in @("/tmp/b5-coupled-$phase-a.ok","/tmp/b5-coupled-$phase-b.ok")) { docker exec -u postgres $id test -f $file; if ($LASTEXITCODE -ne 0) { throw 'Worker outcome missing.' } }
    $expected=if ($phase -eq 'writer_first') { '1|1|2|1|1|1|1' } elseif ($phase -eq 'transfer_first') { '1|1|2|0|0|0|1' } else { '1|1|2|1|1|0|1' }
    $state=Query "SELECT (SELECT generation FROM public.room_authority WHERE phase='$phase'),(SELECT generation FROM public.ship_authority WHERE phase='$phase' AND ship='a'),(SELECT generation FROM public.ship_authority WHERE phase='$phase' AND ship='b'),(SELECT count(*) FROM public.tick WHERE phase='$phase'),(SELECT count(*) FROM public.shot WHERE phase='$phase'),(SELECT count(*) FROM public.damage WHERE phase='$phase'),(SELECT count(*) FROM public.campaign_fact WHERE id='existing');"
    if ($state -cne $expected) { throw 'Unexpected coupled-tick state.' }
    Write-Output "Observed $phase synthetic outcome."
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
