# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-consumer-race-$nonce"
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
  # Fixed synthetic single-checkpoint policy only; not a production design.
  $null=Query "CREATE TABLE public.cursor_state (phase text PRIMARY KEY,last_seq int NOT NULL); INSERT INTO public.cursor_state VALUES ('commit',0),('rollback',0),('broken',0); CREATE TABLE public.outbox (phase text NOT NULL,seq int NOT NULL,PRIMARY KEY(phase,seq)); INSERT INTO public.outbox VALUES ('commit',1),('commit',2),('rollback',1),('rollback',2),('broken',1),('broken',2); CREATE TABLE public.seen (phase text NOT NULL,seq int NOT NULL,PRIMARY KEY(phase,seq)); CREATE TABLE public.projection (phase text PRIMARY KEY,value int NOT NULL); INSERT INTO public.projection VALUES ('commit',0),('rollback',0),('broken',0);"
  $guard="DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  foreach ($phase in @('commit','rollback','broken')) {
    if ($phase -ne 'broken') {
      $apply=@"
DO `$body`$ DECLARE checkpoint int; changed bigint; BEGIN
  SELECT last_seq INTO checkpoint FROM public.cursor_state WHERE phase='$phase' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_cursor_missing'; END IF;
  WITH inserted AS (INSERT INTO public.seen SELECT phase,seq FROM public.outbox WHERE phase='$phase' AND seq>checkpoint RETURNING seq),
       counted AS (UPDATE public.projection SET value=value+(SELECT count(*) FROM inserted) WHERE phase='$phase' RETURNING value)
  UPDATE public.cursor_state SET last_seq=COALESCE((SELECT max(seq) FROM inserted),last_seq) WHERE phase='$phase' AND EXISTS (SELECT 1 FROM counted);
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION USING ERRCODE='P0003', MESSAGE='fixture_projection_missing'; END IF;
END `$body`$;
"@
      $finish=if ($phase -eq 'rollback') { 'ROLLBACK' } else { 'COMMIT' }
      $a="BEGIN ISOLATION LEVEL READ COMMITTED;`n$apply`nSELECT pg_sleep(25);`n$finish;"
      $b="BEGIN ISOLATION LEVEL READ COMMITTED;`n$apply`nCOMMIT;"
    } else {
      # Broken consumers persist a stale cursor value before either may write.
      $a=@'
BEGIN ISOLATION LEVEL READ COMMITTED;
CREATE TEMP TABLE fixture_snapshot (last_seq int NOT NULL);
INSERT INTO fixture_snapshot SELECT last_seq FROM public.cursor_state WHERE phase='broken';
DO $body$ BEGIN IF (SELECT count(*) FROM fixture_snapshot WHERE last_seq=0) <> 1 THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_snapshot_mismatch'; END IF; END $body$;
SELECT pg_sleep(25);
UPDATE public.projection SET value=value+(SELECT count(*) FROM public.outbox WHERE phase='broken' AND seq>(SELECT last_seq FROM fixture_snapshot)) WHERE phase='broken';
UPDATE public.cursor_state SET last_seq=2 WHERE phase='broken';
COMMIT;
'@
      $b=$a
    }
    foreach ($worker in @('a','b')) {
      $sql=if ($worker -eq 'a') { $a } else { $b }
      "$guard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-consumer-$phase-$worker.sql" 2>$null | Out-Null; Check 'Writing fixed SQL'
    }
    foreach ($worker in @('a','b')) {
      $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_consumer_${phase}_$worker" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-consumer-$phase-$worker.sql > /dev/null 2>&1 && touch /tmp/b5-consumer-$phase-$worker.ok"; Check 'Starting consumer'
      if ($worker -eq 'a') {
        $seen=$false
        for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_consumer_${phase}_a' AND state='active' AND xact_start IS NOT NULL AND query LIKE '%pg_sleep(25)%';") -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200 }
        if (-not $seen) { throw 'First consumer boundary not observed.' }
      }
    }
    $observed=$false
    for ($n=0; $n -lt 40; $n++) {
      if ($phase -eq 'broken') { $probe="SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name IN ('b5_consumer_broken_a','b5_consumer_broken_b') AND state='active' AND xact_start IS NOT NULL AND query LIKE '%pg_sleep(25)%';"; $expected='2' }
      else { $probe="SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_consumer_${phase}_a' AND b.application_name='b5_consumer_${phase}_b' AND a.datname='b5fixture' AND b.datname='b5fixture' AND a.usename='b5bootstrap' AND b.usename='b5bootstrap';"; $expected='1' }
      if ((Query $probe) -ceq $expected) { $observed=$true; break }; Start-Sleep -Milliseconds 200
    }
    if (-not $observed) { throw 'Required consumer overlap was not observed.' }
    $done=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_consumer_${phase}_a','b5_consumer_${phase}_b');") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $done) { throw 'Consumer timeout.' }
    foreach ($file in @("/tmp/b5-consumer-$phase-a.ok","/tmp/b5-consumer-$phase-b.ok")) { docker exec -u postgres $id test -f $file; if ($LASTEXITCODE -ne 0) { throw 'Consumer completion missing.' } }
    $expected=if ($phase -eq 'broken') { '2|4|0' } else { '2|2|2' }
    $state=Query "SELECT (SELECT last_seq FROM public.cursor_state WHERE phase='$phase'),(SELECT value FROM public.projection WHERE phase='$phase'),(SELECT count(*) FROM public.seen WHERE phase='$phase');"
    if ($state -cne $expected) { throw 'Unexpected checkpoint or projection state.' }
    Write-Output "Observed $phase consumer outcome."
  }
  # Missing cursor must raise a specific, anchored PostgreSQL diagnostic.
  $missing=@'
\set VERBOSITY verbose
BEGIN ISOLATION LEVEL READ COMMITTED;
DO $body$ DECLARE checkpoint int; BEGIN
  SELECT last_seq INTO checkpoint FROM public.cursor_state WHERE phase='missing' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_cursor_missing'; END IF;
END $body$;
COMMIT;
'@
  "$guard`n$missing" | docker exec -i -u postgres $id sh -c 'cat > /tmp/b5-consumer-missing.sql' 2>$null | Out-Null; Check 'Writing missing-cursor SQL'
  $null=docker exec -u postgres -e "PGPASSWORD=$password" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-consumer-missing.sql > /tmp/b5-consumer-missing.log 2>&1; status=`$?; if [ `$status -ne 0 ] && grep -Eq '^psql:/tmp/b5-consumer-missing\.sql:[0-9]+: ERROR: +P0002: fixture_cursor_missing$' /tmp/b5-consumer-missing.log; then exit 0; else exit 1; fi"
  Check 'Missing-cursor refusal'
  if ((Query "SELECT (SELECT count(*) FROM public.cursor_state WHERE phase='missing'),(SELECT count(*) FROM public.seen WHERE phase='missing'),(SELECT count(*) FROM public.projection WHERE phase='missing');") -cne '0|0|0') { throw 'Missing cursor altered state.' }
  Write-Output 'Observed specific missing-cursor refusal.'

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
