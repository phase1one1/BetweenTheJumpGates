# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-delivery-race-$nonce"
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
  # Test identities are fixed labels only; no production identity schema is selected.
  $null = Query "CREATE TABLE public.campaign_fact (op text PRIMARY KEY); INSERT INTO public.campaign_fact VALUES ('op'); CREATE TABLE public.delivery (op text NOT NULL, effect text NOT NULL, recipient text NOT NULL, payload text NOT NULL, tick integer NOT NULL, ord integer NOT NULL, PRIMARY KEY(op,effect,recipient)); CREATE TABLE public.projection (recipient text PRIMARY KEY, value integer NOT NULL); INSERT INTO public.projection VALUES ('room_a',0),('room_b',0); CREATE TABLE public.bad_operation_only (op text PRIMARY KEY, effect text NOT NULL, recipient text NOT NULL);"
  $guard = "DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  # First writer inserts the delivery and projection in one open transaction.
  # Second writer uses the same immutable data and attempts a different tick;
  # only the INSERT winner applies its projection.
  $writerA = "BEGIN ISOLATION LEVEL READ COMMITTED;`nWITH inserted AS (INSERT INTO public.delivery VALUES ('op','effect_1','room_a','payload_1',42,2) ON CONFLICT DO NOTHING RETURNING recipient) UPDATE public.projection SET value=value+1 WHERE recipient IN (SELECT recipient FROM inserted);`nSELECT pg_sleep(25);`nCOMMIT;"
  $writerB = "BEGIN ISOLATION LEVEL READ COMMITTED;`nWITH inserted AS (INSERT INTO public.delivery VALUES ('op','effect_1','room_a','payload_1',99,9) ON CONFLICT DO NOTHING RETURNING recipient) UPDATE public.projection SET value=value+1 WHERE recipient IN (SELECT recipient FROM inserted);`nCOMMIT;"
  foreach ($worker in @('a','b')) {
    $sql = if ($worker -eq 'a') { $writerA } else { $writerB }
    "$guard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-delivery-$worker.sql" 2>$null | Out-Null; Check 'Writing fixed SQL'
  }
  foreach ($worker in @('a','b')) {
    $null = docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_delivery_$worker" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-delivery-$worker.sql > /dev/null 2>&1 && touch /tmp/b5-delivery-$worker.ok"; Check 'Starting worker'
    if ($worker -eq 'a') {
      $seen=$false
      for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_delivery_a' AND state='active' AND query LIKE '%pg_sleep(25)%' AND backend_xid IS NOT NULL;") -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200 }
      if (-not $seen) { throw 'First transaction boundary not observed.' }
    }
  }
  $blocked=$false
  for ($n=0; $n -lt 40; $n++) {
    $count = Query "SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_delivery_a' AND b.application_name='b5_delivery_b' AND a.datname='b5fixture' AND b.datname='b5fixture' AND a.usename='b5bootstrap' AND b.usename='b5bootstrap';"
    if ($count -ceq '1') { $blocked=$true; break }; Start-Sleep -Milliseconds 200
  }
  if (-not $blocked) { throw 'Duplicate writer was not observed blocking.' }
  $done=$false
  for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_delivery_a','b5_delivery_b');") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
  if (-not $done) { throw 'Writer timeout.' }
  foreach ($worker in @('a','b')) { docker exec -u postgres $id test -f "/tmp/b5-delivery-$worker.ok"; if ($LASTEXITCODE -ne 0) { throw 'Worker did not complete.' } }
  if ((Query "SELECT count(*),min(tick),min(ord),(SELECT value FROM public.projection WHERE recipient='room_a'),(SELECT count(*) FROM public.campaign_fact) FROM public.delivery;") -cne '1|42|2|1|1') { throw 'Duplicate delivery outcome mismatch.' }
  # Fixed synthetic handler: matching payload succeeds without mutation;
  # mismatch raises a conflict before any mutation. Not a deployed API.
  $same = "DO `$check`$ BEGIN IF NOT EXISTS (SELECT 1 FROM public.delivery WHERE op='op' AND effect='effect_1' AND recipient='room_a' AND payload='payload_1') THEN RAISE EXCEPTION 'conflict'; END IF; END `$check`$;"
  $different = "DO `$check`$ BEGIN IF NOT EXISTS (SELECT 1 FROM public.delivery WHERE op='op' AND effect='effect_1' AND recipient='room_a' AND payload='payload_changed') THEN RAISE EXCEPTION 'conflict'; END IF; END `$check`$;"
  $null = Query $same
  $conflictOutput = $different | docker exec -i -e "PGPASSWORD=$password" $id psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture 2>&1
  if ($LASTEXITCODE -eq 0 -or ("$conflictOutput" -notmatch 'ERROR:\s+conflict')) { throw 'Expected conflict was not observed.' }
  # Read-back distinguishes the intended mismatch from an arbitrary SQL error.
  if ((Query "SELECT CASE WHEN payload='payload_changed' THEN 'duplicate' ELSE 'conflict' END FROM public.delivery WHERE op='op' AND effect='effect_1' AND recipient='room_a';") -cne 'conflict') { throw 'Changed payload not detected.' }
  # Broken control: a blind conflict-ignore returns no evidence of mismatch.
  if ((Query "WITH ignored AS (INSERT INTO public.delivery VALUES ('op','effect_1','room_a','payload_changed',99,9) ON CONFLICT DO NOTHING RETURNING 1) SELECT count(*) FROM ignored;") -cne '0') { throw 'Blind conflict control failed.' }
  if ((Query "SELECT payload,tick,ord,(SELECT value FROM public.projection WHERE recipient='room_a') FROM public.delivery WHERE op='op' AND effect='effect_1' AND recipient='room_a';") -cne 'payload_1|42|2|1') { throw 'Conflict altered committed delivery.' }
  # A second recipient is distinct in this test, not an accepted identity policy.
  $null = Query "WITH inserted AS (INSERT INTO public.delivery VALUES ('op','effect_1','room_b','payload_1',43,1) RETURNING recipient) UPDATE public.projection SET value=value+1 WHERE recipient IN (SELECT recipient FROM inserted);"
  if ((Query "SELECT (SELECT count(*) FROM public.delivery),(SELECT value FROM public.projection WHERE recipient='room_b'),(SELECT count(*) FROM public.campaign_fact);") -cne '2|1|1') { throw 'Distinct recipient not preserved.' }
  $null = Query "INSERT INTO public.bad_operation_only VALUES ('op','effect_1','room_a'); INSERT INTO public.bad_operation_only VALUES ('op','effect_1','room_b') ON CONFLICT DO NOTHING;"
  if ((Query "SELECT count(*) FROM public.bad_operation_only WHERE op='op';") -cne '1') { throw 'Operation-only negative control failed.' }
  Write-Output 'Observed duplicate race, conflict classification, independent recipient, and broken controls.'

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
