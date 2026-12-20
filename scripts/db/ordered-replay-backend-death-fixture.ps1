# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-ordered-replay-$nonce"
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
  # Synthetic operations and checkpoint semantics, not an approved schema.
  $setup=@'
CREATE TABLE public.campaign_fact (id text PRIMARY KEY);
INSERT INTO public.campaign_fact VALUES ('existing');
CREATE TABLE public.room_event (seq int PRIMARY KEY,id text UNIQUE NOT NULL,tick int NOT NULL,ord int NOT NULL,op text NOT NULL,amount int NOT NULL,UNIQUE(tick,ord));
INSERT INTO public.room_event VALUES (1,'e1',42,1,'add',3),(2,'e2',42,2,'multiply',2);
CREATE TABLE public.checkpoint (phase text PRIMARY KEY,value int NOT NULL,frontier int NOT NULL);
INSERT INTO public.checkpoint VALUES ('pre',4,0),('mid',7,1),('done',14,2),('reverse',4,0),('global_seen',4,0);
CREATE TABLE public.global_seen (id text PRIMARY KEY);
INSERT INTO public.global_seen VALUES ('e1'),('e2');
CREATE FUNCTION public.fixture_replay(p_phase text) RETURNS void LANGUAGE plpgsql AS $body$
DECLARE state int; applied int; e record;
BEGIN
  SELECT value,frontier INTO state,applied FROM public.checkpoint WHERE phase=p_phase FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_checkpoint_missing'; END IF;
  FOR e IN SELECT * FROM public.room_event WHERE seq>applied ORDER BY tick,ord LOOP
    IF e.op='add' THEN state:=state+e.amount;
    ELSIF e.op='multiply' THEN state:=state*e.amount;
    ELSE RAISE EXCEPTION USING ERRCODE='P0003', MESSAGE='fixture_operation_unknown'; END IF;
    applied:=e.seq;
  END LOOP;
  UPDATE public.checkpoint SET value=state,frontier=applied WHERE phase=p_phase;
END $body$;
'@
  $null=Query $setup
  # This particular fixture uses seq as frontier while replay ordering uses
  # tick/ord. Assert their strict monotonic relationship before any replay.
  $preflight="SELECT count(*) FROM (SELECT seq,lag(seq) OVER (ORDER BY tick,ord) AS previous FROM public.room_event) ordered WHERE previous IS NOT NULL AND seq<=previous;"
  if ((Query $preflight) -cne '0') { throw 'Fixture sequence does not increase in replay order.' }
  # Deliberately inverted fixed values must be rejected by the same condition.
  $inverted="SELECT count(*) FROM (SELECT seq,lag(seq) OVER (ORDER BY tick,ord) AS previous FROM (VALUES (2,42,1),(1,42,2)) AS fixture(seq,tick,ord)) ordered WHERE previous IS NOT NULL AND seq<=previous;"
  if ((Query $inverted) -cne '1') { throw 'Inverted sequence negative control failed.' }
  $guard="DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='55s';"
  $sql="BEGIN ISOLATION LEVEL READ COMMITTED;`nSELECT public.fixture_replay('pre');`nSELECT pg_sleep(40);`nCOMMIT;"
  "$guard`n$sql" | docker exec -i -u postgres $id sh -c 'cat > /tmp/b5-ordered-pre.sql' 2>$null | Out-Null; Check 'Writing fixed replay SQL'
  $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e PGAPPNAME=b5_ordered_pre $id psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-ordered-pre.sql; Check 'Starting replay backend'
  $predicate="datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_ordered_pre' AND backend_type='client backend' AND state='active' AND query LIKE '%SELECT pg_sleep(40);%' AND xact_start IS NOT NULL AND backend_xid IS NOT NULL"
  $found=$false
  for ($n=0; $n -lt 40; $n++) {
    $backend=Query "SELECT pid,extract(epoch FROM backend_start) FROM pg_stat_activity WHERE $predicate;"
    if ($backend -cmatch '^([1-9][0-9]*)\|([0-9]+(?:\.[0-9]+)?)$') { $pidValue=$Matches[1]; $startValue=$Matches[2]; $found=$true; break }
    if ($backend -cne '') { throw 'Backend identity ambiguous.' }; Start-Sleep -Milliseconds 200
  }
  if (-not $found) { throw 'Replay boundary not observed.' }
  if ((Query "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE $predicate AND pid=$pidValue AND extract(epoch FROM backend_start)=$startValue;") -cne 't') { throw 'Verified backend termination failed.' }
  $gone=$false
  for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE pid=$pidValue AND extract(epoch FROM backend_start)=$startValue;") -ceq '0') { $gone=$true; break }; Start-Sleep -Milliseconds 200 }
  if (-not $gone) { throw 'Backend did not disappear.' }
  if ((Query "SELECT value,frontier FROM public.checkpoint WHERE phase='pre';") -cne '4|0') { throw 'Precommit replay was not rolled back.' }
  foreach ($phase in @('pre','mid','done')) {
    # Calling twice models checkpoint-aware retry, not an external side effect.
    $null=Query "$guard`nSELECT public.fixture_replay('$phase'); SELECT public.fixture_replay('$phase');"
    if ((Query "SELECT value,frontier FROM public.checkpoint WHERE phase='$phase';") -cne '14|2') { throw 'Ordered replay result mismatch.' }
  }
  # Broken reverse-order replay: (4 * 2) + 3 = 11, not (4 + 3) * 2 = 14.
  $reverse=@'
DO $body$ DECLARE state int := 4; e record; BEGIN
  FOR e IN SELECT * FROM public.room_event ORDER BY tick DESC,ord DESC LOOP
    IF e.op='add' THEN state:=state+e.amount; ELSE state:=state*e.amount; END IF;
  END LOOP;
  UPDATE public.checkpoint SET value=state,frontier=2 WHERE phase='reverse';
END $body$;
'@
  $null=Query $reverse
  if ((Query "SELECT value,frontier FROM public.checkpoint WHERE phase='reverse';") -cne '11|2') { throw 'Reverse-order control mismatch.' }
  # Broken global seen set skips events missing from an older checkpoint.
  $brokenSeen=@'
DO $body$ DECLARE state int := 4; e record; BEGIN
  FOR e IN SELECT * FROM public.room_event WHERE id NOT IN (SELECT id FROM public.global_seen) ORDER BY tick,ord LOOP
    IF e.op='add' THEN state:=state+e.amount; ELSE state:=state*e.amount; END IF;
  END LOOP;
  UPDATE public.checkpoint SET value=state,frontier=2 WHERE phase='global_seen';
END $body$;
'@
  $null=Query $brokenSeen
  if ((Query "SELECT value,frontier FROM public.checkpoint WHERE phase='global_seen';") -cne '4|2') { throw 'Global-seen control mismatch.' }
  if ((Query "SELECT (SELECT count(*) FROM public.campaign_fact WHERE id='existing'),(SELECT count(*) FROM public.room_event WHERE (seq,id,tick,ord,op,amount) IN ((1,'e1',42,1,'add',3),(2,'e2',42,2,'multiply',2))),(SELECT count(*) FROM public.room_event);") -cne '1|2|2') { throw 'Committed source facts changed.' }
  Write-Output 'Observed ordered checkpoint replay and both broken controls.'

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
