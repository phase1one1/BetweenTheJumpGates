# Draft only: review before running. Stops and retains container metadata;
# stopping discards all tmpfs data. Never connects to an existing database.
$ErrorActionPreference = 'Stop'
$digest = 'sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image = "postgres:17.12@$digest"
$nonce = [Guid]::NewGuid().ToString('N')
$name = "b5-migration-lock-$nonce"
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
  # Test-only fixed SQL executor; not the production CLI or arbitrary DDL.
  # The draft compiler output is checked against hard-coded independently
  # reviewed constants; no caller-provided SQL is executed.
  $compiler=@'
import {compileMigrationPlanDraft as compile} from './tools/reference/migration-plan-draft.mjs';
for (const table of ['fixture_same','fixture_conflict','fixture_bad_a','fixture_bad_b']) {
  const x=compile({version:1,operations:[{kind:'create_table',table,columns:[{name:'value',type:'integer',nullable:false}]}]});
  console.log(JSON.stringify({table,...x}));
}
'@
  Push-Location (Join-Path $PSScriptRoot '../..')
  try { $compiled=@($compiler | node --input-type=module); Check 'Offline compiler check' } finally { Pop-Location }
  $expected=@{
    fixture_same='6519a2576b7c4c9b9fb46e0016af5e8a5e69afe30873d2dc59457c4bb6d96037';
    fixture_conflict='be4e45f2aec2358668746b12fe2657a8583165362aad78823d4dd65497267f10';
    fixture_bad_a='1d83d04d93d4b8aceec01bfc8ec701da3dcd19e0194c57fcb77a7d97a9a5856e';
    fixture_bad_b='f621c1ebaae76d1710a89ef4c9cbe5323044bda3ec10ae14fa46b766842320fe'
  }
  if ($compiled.Count -ne 4) { throw 'Unexpected compiler output count.' }
  $compiledSeen=@{}
  foreach ($line in $compiled) {
    $plan=$line | ConvertFrom-Json
    if (-not $expected.ContainsKey($plan.table) -or $compiledSeen.ContainsKey($plan.table) -or $plan.sha256 -cne $expected[$plan.table] -or @($plan.statements).Count -ne 1 -or $plan.statements[0] -cne ('CREATE TABLE "public"."'+$plan.table+'" ("value" integer NOT NULL);')) { throw 'Fixed plan does not match reviewed compiler output.' }
    $compiledSeen[$plan.table]=$true
  }
  $executorPassword=[Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
  $roleSql="CREATE ROLE b5executor LOGIN PASSWORD '$executorPassword' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT; ALTER ROLE b5executor SET statement_timeout='45s'; REVOKE ALL ON DATABASE b5fixture FROM PUBLIC; GRANT CONNECT ON DATABASE b5fixture TO b5executor;"
  $null=Query $roleSql
  $setup=@'
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE,CREATE ON SCHEMA public TO b5executor;
CREATE TABLE public.fixture_history (phase text PRIMARY KEY,digest text NOT NULL);
CREATE TABLE public.fixture_receipt (phase text PRIMARY KEY,result text NOT NULL);
GRANT SELECT,INSERT ON public.fixture_history TO b5executor;
GRANT SELECT,INSERT ON public.fixture_receipt TO b5executor;
CREATE FUNCTION public.fixture_attempt(p_phase text,p_digest text) RETURNS text LANGUAGE plpgsql SECURITY INVOKER AS $body$
DECLARE existing text; expected text;
BEGIN
  IF p_phase='same' THEN expected:='6519a2576b7c4c9b9fb46e0016af5e8a5e69afe30873d2dc59457c4bb6d96037'; PERFORM pg_advisory_xact_lock(9101);
  ELSIF p_phase='conflict' THEN expected:='be4e45f2aec2358668746b12fe2657a8583165362aad78823d4dd65497267f10'; PERFORM pg_advisory_xact_lock(9102);
  ELSE RAISE EXCEPTION USING ERRCODE='P0004', MESSAGE='fixture_unsupported'; END IF;
  SELECT digest INTO existing FROM public.fixture_history WHERE phase=p_phase;
  IF FOUND THEN
    IF existing IS DISTINCT FROM p_digest THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_history_conflict'; END IF;
    RETURN 'noop';
  END IF;
  IF p_digest IS DISTINCT FROM expected THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='fixture_history_conflict'; END IF;
  IF p_phase='same' THEN CREATE TABLE "public"."fixture_same" ("value" integer NOT NULL);
  ELSE CREATE TABLE "public"."fixture_conflict" ("value" integer NOT NULL); END IF;
  INSERT INTO public.fixture_history VALUES (p_phase,p_digest);
  RETURN 'applied';
END $body$;
REVOKE ALL ON FUNCTION public.fixture_attempt(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fixture_attempt(text,text) TO b5executor;
'@
  $null=Query $setup
  if ((Query "SELECT (SELECT count(*) FROM pg_event_trigger),(SELECT count(*) FROM pg_extension WHERE extname<>'plpgsql'),(SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname='public'),(SELECT count(*) FROM public.fixture_history),(SELECT count(*) FROM public.fixture_receipt),(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('fixture_same','fixture_conflict','fixture_bad_a','fixture_bad_b'));") -cne '0|0|pg_database_owner|0|0|0') { throw 'Synthetic catalog preconditions failed.' }
  $executorGuard="DO `$guard`$ DECLARE r record; BEGIN SELECT rolsuper,rolcreatedb,rolcreaterole,rolinherit INTO r FROM pg_roles WHERE rolname=current_user; IF current_database() <> 'b5fixture' OR current_user <> 'b5executor' OR current_setting('server_version_num') <> '170012' OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM '$marker' OR r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolinherit OR EXISTS (SELECT 1 FROM pg_auth_members m JOIN pg_roles x ON x.oid=m.member WHERE x.rolname=current_user) OR has_database_privilege(current_user,current_database(),'CREATE') OR has_database_privilege(current_user,current_database(),'TEMPORARY') OR NOT has_schema_privilege(current_user,'public','CREATE') THEN RAISE EXCEPTION 'fixture executor identity mismatch'; END IF; END `$guard`$; SET statement_timeout='45s';"
  foreach ($phase in @('same','conflict','broken')) {
    $digest=if ($phase -eq 'same') { $expected.fixture_same } else { $expected.fixture_conflict }
    if ($phase -ne 'broken') {
      $a="BEGIN ISOLATION LEVEL READ COMMITTED;`nSELECT public.fixture_attempt('$phase','$digest');`nSELECT pg_sleep(25);`nCOMMIT;"
      $bDigest=if ($phase -eq 'conflict') { $expected.fixture_bad_b } else { $digest }
      $b="BEGIN ISOLATION LEVEL READ COMMITTED;`nINSERT INTO public.fixture_receipt SELECT '$phase',public.fixture_attempt('$phase','$bDigest');`nCOMMIT;"
    } else {
      # Deliberately broken: no shared lock, and loser ignores ledger conflict.
      $a="BEGIN ISOLATION LEVEL READ COMMITTED;`nCREATE TABLE `"public`".`"fixture_bad_a`" (`"value`" integer NOT NULL);`nINSERT INTO public.fixture_history VALUES ('broken','$($expected.fixture_bad_a)');`nSELECT pg_sleep(25);`nCOMMIT;"
      $b="BEGIN ISOLATION LEVEL READ COMMITTED;`nCREATE TABLE `"public`".`"fixture_bad_b`" (`"value`" integer NOT NULL);`nINSERT INTO public.fixture_history VALUES ('broken','$($expected.fixture_bad_b)') ON CONFLICT DO NOTHING;`nCOMMIT;"
    }
    foreach ($worker in @('a','b')) { $sql=if ($worker -eq 'a') { $a } else { $b }; "\set VERBOSITY verbose`n$executorGuard`n$sql" | docker exec -i -u postgres $id sh -c "cat > /tmp/b5-migration-$phase-$worker.sql" 2>$null | Out-Null; Check 'Writing fixed fixture SQL' }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$executorPassword" -e "PGAPPNAME=b5_migration_${phase}_a" $id sh -c "psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5executor -d b5fixture -f /tmp/b5-migration-$phase-a.sql > /dev/null 2>&1 && touch /tmp/b5-migration-$phase-a.ok"; Check 'Starting first executor'
    $seen=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND usename='b5executor' AND application_name='b5_migration_${phase}_a' AND state='active' AND backend_xid IS NOT NULL AND query LIKE '%pg_sleep(25)%';") -ceq '1') { $seen=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $seen) { throw 'First executor boundary not observed.' }
    if ($phase -eq 'conflict') {
      $pattern='^psql:/tmp/b5-migration-conflict-b\.sql:[0-9]+: ERROR: +P0002: fixture_history_conflict$'
      $launch="psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5executor -d b5fixture -f /tmp/b5-migration-$phase-b.sql > /tmp/b5-migration-$phase-b.log 2>&1; status=`$?; if [ `$status -ne 0 ] && grep -Eq '$pattern' /tmp/b5-migration-$phase-b.log; then touch /tmp/b5-migration-$phase-b.ok; fi"
    } else { $launch="psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U b5executor -d b5fixture -f /tmp/b5-migration-$phase-b.sql > /dev/null 2>&1 && touch /tmp/b5-migration-$phase-b.ok" }
    $null=docker exec -d -u postgres -e "PGPASSWORD=$executorPassword" -e "PGAPPNAME=b5_migration_${phase}_b" $id sh -c $launch; Check 'Starting second executor'
    $blocked=$false
    for ($n=0; $n -lt 40; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity b JOIN pg_stat_activity a ON a.pid=ANY(pg_blocking_pids(b.pid)) WHERE a.application_name='b5_migration_${phase}_a' AND b.application_name='b5_migration_${phase}_b' AND a.datname='b5fixture' AND b.datname='b5fixture' AND a.usename='b5executor' AND b.usename='b5executor';") -ceq '1') { $blocked=$true; break }; Start-Sleep -Milliseconds 200 }
    if (-not $blocked) { throw 'Second executor not observed blocking.' }
    $done=$false
    for ($n=0; $n -lt 160; $n++) { if ((Query "SELECT count(*) FROM pg_stat_activity WHERE datname='b5fixture' AND application_name IN ('b5_migration_${phase}_a','b5_migration_${phase}_b');") -ceq '0') { $done=$true; break }; Start-Sleep -Milliseconds 250 }
    if (-not $done) { throw 'Executor timeout.' }
    foreach ($file in @("/tmp/b5-migration-$phase-a.ok","/tmp/b5-migration-$phase-b.ok")) { docker exec -u postgres $id test -f $file; if ($LASTEXITCODE -ne 0) { throw 'Expected executor outcome missing.' } }
    if ($phase -eq 'same') { $expectedState="1|$digest|1|noop|0" }
    elseif ($phase -eq 'conflict') { $expectedState="1|$digest|1|none|0" }
    else { $expectedState="1|$($expected.fixture_bad_a)|1|none|1" }
    $table=if ($phase -eq 'same') { 'fixture_same' } elseif ($phase -eq 'conflict') { 'fixture_conflict' } else { 'fixture_bad_a' }
    $extra=if ($phase -eq 'broken') { 'fixture_bad_b' } else { 'fixture_bad_b' }
    $state=Query "SELECT (SELECT count(*) FROM public.fixture_history WHERE phase='$phase'),(SELECT digest FROM public.fixture_history WHERE phase='$phase'),(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='$table' AND c.relkind='r'),COALESCE((SELECT result FROM public.fixture_receipt WHERE phase='$phase'),'none'),(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='$extra' AND c.relkind='r');"
    if ($state -cne $expectedState) { throw 'Unexpected migration fixture state.' }
    Write-Output "Observed $phase restricted synthetic outcome."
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
