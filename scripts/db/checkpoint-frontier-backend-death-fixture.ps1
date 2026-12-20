# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-checkpoint-death-$nonce"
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
  # Synthetic checkpoint schema and replay only; no production policy selected.
  $null=Query "CREATE TABLE public.campaign_fact (id text PRIMARY KEY); INSERT INTO public.campaign_fact VALUES ('existing'); CREATE TABLE public.room_event (seq int PRIMARY KEY,tick int NOT NULL,ord int NOT NULL,delta int NOT NULL); INSERT INTO public.room_event VALUES (1,42,1,1),(2,42,2,1); CREATE TABLE public.checkpoint (phase text PRIMARY KEY,value int NOT NULL,frontier int NOT NULL); INSERT INTO public.checkpoint VALUES ('pre',0,0),('post',0,0),('broken',0,0);"
  $guard="DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='55s';"
  foreach ($phase in @('pre','post')) {
    if ($phase -eq 'pre') { $sql="BEGIN ISOLATION LEVEL READ COMMITTED;`nUPDATE public.checkpoint SET value=2,frontier=2 WHERE phase='pre';`nSELECT pg_sleep(40);`nCOMMIT;" }
    else { $sql="BEGIN ISOLATION LEVEL READ COMMITTED;`nUPDATE public.checkpoint SET value=2,frontier=2 WHERE phase='post';`nCOMMIT;`nSELECT pg_sleep(40);" }
    "$guard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-checkpoint-$phase.sql" 2>$null | Out-Null; Check 'Writing fixed SQL'
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_checkpoint_$phase" $id psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f "/tmp/b5-checkpoint-$phase.sql"; Check 'Starting checkpoint backend'
    $xidCondition=if ($phase -eq 'pre') { 'backend_xid IS NOT NULL' } else { 'backend_xid IS NULL' }
    $predicate="datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_checkpoint_$phase' AND backend_type='client backend' AND state='active' AND query LIKE '%SELECT pg_sleep(40);%' AND xact_start IS NOT NULL AND $xidCondition"
    $found=$false
    for ($n=0; $n -lt 40; $n++) {
      $backend=Query "SELECT pid,extract(epoch FROM backend_start) FROM pg_stat_activity WHERE $predicate;"
      if ($backend -cmatch '^([1-9][0-9]*)\|([0-9]+(?:\.[0-9]+)?)$') { $pidValue=$Matches[1]; $startValue=$Matches[2]; $found=$true; break }
      if ($backend -cne '') { throw 'Backend identity ambiguous.' }; Start-Sleep -Milliseconds 200
    }
    if (-not $found) { throw 'Checkpoint boundary not observed.' }
    if ((Query "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE $predicate AND pid=$pidValue AND extract(epoch FROM backend_start)=$startValue;") -cne 't') { throw 'Verified backend termination failed.' }
    $gone=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE pid=$pidValue AND extract(epoch FROM backend_start)=$startValue;") -ceq '0') { $gone=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $gone) { throw 'Backend did not disappear.' }
    $before=if ($phase -eq 'pre') { '0|0' } else { '2|2' }
    if ((Query "SELECT value,frontier FROM public.checkpoint WHERE phase='$phase';") -cne $before) { throw 'Unexpected checkpoint boundary state.' }
    # One fixed replay computes from this checkpoint's frontier and the
    # original committed event rows; it is not a production recovery algorithm.
    $replay="UPDATE public.checkpoint SET value=value+COALESCE((SELECT sum(delta) FROM public.room_event WHERE seq>frontier),0),frontier=COALESCE((SELECT max(seq) FROM public.room_event WHERE seq>frontier),frontier) WHERE phase='$phase';"
    $null=Query "$guard`n$replay"
    if ((Query "SELECT value,frontier FROM public.checkpoint WHERE phase='$phase';") -cne '2|2') { throw 'Replay result mismatch.' }
    if ((Query "SELECT (SELECT count(*) FROM public.campaign_fact WHERE id='existing'),(SELECT count(*) FROM public.room_event WHERE (seq,tick,ord,delta) IN ((1,42,1,1),(2,42,2,1))),(SELECT count(*) FROM public.room_event);") -cne '1|2|2') { throw 'Committed source facts changed.' }
    Write-Output "Observed $phase checkpoint backend-death and fixed replay state."
  }
  # Broken control commits frontier independently of the projection checkpoint.
  $null=Query "UPDATE public.checkpoint SET frontier=2 WHERE phase='broken';"
  $null=Query "UPDATE public.checkpoint SET value=value+COALESCE((SELECT sum(delta) FROM public.room_event WHERE seq>frontier),0),frontier=COALESCE((SELECT max(seq) FROM public.room_event WHERE seq>frontier),frontier) WHERE phase='broken';"
  if ((Query "SELECT value,frontier FROM public.checkpoint WHERE phase='broken';") -cne '0|2') { throw 'Broken checkpoint control failed.' }
  Write-Output 'Observed broken split-checkpoint lost-projection control.'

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
