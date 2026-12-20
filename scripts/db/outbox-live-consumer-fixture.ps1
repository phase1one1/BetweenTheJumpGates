# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-live-outbox-$nonce"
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
  # Fixed synthetic schema and a single consumer only; no production policy.
  $setup = @'
CREATE TABLE public.frontier (phase text PRIMARY KEY,last_seq int NOT NULL);
INSERT INTO public.frontier VALUES ('good',1),('broken',1);
CREATE TABLE public.outbox (phase text NOT NULL,seq int NOT NULL,PRIMARY KEY(phase,seq));
INSERT INTO public.outbox VALUES ('good',1),('broken',1);
CREATE TABLE public.cursor_state (phase text PRIMARY KEY,last_seq int NOT NULL);
INSERT INTO public.cursor_state VALUES ('good',0),('broken',0);
CREATE TABLE public.seen (phase text NOT NULL,seq int NOT NULL,PRIMARY KEY(phase,seq));
CREATE FUNCTION public.fixture_barrier() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF NEW.phase='good' AND NEW.seq=1 THEN PERFORM pg_sleep(25); END IF;
  RETURN NEW;
END $body$;
CREATE TRIGGER fixture_barrier BEFORE INSERT ON public.seen FOR EACH ROW EXECUTE FUNCTION public.fixture_barrier();
'@
  $null=Query $setup
  $guard="DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  foreach ($phase in @('good','broken')) {
    if ($phase -eq 'good') {
      # One statement advances only from rows inserted in its own snapshot.
      $consumer="WITH inserted AS (INSERT INTO public.seen SELECT phase,seq FROM public.outbox WHERE phase='good' AND seq>(SELECT last_seq FROM public.cursor_state WHERE phase='good') RETURNING seq) UPDATE public.cursor_state SET last_seq=COALESCE((SELECT max(seq) FROM inserted),last_seq) WHERE phase='good';"
    } else {
      # Deliberately broken transaction takes a second READ COMMITTED snapshot.
      $consumer="BEGIN ISOLATION LEVEL READ COMMITTED;`nINSERT INTO public.seen SELECT phase,seq FROM public.outbox WHERE phase='broken' AND seq>(SELECT last_seq FROM public.cursor_state WHERE phase='broken');`nSELECT pg_sleep(25);`nUPDATE public.cursor_state SET last_seq=(SELECT max(seq) FROM public.outbox WHERE phase='broken') WHERE phase='broken';`nCOMMIT;"
    }
    "$guard`n$consumer" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-live-$phase.sql" 2>$null | Out-Null; Check 'Writing fixed consumer SQL'
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_live_$phase" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-live-$phase.sql > /dev/null 2>&1 && touch /tmp/b5-live-$phase.ok"; Check 'Starting consumer'
    # PgSleep in the trigger (good) or explicit SQL (broken) is the barrier.
    $seen=$false
    for ($n=0; $n -lt 40; $n++) {
      $active=Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_live_$phase' AND backend_type='client backend' AND state='active' AND wait_event='PgSleep' AND xact_start IS NOT NULL;"
      if ($active -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200
    }
    if (-not $seen) { throw 'Consumer barrier not observed.' }
    # Producer allocates and commits seq 2 through the same synthetic frontier.
    $producer="BEGIN ISOLATION LEVEL READ COMMITTED; WITH allocated AS (UPDATE public.frontier SET last_seq=last_seq+1 WHERE phase='$phase' RETURNING last_seq) INSERT INTO public.outbox SELECT '$phase',last_seq FROM allocated; COMMIT;"
    $null=Query "$guard`n$producer"
    if ((Query "SELECT (SELECT count(*) FROM public.outbox WHERE phase='$phase' AND seq=2),(SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_live_$phase' AND state='active' AND wait_event='PgSleep');") -cne '1|1') { throw 'Producer commit did not overlap consumer barrier.' }
    $done=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name='b5_live_$phase';") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $done) { throw 'Consumer timeout.' }
    docker exec -u postgres $id test -f "/tmp/b5-live-$phase.ok"; if ($LASTEXITCODE -ne 0) { throw 'Consumer did not complete.' }
    $state=Query "SELECT (SELECT last_seq FROM public.cursor_state WHERE phase='$phase'),(SELECT count(*) FROM public.seen WHERE phase='$phase' AND seq=1),(SELECT count(*) FROM public.seen WHERE phase='$phase' AND seq=2);"
    $expected=if ($phase -eq 'good') { '1|1|0' } else { '2|1|0' }
    if ($state -cne $expected) { throw 'First batch state mismatch.' }
    if ($phase -eq 'good') {
      $null=Query "$guard`n$consumer"
      if ((Query "SELECT (SELECT last_seq FROM public.cursor_state WHERE phase='good'),(SELECT count(*) FROM public.seen WHERE phase='good' AND seq=1),(SELECT count(*) FROM public.seen WHERE phase='good' AND seq=2);") -cne '2|1|1') { throw 'Next batch did not consume the pending event.' }
    } else {
      $null=Query "INSERT INTO public.seen SELECT phase,seq FROM public.outbox WHERE phase='broken' AND seq>(SELECT last_seq FROM public.cursor_state WHERE phase='broken') ON CONFLICT DO NOTHING;"
      if ((Query "SELECT count(*) FROM public.seen WHERE phase='broken' AND seq=2;") -cne '0') { throw 'Broken consumer did not skip the event.' }
    }
    Write-Output "Observed $phase synthetic consumer outcome."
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
