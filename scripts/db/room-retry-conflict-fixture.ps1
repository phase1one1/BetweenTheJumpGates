# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-retry-conflict-$nonce"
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
  # Synthetic immutable labels and locking, not an approved production schema.
  $null = Query "CREATE TABLE public.campaign_fact (phase text PRIMARY KEY); INSERT INTO public.campaign_fact VALUES ('same'),('different'),('rollback'),('broken'); CREATE TABLE public.mapping (phase text PRIMARY KEY REFERENCES public.campaign_fact(phase), payload text NOT NULL, tick int NOT NULL, ord int NOT NULL); CREATE TABLE public.projection (phase text PRIMARY KEY REFERENCES public.campaign_fact(phase), value int NOT NULL); INSERT INTO public.projection SELECT phase,0 FROM public.campaign_fact; CREATE TABLE public.receipt (phase text PRIMARY KEY, result text NOT NULL, tick int NOT NULL, ord int NOT NULL);"
  $guard = "DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  foreach ($phase in @('same','different','rollback')) {
    $finish=if ($phase -eq 'rollback') { 'ROLLBACK' } else { 'COMMIT' }
    $payload=if ($phase -eq 'different') { 'changed' } else { 'original' }
    $a = "BEGIN ISOLATION LEVEL READ COMMITTED;`nINSERT INTO public.mapping VALUES ('$phase','original',42,2);`nUPDATE public.projection SET value=value+1 WHERE phase='$phase';`nSELECT pg_sleep(25);`n$finish;"
    $b = @"
BEGIN ISOLATION LEVEL READ COMMITTED;
DO `$body`$ DECLARE inserted text; actual_payload text; actual_tick int; actual_ord int; changed bigint; BEGIN
  INSERT INTO public.mapping VALUES ('$phase','$payload',99,9) ON CONFLICT (phase) DO NOTHING RETURNING phase INTO inserted;
  IF inserted IS NOT NULL THEN
    UPDATE public.projection SET value=value+1 WHERE phase='$phase';
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 1 THEN RAISE EXCEPTION USING ERRCODE='P0003', MESSAGE='fixture_projection_count'; END IF;
    INSERT INTO public.receipt VALUES ('$phase','inserted',99,9);
  ELSE
    SELECT payload,tick,ord INTO actual_payload,actual_tick,actual_ord FROM public.mapping WHERE phase='$phase' FOR UPDATE;
    IF actual_payload IS DISTINCT FROM '$payload' THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_payload_conflict'; END IF;
    INSERT INTO public.receipt VALUES ('$phase','duplicate',actual_tick,actual_ord);
  END IF;
END `$body`$;
COMMIT;
"@
    foreach ($worker in @('a','b')) {
      $sql=if ($worker -eq 'a') { $a } else { $b }
      "\set VERBOSITY verbose`n$guard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-retry-$phase-$worker.sql" 2>$null | Out-Null; Check 'Writing fixed fixture SQL'
    }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_retry_${phase}_a" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-retry-$phase-a.sql > /dev/null 2>&1 && touch /tmp/b5-retry-$phase-a.ok"; Check 'Starting first writer'
    $seen=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_retry_${phase}_a' AND state='active' AND backend_xid IS NOT NULL AND query LIKE '%pg_sleep(25)%';") -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $seen) { throw 'First transaction boundary not observed.' }
    if ($phase -eq 'different') {
      $pattern='^psql:/tmp/b5-retry-different-b\.sql:[0-9]+: ERROR: +P0002: fixture_payload_conflict$'
      $launch="psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-retry-$phase-b.sql > /tmp/b5-retry-$phase-b.log 2>&1; status=`$?; if [ `$status -ne 0 ] && grep -Eq '$pattern' /tmp/b5-retry-$phase-b.log; then touch /tmp/b5-retry-$phase-b.ok; fi"
    } else { $launch="psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-retry-$phase-b.sql > /dev/null 2>&1 && touch /tmp/b5-retry-$phase-b.ok" }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_retry_${phase}_b" $id sh -c $launch; Check 'Starting second writer'
    $blocked=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_retry_${phase}_a' AND b.application_name='b5_retry_${phase}_b' AND a.datname='b5fixture' AND b.datname='b5fixture' AND a.usename='b5bootstrap' AND b.usename='b5bootstrap';") -ceq '1') { $blocked=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $blocked) { throw 'Retry was not observed blocking.' }
    $done=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_retry_${phase}_a','b5_retry_${phase}_b');") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $done) { throw 'Worker timeout.' }
    foreach ($file in @("/tmp/b5-retry-$phase-a.ok","/tmp/b5-retry-$phase-b.ok")) { docker exec -u postgres $id test -f $file; if ($LASTEXITCODE -ne 0) { throw 'Expected worker outcome missing.' } }
    $expected=if ($phase -eq 'same') { 'original|42|2|1|duplicate|42|2|1' } elseif ($phase -eq 'different') { 'original|42|2|1|none|0|0|1' } else { 'original|99|9|1|inserted|99|9|1' }
    $state=Query "SELECT m.payload,m.tick,m.ord,p.value,COALESCE(r.result,'none'),COALESCE(r.tick,0),COALESCE(r.ord,0),(SELECT count(*) FROM public.campaign_fact WHERE phase='$phase') FROM public.mapping m JOIN public.projection p USING (phase) LEFT JOIN public.receipt r USING (phase) WHERE m.phase='$phase';"
    if ($state -cne $expected) { throw 'Unexpected retry state.' }
    Write-Output "Observed $phase blocked retry and expected result."
  }
  # Broken blind-ignore control masks the distinct immutable payload.
  $null=Query "INSERT INTO public.mapping VALUES ('broken','original',42,2);"
  $ignored=Query "WITH attempt AS (INSERT INTO public.mapping VALUES ('broken','changed',99,9) ON CONFLICT (phase) DO NOTHING RETURNING phase) SELECT count(*) FROM attempt;"
  if ($ignored -cne '0' -or (Query "SELECT payload,tick,ord FROM public.mapping WHERE phase='broken';") -cne 'original|42|2') { throw 'Blind-ignore negative control failed.' }
  Write-Output 'Observed broken blind-ignore classification.'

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
