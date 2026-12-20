# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-room-map-death-$nonce"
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
  # Fixed synthetic facts. Campaign operation is committed before room work.
  $null = Query "CREATE TABLE public.campaign_fact (op text PRIMARY KEY); INSERT INTO public.campaign_fact VALUES ('op'),('broken'); CREATE TABLE public.room_mapping (op text PRIMARY KEY REFERENCES public.campaign_fact(op), tick integer NOT NULL, ord integer NOT NULL); CREATE TABLE public.room_projection (op text PRIMARY KEY REFERENCES public.campaign_fact(op), value integer NOT NULL); INSERT INTO public.room_projection VALUES ('op',0),('broken',0);"
  $guard = "DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='55s';"
  foreach ($phase in @('pre','post','broken')) {
    if ($phase -eq 'pre') { $sql="BEGIN ISOLATION LEVEL READ COMMITTED; INSERT INTO public.room_mapping VALUES ('op',42,2); UPDATE public.room_projection SET value=value+1 WHERE op='op'; SELECT pg_sleep(40); COMMIT;" }
    elseif ($phase -eq 'post') { $sql="BEGIN ISOLATION LEVEL READ COMMITTED; INSERT INTO public.room_mapping VALUES ('op',42,2); UPDATE public.room_projection SET value=value+1 WHERE op='op'; COMMIT; SELECT pg_sleep(40);" }
    else { $sql="UPDATE public.room_projection SET value=value+1 WHERE op='broken'; SELECT pg_sleep(40); INSERT INTO public.room_mapping VALUES ('broken',42,2);" }
    # Separate psql input lines ensure the broken UPDATE commits before sleep.
    $sql = $sql.Replace('; ', ";`n")
    "$guard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-map-$phase.sql" 2>$null | Out-Null; Check 'Writing fixture SQL'
    $null = docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_map_$phase" $id psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f "/tmp/b5-map-$phase.sql"; Check 'Starting fixture worker'
    $found=$false; $backend=$null
    $xidCondition = if ($phase -eq 'pre') { 'backend_xid IS NOT NULL' } else { 'backend_xid IS NULL' }
    $predicate = "datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_map_$phase' AND backend_type='client backend' AND state='active' AND query LIKE '%SELECT pg_sleep(40);%' AND xact_start IS NOT NULL AND $xidCondition"
    for ($n=0; $n -lt 40; $n++) {
      $backend = Query "SELECT pid,extract(epoch FROM backend_start) FROM pg_stat_activity WHERE $predicate;"
      if ($backend -cmatch '^([1-9][0-9]*)\|([0-9]+(?:\.[0-9]+)?)$') { $found=$true; $pidValue=$Matches[1]; $startValue=$Matches[2]; break }
      if ($backend -cne '') { throw 'Backend identity was ambiguous.' }
      Start-Sleep -Milliseconds 200
    }
    if (-not $found) { throw 'Expected fixture backend boundary not observed.' }
    # Repeat all identity checks with PID and backend-start time in the same
    # observer query that signals, so a recycled PID is not sufficient.
    $terminated = Query "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE $predicate AND pid=$pidValue AND extract(epoch FROM backend_start)=$startValue;"
    if ($terminated -cne 't') { throw 'Verified backend was not terminated.' }
    $gone=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE pid=$pidValue AND extract(epoch FROM backend_start)=$startValue;") -ceq '0') { $gone=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $gone) { throw 'Terminated backend remained visible.' }
    $observed = Query "SELECT (SELECT count(*) FROM public.campaign_fact WHERE op='$phase' OR (op='op' AND '$phase' IN ('pre','post'))),(SELECT count(*) FROM public.room_mapping WHERE op=CASE WHEN '$phase'='broken' THEN 'broken' ELSE 'op' END),(SELECT value FROM public.room_projection WHERE op=CASE WHEN '$phase'='broken' THEN 'broken' ELSE 'op' END);"
    $expected=if ($phase -eq 'pre') { '1|0|0' } elseif ($phase -eq 'post') { '1|1|1' } else { '1|0|1' }
    if ($observed -cne $expected) { throw 'Unexpected mapping/projection state.' }
    if ($phase -eq 'post') {
      # Retry returns the pre-existing mapping and only changes projection for
      # a newly inserted mapping; assert original tick/order and no extra debit.
      $null = Query "BEGIN ISOLATION LEVEL READ COMMITTED; WITH inserted AS (INSERT INTO public.room_mapping VALUES ('op',99,9) ON CONFLICT (op) DO NOTHING RETURNING op) UPDATE public.room_projection SET value=value+1 WHERE op IN (SELECT op FROM inserted); COMMIT;"
      if ((Query "SELECT tick,ord,(SELECT value FROM public.room_projection WHERE op='op'),(SELECT count(*) FROM public.campaign_fact WHERE op='op') FROM public.room_mapping WHERE op='op';") -cne '42|2|1|1') { throw 'Retry changed committed result.' }
    }
    Write-Output "Verified $phase backend-death fixture state."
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
