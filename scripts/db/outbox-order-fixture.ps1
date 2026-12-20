# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-outbox-order-$nonce"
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
  # Fixed synthetic outbox only; candidate frontier is not an approved policy.
  $null=Query "CREATE SEQUENCE public.bad_seq START 1; CREATE TABLE public.bad_outbox (seq int PRIMARY KEY, label text NOT NULL); CREATE TABLE public.bad_cursor (last_seq int NOT NULL); INSERT INTO public.bad_cursor VALUES (0); CREATE TABLE public.bad_seen (label text PRIMARY KEY); CREATE TABLE public.frontier (phase text PRIMARY KEY, last_seq int NOT NULL); INSERT INTO public.frontier VALUES ('commit',0),('rollback',0); CREATE TABLE public.good_outbox (phase text NOT NULL, seq int NOT NULL, label text NOT NULL, PRIMARY KEY(phase,seq)); CREATE TABLE public.good_cursor (phase text PRIMARY KEY, last_seq int NOT NULL); INSERT INTO public.good_cursor VALUES ('commit',0),('rollback',0); CREATE TABLE public.good_seen (phase text NOT NULL,seq int NOT NULL,label text NOT NULL,PRIMARY KEY(phase,label));"
  $guard="DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  foreach ($phase in @('sequence','commit','rollback')) {
    if ($phase -eq 'sequence') {
      $a="BEGIN ISOLATION LEVEL READ COMMITTED;`nINSERT INTO public.bad_outbox VALUES (nextval('public.bad_seq'),'a');`nSELECT pg_sleep(25);`nCOMMIT;"
      $b="BEGIN ISOLATION LEVEL READ COMMITTED;`nINSERT INTO public.bad_outbox VALUES (nextval('public.bad_seq'),'b');`nCOMMIT;"
    } else {
      $finish=if ($phase -eq 'rollback') { 'ROLLBACK' } else { 'COMMIT' }
      $a="BEGIN ISOLATION LEVEL READ COMMITTED;`nWITH allocated AS (UPDATE public.frontier SET last_seq=last_seq+1 WHERE phase='$phase' RETURNING last_seq) INSERT INTO public.good_outbox SELECT '$phase',last_seq,'a' FROM allocated;`nSELECT pg_sleep(25);`n$finish;"
      $b="BEGIN ISOLATION LEVEL READ COMMITTED;`nWITH allocated AS (UPDATE public.frontier SET last_seq=last_seq+1 WHERE phase='$phase' RETURNING last_seq) INSERT INTO public.good_outbox SELECT '$phase',last_seq,'b' FROM allocated;`nCOMMIT;"
    }
    foreach ($worker in @('a','b')) {
      $sql=if ($worker -eq 'a') { $a } else { $b }
      "$guard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-order-$phase-$worker.sql" 2>$null | Out-Null; Check 'Writing fixed SQL'
    }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_order_${phase}_a" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-order-$phase-a.sql > /dev/null 2>&1 && touch /tmp/b5-order-$phase-a.ok"; Check 'Starting first worker'
    $seen=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_order_${phase}_a' AND state='active' AND backend_xid IS NOT NULL AND query LIKE '%pg_sleep(25)%';") -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $seen) { throw 'First transaction boundary not observed.' }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_order_${phase}_b" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-order-$phase-b.sql > /dev/null 2>&1 && touch /tmp/b5-order-$phase-b.ok"; Check 'Starting second worker'
    $observed=$false
    for ($n=0; $n -lt 40; $n++) {
      if ($phase -eq 'sequence') { $probe="SELECT CASE WHEN EXISTS (SELECT 1 FROM public.bad_outbox WHERE seq=2 AND label='b') AND NOT EXISTS (SELECT 1 FROM public.bad_outbox WHERE label='a') AND EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name='b5_order_sequence_a' AND datname='b5fixture' AND state='active' AND query LIKE '%pg_sleep(25)%') THEN 1 ELSE 0 END;" }
      else { $probe="SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_order_${phase}_a' AND b.application_name='b5_order_${phase}_b' AND a.datname='b5fixture' AND b.datname='b5fixture' AND a.usename='b5bootstrap' AND b.usename='b5bootstrap';" }
      if ((Query $probe) -ceq '1') { $observed=$true; break }; Start-Sleep -Milliseconds 200
    }
    if (-not $observed) { throw 'Required commit-order boundary not observed.' }
    if ($phase -eq 'sequence') {
      # Deliberately broken consumer advances to the visible higher sequence.
      $null=Query "BEGIN ISOLATION LEVEL READ COMMITTED; INSERT INTO public.bad_seen SELECT label FROM public.bad_outbox WHERE seq>(SELECT last_seq FROM public.bad_cursor); UPDATE public.bad_cursor SET last_seq=(SELECT max(seq) FROM public.bad_outbox); COMMIT;"
      if ((Query "SELECT (SELECT last_seq FROM public.bad_cursor),(SELECT count(*) FROM public.bad_seen WHERE label='b'),(SELECT count(*) FROM public.bad_seen WHERE label='a');") -cne '2|1|0') { throw 'Broken cursor boundary mismatch.' }
    } else {
      if ((Query "SELECT (SELECT last_seq FROM public.frontier WHERE phase='$phase'),(SELECT count(*) FROM public.good_outbox WHERE phase='$phase'),(SELECT last_seq FROM public.good_cursor WHERE phase='$phase');") -cne '0|0|0') { throw 'Uncommitted frontier unexpectedly visible.' }
    }
    $done=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_order_${phase}_a','b5_order_${phase}_b');") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $done) { throw 'Worker timeout.' }
    foreach ($file in @("/tmp/b5-order-$phase-a.ok","/tmp/b5-order-$phase-b.ok")) { docker exec -u postgres $id test -f $file; if ($LASTEXITCODE -ne 0) { throw 'Worker outcome missing.' } }
    if ($phase -eq 'sequence') {
      $null=Query "INSERT INTO public.bad_seen SELECT label FROM public.bad_outbox WHERE seq>(SELECT last_seq FROM public.bad_cursor) ON CONFLICT DO NOTHING;"
      if ((Query "SELECT (SELECT count(*) FROM public.bad_outbox),(SELECT count(*) FROM public.bad_seen WHERE label='a'),(SELECT count(*) FROM public.bad_seen WHERE label='b'),(SELECT last_seq FROM public.bad_cursor);") -cne '2|0|1|2') { throw 'Broken cursor did not miss late lower event.' }
    } elseif ($phase -eq 'commit') {
      if ((Query "SELECT (SELECT last_seq FROM public.frontier WHERE phase='commit'),(SELECT count(*) FROM public.good_outbox WHERE phase='commit' AND seq=1 AND label='a'),(SELECT count(*) FROM public.good_outbox WHERE phase='commit' AND seq=2 AND label='b');") -cne '2|1|1') { throw 'Serialized commit state mismatch.' }
    } else {
      if ((Query "SELECT (SELECT last_seq FROM public.frontier WHERE phase='rollback'),(SELECT count(*) FROM public.good_outbox WHERE phase='rollback' AND label='a'),(SELECT count(*) FROM public.good_outbox WHERE phase='rollback' AND seq=1 AND label='b');") -cne '1|0|1') { throw 'Serialized rollback state mismatch.' }
    }
    if ($phase -ne 'sequence') {
      # One statement derives the cursor solely from rows it inserted, not a
      # second READ COMMITTED snapshot that could see a newer producer commit.
      $null=Query "WITH inserted AS (INSERT INTO public.good_seen SELECT phase,seq,label FROM public.good_outbox WHERE phase='$phase' AND seq>(SELECT last_seq FROM public.good_cursor WHERE phase='$phase') RETURNING seq) UPDATE public.good_cursor SET last_seq=COALESCE((SELECT max(seq) FROM inserted),last_seq) WHERE phase='$phase';"
      $expected=if ($phase -eq 'commit') { '2|1|1' } else { '1|0|1' }
      if ((Query "SELECT (SELECT last_seq FROM public.good_cursor WHERE phase='$phase'),(SELECT count(*) FROM public.good_seen WHERE phase='$phase' AND label='a'),(SELECT count(*) FROM public.good_seen WHERE phase='$phase' AND label='b');") -cne $expected) { throw 'Synthetic consumer state mismatch.' }
    }
    Write-Output "Observed $phase synthetic ordering outcome."
  }
  # Sequentially stage the other broken pattern: a new committed row appears
  # between the consumer's separate READ COMMITTED insert and cursor update.
  $null=Query "CREATE TABLE public.snapshot_outbox (seq int PRIMARY KEY); CREATE TABLE public.snapshot_seen (seq int PRIMARY KEY); CREATE TABLE public.snapshot_cursor (last_seq int NOT NULL); INSERT INTO public.snapshot_cursor VALUES (0); INSERT INTO public.snapshot_outbox VALUES (1);"
  $null=Query "INSERT INTO public.snapshot_seen SELECT seq FROM public.snapshot_outbox WHERE seq>(SELECT last_seq FROM public.snapshot_cursor);"
  $null=Query "INSERT INTO public.snapshot_outbox VALUES (2);"
  $null=Query "UPDATE public.snapshot_cursor SET last_seq=(SELECT max(seq) FROM public.snapshot_outbox);"
  $null=Query "INSERT INTO public.snapshot_seen SELECT seq FROM public.snapshot_outbox WHERE seq>(SELECT last_seq FROM public.snapshot_cursor) ON CONFLICT DO NOTHING;"
  if ((Query "SELECT (SELECT last_seq FROM public.snapshot_cursor),(SELECT count(*) FROM public.snapshot_seen WHERE seq=1),(SELECT count(*) FROM public.snapshot_seen WHERE seq=2);") -cne '2|1|0') { throw 'Separate-snapshot negative control failed.' }
  Write-Output 'Observed sequential separate-snapshot cursor skip control.'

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
