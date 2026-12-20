# Draft synthetic fixture; independently review before execution. No host ports,
# existing volumes, campaign data or migration CLI. Docker daemon and each
# fresh container are trusted; inspect-to-exec and separate-session races remain.
# Stopping containers discards tmpfs database contents; workspace artifacts stay.
# Synchronous file opens, metadata checks, Flush(true), and Get-FileHash are not
# bounded by the child-process timeout. Ancestor reparse points and concurrent
# path swaps are not excluded; use only a trusted workspace and trusted daemon.
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'backup-witness-diagnostics.ps1')
. (Join-Path $PSScriptRoot 'backup-witness-process-utils.ps1')
$phase='preflight'
$digest='sha256:b60e90042aa6b8dbecd58e224b3e36114dbf8ad754465264c2476ad58a86e45c'
$image="postgres:17.12@$digest"
$nonce=[Guid]::NewGuid().ToString('N')
$source=@{Name="b5-snapshot-src-$nonce";Db="b5_src_$($nonce.Substring(0,16))";Marker=[Guid]::NewGuid().ToString('N');Id=$null;Created=$false}
$dest=@{Name="b5-snapshot-dst-$nonce";Db="b5_dst_$($nonce.Substring(0,16))";Marker=[Guid]::NewGuid().ToString('N');Id=$null;Created=$false}
$dest2=@{Name="b5-snapshot-dst2-$nonce";Db="b5_alt_$($nonce.Substring(0,16))";Marker=[Guid]::NewGuid().ToString('N');Id=$null;Created=$false}
$password=[Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')
$docker=$null
$failed=$false

# CopyToAsync drains stdout concurrently with archive stdin and refuses excess
# bytes while writing, instead of allocating an unbounded ReadToEnd result.
if(-not ('FixtureBoundedMemoryStream' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
public sealed class FixtureBoundedMemoryStream : MemoryStream {
  private readonly long limit;
  public FixtureBoundedMemoryStream(long limit) { this.limit=limit; }
  private void Check(int count) { if (count < 0 || Length > limit-count) throw new IOException("Fixture output limit exceeded."); }
  public override void Write(byte[] buffer,int offset,int count) { Check(count); base.Write(buffer,offset,count); }
  public override Task WriteAsync(byte[] buffer,int offset,int count,CancellationToken token) { Check(count); return base.WriteAsync(buffer,offset,count,token); }
  public override ValueTask WriteAsync(ReadOnlyMemory<byte> buffer,CancellationToken token=default) { Check(buffer.Length); return base.WriteAsync(buffer,token); }
}
'@
}

# All child process arguments are passed as individual tokens. Output/error
# content is never displayed on failure; archives are streamed as bytes.
function Docker-Process([string[]]$ArgsList,[string]$InputFile='',[string]$OutputFile='', [bool]$RawOutput=$false) {
  $psi=[System.Diagnostics.ProcessStartInfo]::new($docker)
  $psi.UseShellExecute=$false; $psi.CreateNoWindow=$true
  $psi.RedirectStandardOutput=$true; $psi.RedirectStandardError=$true
  $psi.RedirectStandardInput=($InputFile -ne '')
  foreach($arg in $ArgsList){[void]$psi.ArgumentList.Add($arg)}
  $proc=[System.Diagnostics.Process]::new(); $proc.StartInfo=$psi
  $cts=[System.Threading.CancellationTokenSource]::new([TimeSpan]::FromSeconds(60))
  $outFile=$null; $inFile=$null; $textBuffer=$null
  try {
    if($OutputFile -ne ''){$outFile=[System.IO.FileStream]::new($OutputFile,[System.IO.FileMode]::CreateNew,[System.IO.FileAccess]::Write,[System.IO.FileShare]::None)}
    if($InputFile -ne ''){$inFile=[System.IO.FileStream]::new($InputFile,[System.IO.FileMode]::Open,[System.IO.FileAccess]::Read,[System.IO.FileShare]::Read);if($inFile.Length -gt 67108864){throw 'Archive exceeds fixture bound.'}}
    if(-not $proc.Start()){throw 'Docker process did not start.'}
    $errTask=$proc.StandardError.BaseStream.CopyToAsync([System.IO.Stream]::Null,81920,$cts.Token)
    $textTask=$null
    if($outFile){
      $buffer=[byte[]]::new(65536); [long]$count=0
      while(($n=$proc.StandardOutput.BaseStream.ReadAsync($buffer,0,$buffer.Length,$cts.Token).GetAwaiter().GetResult()) -gt 0){
        $count+=$n; if($count -gt 67108864){throw 'Archive exceeds fixture bound.'}
        $null=$outFile.WriteAsync($buffer,0,$n,$cts.Token).GetAwaiter().GetResult()
      }
      $outFile.Flush($true)
    } else {
      $textBuffer=[FixtureBoundedMemoryStream]::new(1048576)
      $textTask=$proc.StandardOutput.BaseStream.CopyToAsync($textBuffer,81920,$cts.Token)
    }
    if($inFile){$null=$inFile.CopyToAsync($proc.StandardInput.BaseStream,81920,$cts.Token).GetAwaiter().GetResult();$proc.StandardInput.Close()}
    $null=$proc.WaitForExitAsync($cts.Token).GetAwaiter().GetResult()
    $null=$errTask.GetAwaiter().GetResult()
    if($proc.ExitCode -ne 0){throw 'Docker child failed.'}
    if($textTask){$null=$textTask.GetAwaiter().GetResult();$text=[Text.Encoding]::UTF8.GetString($textBuffer.ToArray());if($RawOutput){return $text};return $text.Trim()}
    return ''
  } catch {
    try { if(-not $proc.HasExited){$proc.Kill()} } catch {}
    throw [InvalidOperationException]::new('Bounded Docker operation failed.', $_.Exception)
  } finally {if($inFile){$inFile.Dispose()};if($outFile){$outFile.Dispose()};if($textBuffer){$textBuffer.Dispose()};$cts.Dispose();$proc.Dispose()}
}
function Inspect-Fixture($fixture) {
  if(-not $fixture.Created -or $fixture.Id -cnotmatch '^[0-9a-f]{64}$'){throw 'Fixture identity unavailable.'}
  $info=@(Docker-Process @('inspect',$fixture.Id) | ConvertFrom-Json)[0]
  if($info.Id -cne $fixture.Id -or $info.Name -cne "/$($fixture.Name)" -or $info.Config.Image -cne $image -or $info.Image -cne $script:imageId -or $info.HostConfig.NetworkMode -cne 'none'){throw 'Fixture identity/image/network mismatch.'}
  if(@($info.Mounts | Where-Object {$null -ne $_ -and $_.Type -ne 'tmpfs'}).Count -ne 0 -or @($info.HostConfig.Binds | Where-Object {$null -ne $_}).Count -ne 0 -or -not $info.HostConfig.Tmpfs.'/var/lib/postgresql/data'){throw 'Fixture mount mismatch.'}
  if(@($info.HostConfig.PortBindings.PSObject.Properties | Where-Object {$null -ne $_}).Count -ne 0 -or @($info.NetworkSettings.Ports.PSObject.Properties | Where-Object {$null -ne $_ -and @($_.Value | Where-Object {$null -ne $_}).Count -gt 0}).Count -ne 0 -or @($info.NetworkSettings.Networks.PSObject.Properties | Where-Object {$_.Name -ne 'none'}).Count -ne 0){throw 'Fixture port/network mismatch.'}
}
function Exec-Args($fixture,[string[]]$command,[bool]$inputEnabled=$false) {
  Inspect-Fixture $fixture
  $a=@('exec');if($inputEnabled){$a+='-i'}
  return @($a+@('-u','postgres',$fixture.Id,'env','-i','PATH=/usr/lib/postgresql/17/bin:/usr/bin:/bin','PGHOST=/var/run/postgresql','PGUSER=b5fixture',"PGDATABASE=$($fixture.Db)")+$command)
}
function Sql($fixture,[string]$sql) { return Docker-Process (Exec-Args $fixture @('psql','-X','-qAt','-v','ON_ERROR_STOP=1','-d',$fixture.Db,'-c',$sql)) }
function Assert-Identity($fixture) {
  $sql="SELECT current_database(),current_user,current_setting('server_version_num'),shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database();"
  if((Sql $fixture $sql) -cne "$($fixture.Db)|b5fixture|170012|$($fixture.Marker)"){throw 'Fixture database identity mismatch.'}
}
function Write-Exclusive([string]$path,[string]$text) {
  $bytes=[Text.Encoding]::UTF8.GetBytes($text)
  $f=[IO.FileStream]::new($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try {$f.Write($bytes,0,$bytes.Length);$f.Flush($true)} finally {$f.Dispose()}
}
try {
  $docker=Select-BackupWitnessExecutable @(Get-Command docker.exe -CommandType Application -ErrorAction Stop)
  $phase='scratch'
  $root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
  $toolchain=Join-Path $root '.toolchain'
  $item=Get-Item -LiteralPath $toolchain -Force
  if(-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Unsafe toolchain directory.'}
  $scratch=Join-Path $toolchain ".backup-snapshot-$nonce"
  $null=New-Item -ItemType Directory -Path $scratch -ErrorAction Stop
  $scratchItem=Get-Item -LiteralPath $scratch -Force
  if(($scratchItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $scratchItem.FullName -cne $scratch){throw 'Unsafe scratch directory.'}
  Write-Output "Retained synthetic scratch: $scratch"
  $phase='image_inspection'
  # In-image tools and synthetic data only: this does not exercise the
  # campaign:backup prototype, authenticate a witness or approve recovery.
  $imageInfo=@(Docker-Process @('image','inspect',$image) | ConvertFrom-Json)[0]
  if(-not $imageInfo.Id -or -not ($imageInfo.RepoDigests -contains "postgres@$digest")){throw 'Pinned image unavailable.'};$script:imageId=$imageInfo.Id
  foreach($f in @($source,$dest,$dest2)) {
    $phase=if($f -eq $source){'source_creation'}else{'destination_creation'}
    $f.Id=Docker-Process @('run','-d','--pull=never','--network','none','--name',$f.Name,'--tmpfs','/var/lib/postgresql/data:rw,nosuid,nodev,noexec','-e','POSTGRES_USER=b5fixture','-e',"POSTGRES_PASSWORD=$password",'-e',"POSTGRES_DB=$($f.Db)",$image)
    $f.Created=$true;Write-Output "Retained container: $($f.Name)"
    $phase=if($f -eq $source){'source_inspect'}else{'destination_inspect'};Inspect-Fixture $f
    $phase=if($f -eq $source){'source_readiness'}else{'destination_readiness'};$ready=$false
    for($n=0;$n -lt 30;$n++){try{$null=Docker-Process (Exec-Args $f @('pg_isready','-q','-U','b5fixture','-d',$f.Db));$ready=$true;break}catch{Start-Sleep -Milliseconds 500}}
    if(-not $ready){throw 'Fixture not ready.'}
    $phase=if($f -eq $source){'source_marker'}else{'destination_marker'};$null=Sql $f "COMMENT ON DATABASE `"$($f.Db)`" IS '$($f.Marker)';"
    $phase=if($f -eq $source){'source_identity'}else{'destination_identity'};Assert-Identity $f
    $phase=if($f -eq $source){'source_tool_version'}else{'destination_tool_version'}
    foreach($tool in @('psql','pg_dump','pg_restore')){$line=Get-BackupWitnessVersionLine (Docker-Process (Exec-Args $f @($tool,'--version')) '' '' $true);if(-not (Test-BackupWitnessToolVersion $tool $line)){throw 'Container tool version mismatch.'}}
  }
  $phase='source_seed';Assert-Identity $source
  $null=Sql $source "CREATE TABLE public.fixture_checkpoint (value int NOT NULL); INSERT INTO public.fixture_checkpoint VALUES (10);"
  if((Sql $source "SELECT value FROM public.fixture_checkpoint;") -cne '10'){throw 'Initial checkpoint mismatch.'}
  # Controlled source has no writers until the exporter starts; this is not
  # a proof that a separate production metadata read shares a dump snapshot.
  $exportScript=Join-Path $scratch 'exporter.sql'
  $scriptText=@'
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT pg_export_snapshot() \g /tmp/b5-exported-snapshot-id
SELECT pg_sleep(90);
COMMIT;
'@
  Write-Exclusive $exportScript $scriptText
  Assert-Identity $source
  $null=Docker-Process (Exec-Args $source @('sh','-c','cat > /tmp/b5-exporter.sql') $true) $exportScript
  Assert-Identity $source
  Inspect-Fixture $source
  $null=Docker-Process @('exec','-d','-u','postgres',$source.Id,'env','-i','PATH=/usr/lib/postgresql/17/bin:/usr/bin:/bin','PGHOST=/var/run/postgresql','PGUSER=b5fixture',"PGDATABASE=$($source.Db)",'PGAPPNAME=b5_snapshot_exporter','psql','-X','-qAt','-v','ON_ERROR_STOP=1','-d',$source.Db,'-f','/tmp/b5-exporter.sql')
  $phase='source_identity';$found=$false
  $backendPredicate="datname='$($source.Db)' AND usename='b5fixture' AND application_name='b5_snapshot_exporter' AND backend_type='client backend' AND state='active' AND wait_event='PgSleep' AND xact_start IS NOT NULL AND backend_xmin IS NOT NULL"
  for($n=0;$n -lt 40;$n++){
    Assert-Identity $source
    $backend=Sql $source "SELECT pid,extract(epoch FROM backend_start) FROM pg_stat_activity WHERE $backendPredicate;"
    if($backend -cmatch '^([1-9][0-9]*)\|([0-9]+(?:\.[0-9]+)?)$'){$exportPid=$Matches[1];$exportStart=$Matches[2];$found=$true;break}
    if($backend -cne ''){throw 'Exporter identity ambiguous.'};Start-Sleep -Milliseconds 250
  }
  if(-not $found){throw 'Exporter snapshot boundary not observed.'}
  # Snapshot tokens are read from a fixed file in the verified source and
  # strictly parsed before being passed as one pg_dump argument.
  $snapshotId=Get-BackupWitnessVersionLine (Docker-Process (Exec-Args $source @('cat','/tmp/b5-exported-snapshot-id')) '' '' $true)
  if($snapshotId -cnotmatch '^[0-9A-F]{8}-[0-9A-F]{8}-[1-9][0-9]{0,9}$'){throw 'Unexpected snapshot token format.'}
  Assert-Identity $source
  $null=Sql $source "UPDATE public.fixture_checkpoint SET value=11;"
  if((Sql $source 'SELECT value FROM public.fixture_checkpoint;') -cne '11'){throw 'Concurrent writer did not commit.'}
  $assertExporter="SELECT count(*) FROM pg_stat_activity WHERE $backendPredicate AND pid=$exportPid AND extract(epoch FROM backend_start)=$exportStart;"
  if((Sql $source $assertExporter) -cne '1'){throw 'Exporter vanished before dump.'}
  $phase='source_backup';$pinned=Join-Path $scratch 'snapshot-pinned.dump';$unpinned=Join-Path $scratch 'snapshot-unpinned.dump'
  Assert-Identity $source
  $null=Docker-Process (Exec-Args $source @('pg_dump','--format=custom','--no-owner','--no-privileges',"--snapshot=$snapshotId",'--dbname',$source.Db)) '' $pinned
  if((Sql $source $assertExporter) -cne '1'){throw 'Exporter did not remain active through dump.'}
  $pinnedHash=(Get-FileHash -Algorithm SHA256 -LiteralPath $pinned).Hash
  Assert-Identity $source
  $null=Docker-Process (Exec-Args $source @('pg_dump','--format=custom','--no-owner','--no-privileges','--dbname',$source.Db)) '' $unpinned
  $unpinnedHash=(Get-FileHash -Algorithm SHA256 -LiteralPath $unpinned).Hash
  foreach($entry in @(@($dest,$pinned,$pinnedHash,'10'),@($dest2,$unpinned,$unpinnedHash,'11'))) {
    $target=$entry[0];$artifact=$entry[1];$expectedHash=$entry[2];$expectedValue=$entry[3]
    $phase='destination_preflight';Assert-Identity $target
    if((Sql $target "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='fixture_checkpoint';") -cne '0'){throw 'Restore target not empty for fixture relation.'}
    $phase='destination_restore';Assert-Identity $target
    $null=Docker-Process (Exec-Args $target @('pg_restore','--exit-on-error','--no-owner','--no-privileges','--dbname',$target.Db) $true) $artifact
    if((Get-FileHash -Algorithm SHA256 -LiteralPath $artifact).Hash -cne $expectedHash){throw 'Archive changed during restore.'}
    $phase='restored_validation';Assert-Identity $target
    if((Sql $target 'SELECT value FROM public.fixture_checkpoint;') -cne $expectedValue){throw 'Restored checkpoint mismatch.'}
  }
  Write-Output 'Observed synthetic pinned checkpoint 10 and unpinned checkpoint 11; no witness or prototype approval.'

} catch {
  $diagnostic=Get-BackupWitnessDiagnostic $phase $_.Exception
  Write-Error "Synthetic fixture stopped ($diagnostic); resources retained." -ErrorAction Continue
  $failed=$true
}
finally {
  foreach($f in @($source,$dest,$dest2)) {
    if($f.Created -and $f.Id -cmatch '^[0-9a-f]{64}$'){
      try {$info=@(Docker-Process @('inspect',$f.Id) | ConvertFrom-Json)[0];if($info.Id -cne $f.Id -or $info.Name -cne "/$($f.Name)"){throw 'Identity mismatch.'};$null=Docker-Process @('stop',$f.Id);Write-Output "Stopped/retained metadata: $($f.Name); tmpfs contents discarded."} catch {Write-Error "Could not verify or stop $($f.Name); inspect manually." -ErrorAction Continue;$failed=$true}
    } elseif($f.Created) {Write-Error "Created fixture ID is unverifiable; inspect $($f.Name) manually." -ErrorAction Continue;$failed=$true}
    else {Write-Output "Creation unconfirmed; inspect $($f.Name) manually if needed."}
  }
}
if($failed){exit 1}
