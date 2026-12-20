# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-projection-check-$nonce"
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
  # Synthetic identifiers and SQL only; no production schema or policy selected.
  $null = Query "CREATE TABLE public.campaign_fact (op text PRIMARY KEY); INSERT INTO public.campaign_fact VALUES ('good'),('missing'),('broken'); CREATE TABLE public.room_mapping (op text PRIMARY KEY REFERENCES public.campaign_fact(op), payload text NOT NULL, tick integer NOT NULL, ord integer NOT NULL); CREATE TABLE public.room_projection (op text PRIMARY KEY REFERENCES public.campaign_fact(op), value integer NOT NULL); INSERT INTO public.room_projection VALUES ('good',0);"
  $guard = "DO `$guard`$ BEGIN IF current_database() <> 'b5fixture' OR current_user <> 'b5bootstrap' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' THEN RAISE EXCEPTION 'fixture identity mismatch'; END IF; END `$guard`$; SET statement_timeout='8s';"
  # Positive: insert and projection must commit together, exactly one row.
  $good = @'
BEGIN ISOLATION LEVEL READ COMMITTED;
DO $body$ DECLARE changed bigint; BEGIN
  INSERT INTO public.room_mapping VALUES ('good','payload',42,2);
  UPDATE public.room_projection SET value=value+1 WHERE op='good';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'fixture_projection_count'; END IF;
END $body$;
COMMIT;
'@
  $null = Query "$guard`n$good"
  if ((Query "SELECT (SELECT count(*) FROM public.campaign_fact WHERE op='good'),(SELECT count(*) FROM public.room_mapping WHERE op='good' AND tick=42 AND ord=2),(SELECT value FROM public.room_projection WHERE op='good');") -cne '1|1|1') { throw 'Positive control mismatch.' }
  # Matching duplicate is a no-op; changed payload is not authorized by this.
  $retry = @'
BEGIN ISOLATION LEVEL READ COMMITTED;
DO $body$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.room_mapping WHERE op='good' AND payload='payload') THEN RAISE EXCEPTION 'fixture_conflict'; END IF;
END $body$;
COMMIT;
'@
  $null = Query "$guard`n$retry"
  if ((Query "SELECT tick,ord,(SELECT value FROM public.room_projection WHERE op='good') FROM public.room_mapping WHERE op='good';") -cne '42|2|1') { throw 'Matching retry changed state.' }
  # Missing projection raises in the same transaction as the insert.
  $missing = @'
BEGIN ISOLATION LEVEL READ COMMITTED;
DO $body$ DECLARE changed bigint; BEGIN
  INSERT INTO public.room_mapping VALUES ('missing','payload',42,2);
  UPDATE public.room_projection SET value=value+1 WHERE op='missing';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'fixture_projection_count'; END IF;
END $body$;
COMMIT;
'@
  $errorOutput = "$guard`n$missing" | docker exec -i -e "PGPASSWORD=$password" $id psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5bootstrap -d b5fixture 2>&1
  if ($LASTEXITCODE -eq 0 -or ("$errorOutput" -notmatch 'ERROR:\s+fixture_projection_count')) { throw 'Expected projection-count failure not observed.' }
  if ((Query "SELECT (SELECT count(*) FROM public.campaign_fact WHERE op='missing'),(SELECT count(*) FROM public.room_mapping WHERE op='missing'),(SELECT count(*) FROM public.room_projection WHERE op='missing');") -cne '1|0|0') { throw 'Missing-projection rollback mismatch.' }
  # Broken control commits a mapping despite its zero-row projection update.
  $broken = "BEGIN ISOLATION LEVEL READ COMMITTED; INSERT INTO public.room_mapping VALUES ('broken','payload',42,2); UPDATE public.room_projection SET value=value+1 WHERE op='broken'; COMMIT;"
  $null = Query "$guard`n$broken"
  if ((Query "SELECT (SELECT count(*) FROM public.campaign_fact WHERE op='broken'),(SELECT count(*) FROM public.room_mapping WHERE op='broken'),(SELECT count(*) FROM public.room_projection WHERE op='broken');") -cne '1|1|0') { throw 'Broken control did not show partial state.' }
  Write-Output 'Observed positive, matching retry, missing-projection rollback and broken controls.'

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
