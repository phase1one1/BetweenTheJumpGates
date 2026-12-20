# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-projection-delete-$nonce"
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
  # FK is a synthetic retention rule for this experiment, not an approved schema.
  $null = Query "CREATE TABLE public.projection (id text PRIMARY KEY,value integer NOT NULL); INSERT INTO public.projection VALUES ('writer_first',0),('delete_first',0); CREATE TABLE public.mapping (id text PRIMARY KEY,CONSTRAINT fixture_projection_fk FOREIGN KEY(id) REFERENCES public.projection(id) ON DELETE RESTRICT); CREATE TABLE public.bad_projection (id text PRIMARY KEY); CREATE TABLE public.bad_mapping (id text PRIMARY KEY); INSERT INTO public.bad_projection VALUES ('broken'); INSERT INTO public.bad_mapping VALUES ('broken');"
  $guard = "DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  foreach ($phase in @('writer_first','delete_first')) {
    if ($phase -eq 'writer_first') {
      $a = "BEGIN ISOLATION LEVEL READ COMMITTED;`nSELECT id FROM public.projection WHERE id='writer_first' FOR UPDATE;`nINSERT INTO public.mapping VALUES ('writer_first');`nUPDATE public.projection SET value=value+1 WHERE id='writer_first';`nSELECT pg_sleep(25);`nCOMMIT;"
      $b = "BEGIN ISOLATION LEVEL READ COMMITTED;`nDELETE FROM public.projection WHERE id='writer_first';`nCOMMIT;"
      $expectedError='^psql:/tmp/b5-projection-writer_first-b\.sql:[0-9]+: ERROR: +23503: .*fixture_projection_fk'
    } else {
      $a = "BEGIN ISOLATION LEVEL READ COMMITTED;`nDELETE FROM public.projection WHERE id='delete_first';`nSELECT pg_sleep(25);`nCOMMIT;"
      $b = @'
BEGIN ISOLATION LEVEL READ COMMITTED;
DO $body$ DECLARE found_id text; changed bigint; BEGIN
  SELECT id INTO found_id FROM public.projection WHERE id='delete_first' FOR UPDATE;
  IF found_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_projection_missing'; END IF;
  INSERT INTO public.mapping VALUES ('delete_first');
  UPDATE public.projection SET value=value+1 WHERE id='delete_first';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'fixture_projection_count'; END IF;
END $body$;
COMMIT;
'@
      $expectedError='^psql:/tmp/b5-projection-delete_first-b\.sql:[0-9]+: ERROR: +P0002: fixture_projection_missing$'
    }
    foreach ($worker in @('a','b')) {
      $sql=if ($worker -eq 'a') { $a } else { $b }
      "\set VERBOSITY verbose`n$guard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-projection-$phase-$worker.sql" 2>$null | Out-Null; Check 'Writing fixed fixture SQL'
    }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_${phase}_a" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-projection-$phase-a.sql > /dev/null 2>&1 && touch /tmp/b5-projection-$phase-a.ok"; Check 'Starting first writer'
    $seen=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5bootstrap' AND application_name='b5_${phase}_a' AND state='active' AND backend_xid IS NOT NULL AND query LIKE '%pg_sleep(25)%';") -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $seen) { throw 'First transaction boundary not observed.' }
    # Save only the known error marker to a fixed file; never print SQL or credentials.
    $launchB = "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture -f /tmp/b5-projection-$phase-b.sql > /tmp/b5-projection-$phase-b.log 2>&1; status=`$?; if [ `$status -ne 0 ] && grep -Eq '$expectedError' /tmp/b5-projection-$phase-b.log; then touch /tmp/b5-projection-$phase-b.expected; fi"
    $null=docker exec -d -u postgres -e "PGPASSWORD=$password" -e "PGAPPNAME=b5_${phase}_b" $id sh -c $launchB; Check 'Starting second writer'
    $blocked=$false
    for ($n=0; $n -lt 40; $n++) {
      if ((Query "SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_${phase}_a' AND b.application_name='b5_${phase}_b' AND a.datname='b5fixture' AND b.datname='b5fixture' AND a.usename='b5bootstrap' AND b.usename='b5bootstrap';") -ceq '1') { $blocked=$true; break }; Start-Sleep -Milliseconds 200
    }
    if (-not $blocked) { throw 'Second transaction was not observed blocking.' }
    $done=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_${phase}_a','b5_${phase}_b');") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $done) { throw 'Worker timeout.' }
    foreach ($file in @("/tmp/b5-projection-$phase-a.ok","/tmp/b5-projection-$phase-b.expected")) { docker exec -u postgres $id test -f $file; if ($LASTEXITCODE -ne 0) { throw 'Expected worker outcome missing.' } }
    $expected=if ($phase -eq 'writer_first') { '1|1|1' } else { '0|0|0' }
    $state=Query "SELECT (SELECT count(*) FROM public.projection WHERE id='$phase'),(SELECT count(*) FROM public.mapping WHERE id='$phase'),COALESCE((SELECT value FROM public.projection WHERE id='$phase'),0);"
    if ($state -cne $expected) { throw 'Unexpected final state.' }
    Write-Output "Observed $phase blocking and expected final state."
  }
  $null=Query "DELETE FROM public.bad_projection WHERE id='broken';"
  if ((Query "SELECT (SELECT count(*) FROM public.bad_mapping WHERE id='broken'),(SELECT count(*) FROM public.bad_projection WHERE id='broken');") -cne '1|0') { throw 'Broken no-FK control did not produce orphan.' }
  Write-Output 'Observed orphan mapping in synthetic no-FK control.'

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
