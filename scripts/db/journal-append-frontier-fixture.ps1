# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-journal-append-$nonce"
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
  # Fixed synthetic contiguous allocator; not an accepted production policy.
  $setup=@'
CREATE TABLE public.frontier (phase text PRIMARY KEY,last_seq int NOT NULL,last_tick int NOT NULL,last_ord int NOT NULL);
INSERT INTO public.frontier VALUES ('commit',0,0,0),('rollback',0,0,0);
CREATE TABLE public.event (phase text NOT NULL,seq int NOT NULL,tick int NOT NULL,ord int NOT NULL,label text NOT NULL,PRIMARY KEY(phase,seq),UNIQUE(phase,tick,ord));
CREATE TABLE public.checkpoint (phase text PRIMARY KEY,frontier int NOT NULL);
INSERT INTO public.checkpoint VALUES ('commit',1),('rollback',0);
CREATE TABLE public.seen (phase text NOT NULL,seq int NOT NULL,PRIMARY KEY(phase,seq));
CREATE TABLE public.bad_event (seq int PRIMARY KEY,tick int NOT NULL,ord int NOT NULL);
INSERT INTO public.bad_event VALUES (1,42,1),(3,42,2);
CREATE TABLE public.bad_checkpoint (frontier int NOT NULL);
INSERT INTO public.bad_checkpoint VALUES (3);
CREATE TABLE public.bad_seen (seq int PRIMARY KEY);
CREATE FUNCTION public.fixture_append(p_phase text,p_seq int,p_tick int,p_ord int,p_label text) RETURNS void LANGUAGE plpgsql AS $body$
DECLARE f public.frontier%ROWTYPE; changed bigint;
BEGIN
  SELECT * INTO f FROM public.frontier WHERE phase=p_phase FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0004', MESSAGE='fixture_frontier_missing'; END IF;
  IF p_seq IS NOT NULL AND p_seq<>f.last_seq+1 THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_stale_sequence'; END IF;
  IF (p_tick,p_ord)<=(f.last_tick,f.last_ord) THEN RAISE EXCEPTION USING ERRCODE='P0003', MESSAGE='fixture_stale_order'; END IF;
  UPDATE public.frontier SET last_seq=f.last_seq+1,last_tick=p_tick,last_ord=p_ord WHERE phase=p_phase;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>1 THEN RAISE EXCEPTION USING ERRCODE='P0004', MESSAGE='fixture_frontier_count'; END IF;
  INSERT INTO public.event VALUES (p_phase,f.last_seq+1,p_tick,p_ord,p_label);
END $body$;
'@
  $null=Query $setup
  $guard="DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  foreach ($phase in @('commit','rollback')) {
    $finish=if ($phase -eq 'rollback') { 'ROLLBACK' } else { 'COMMIT' }
    # Fixed tick/ord candidates; frontier update and event insertion are atomic.
    $a="BEGIN ISOLATION LEVEL READ COMMITTED;`nSELECT public.fixture_append('$phase',NULL,42,1,'a');`nSELECT pg_sleep(25);`n$finish;"
    $b="BEGIN ISOLATION LEVEL READ COMMITTED;`nSELECT public.fixture_append('$phase',NULL,43,1,'b');`nCOMMIT;"
    foreach ($worker in @('a','b')) { $sql=if ($worker -eq 'a') { $a } else { $b }; "$guard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-append-$phase-$worker.sql" 2>$null | Out-Null; Check 'Writing fixed SQL' }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_append_${phase}_a" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-append-$phase-a.sql > /dev/null 2>&1 && touch /tmp/b5-append-$phase-a.ok"; Check 'Starting first appender'
    $seen=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_append_${phase}_a' AND state='active' AND backend_xid IS NOT NULL AND query LIKE '%pg_sleep(25)%';") -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $seen) { throw 'First appender boundary not observed.' }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_append_${phase}_b" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-append-$phase-b.sql > /dev/null 2>&1 && touch /tmp/b5-append-$phase-b.ok"; Check 'Starting second appender'
    $blocked=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_append_${phase}_a' AND b.application_name='b5_append_${phase}_b' AND a.datname='b5fixture' AND b.datname='b5fixture' AND a.usename='b5bootstrap' AND b.usename='b5bootstrap';") -ceq '1') { $blocked=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $blocked) { throw 'Second appender not observed blocking.' }
    $done=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_append_${phase}_a','b5_append_${phase}_b');") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $done) { throw 'Appender timeout.' }
    foreach ($file in @("/tmp/b5-append-$phase-a.ok","/tmp/b5-append-$phase-b.ok")) { docker exec -u postgres $id test -f $file; if ($LASTEXITCODE -ne 0) { throw 'Appender completion missing.' } }
    $expected=if ($phase -eq 'commit') { '2|43|1|1|1' } else { '1|43|1|0|1' }
    $bSeq=if ($phase -eq 'commit') { 2 } else { 1 }
    $state=Query "SELECT (SELECT last_seq FROM public.frontier WHERE phase='$phase'),(SELECT last_tick FROM public.frontier WHERE phase='$phase'),(SELECT last_ord FROM public.frontier WHERE phase='$phase'),(SELECT count(*) FROM public.event WHERE phase='$phase' AND seq=1 AND tick=42 AND ord=1 AND label='a'),(SELECT count(*) FROM public.event WHERE phase='$phase' AND seq=$bSeq AND tick=43 AND ord=1 AND label='b');"
    if ($state -cne $expected) { throw 'Appender state mismatch.' }
    # A synthetic replay checkpoint consumes B and advances from inserted rows.
    $null=Query "WITH inserted AS (INSERT INTO public.seen SELECT phase,seq FROM public.event WHERE phase='$phase' AND seq>(SELECT frontier FROM public.checkpoint WHERE phase='$phase') RETURNING seq) UPDATE public.checkpoint SET frontier=COALESCE((SELECT max(seq) FROM inserted),frontier) WHERE phase='$phase';"
    if ((Query "SELECT (SELECT frontier FROM public.checkpoint WHERE phase='$phase'),(SELECT count(*) FROM public.seen WHERE phase='$phase' AND seq=$bSeq);") -cne "$bSeq|1") { throw 'Checkpoint replay missed appended event.' }
    Write-Output "Observed $phase append and checkpoint outcome."
  }
  # Fixed synthetic refusal: a stale explicit seq or non-increasing tick/order
  # cannot be accepted by this candidate. No production allocator is selected.
  foreach ($case in @('sequence','order')) {
    # Each case violates only one proposed condition: (seq=1,tick=44) or
    # (seq=3,tick=43) after committed frontier (seq=2,tick=43,ord=1).
    $requestedSeq=if ($case -eq 'sequence') { 1 } else { 3 }
    $requestedTick=if ($case -eq 'sequence') { 44 } else { 43 }
    $refusal="\set VERBOSITY verbose`nBEGIN ISOLATION LEVEL READ COMMITTED;`nSELECT public.fixture_append('commit',$requestedSeq,$requestedTick,1,'stale');`nCOMMIT;"
    "$guard`n$refusal" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-append-$case-refusal.sql" 2>$null | Out-Null; Check 'Writing refusal SQL'
    $diagnostic=if ($case -eq 'sequence') { 'P0002: fixture_stale_sequence' } else { 'P0003: fixture_stale_order' }
    $pattern="^psql:/tmp/b5-append-$case-refusal\.sql:[0-9]+: ERROR: +$diagnostic`$"
    $null=docker exec -u postgres -e "PGPASSWORD=$password" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-append-$case-refusal.sql > /tmp/b5-append-$case-refusal.log 2>&1; status=`$?; if [ `$status -ne 0 ] && grep -Eq '$pattern' /tmp/b5-append-$case-refusal.log; then exit 0; else exit 1; fi"; Check 'Stale append refusal'
  }
  if ((Query "SELECT (SELECT last_seq FROM public.frontier WHERE phase='commit'),(SELECT count(*) FROM public.event WHERE phase='commit');") -cne '2|2') { throw 'Refusal changed committed state.' }
  # Standalone broken control: late seq 2 sits behind already checkpointed seq 3.
  $null=Query "INSERT INTO public.bad_event VALUES (2,43,1); INSERT INTO public.bad_seen SELECT seq FROM public.bad_event WHERE seq>(SELECT frontier FROM public.bad_checkpoint);"
  if ((Query "SELECT (SELECT count(*) FROM public.bad_event),(SELECT count(*) FROM public.bad_seen WHERE seq=2),(SELECT frontier FROM public.bad_checkpoint);") -cne '3|0|3') { throw 'Backfill negative control did not show missed event.' }
  Write-Output 'Observed stale refusal and broken backfill control.'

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
