# Offline process-only regression. Does not load the fixture's top-level code.
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'backup-witness-diagnostics.ps1')
. (Join-Path $PSScriptRoot 'backup-witness-process-utils.ps1')
foreach($tool in @('psql','pg_dump','pg_restore')){
  $valid="$tool (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)"
  if(-not (Test-BackupWitnessToolVersion $tool $valid)){throw 'Pinned tool version rejected.'}
  foreach($ending in @("`n","`r`n")){if((Get-BackupWitnessVersionLine ($valid+$ending)) -cne $valid){throw 'Valid version output rejected.'}}
  foreach($badOutput in @($valid,($valid+"`n`n"),($valid+"`r`nextra`n"))){$rejected=$false;try{$null=Get-BackupWitnessVersionLine $badOutput}catch{$rejected=$true};if(-not $rejected){throw 'Unexpected version output accepted.'}}
  foreach($bad in @(($valid+"`n"),($valid+' extra'),($valid -replace '17\.12','17.13'),'other (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)')){
    if(Test-BackupWitnessToolVersion $tool $bad){throw 'Unexpected tool version accepted.'}
  }
}
if(Test-BackupWitnessToolVersion 'other' 'other (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)'){throw 'Unexpected tool name accepted.'}
$fixture=Join-Path $PSScriptRoot 'backup-witness-container-fixture.ps1'
$tokens=$null; $errors=$null
$ast=[Management.Automation.Language.Parser]::ParseFile($fixture,[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'Fixture syntax invalid.'}
$text=Get-Content -Raw -LiteralPath $fixture
$typeMatch=[regex]::Match($text,"(?s)Add-Type -TypeDefinition @'\r?\n(.*?)\r?\n'@")
if(-not $typeMatch.Success){throw 'Bounded stream definition missing.'}
Add-Type -TypeDefinition $typeMatch.Groups[1].Value
$functionAst=$ast.Find({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -ceq 'Docker-Process'},$true)
if($null -eq $functionAst){throw 'Process function missing.'}
Invoke-Expression $functionAst.Extent.Text
$pwshPath=(Get-Process -Id $PID).Path
$candidates=@([pscustomobject]@{Source=$pwshPath},[pscustomobject]@{Source='not-a-real-second-executable'})
$combined=[Diagnostics.ProcessStartInfo]::new($candidates.Source)
if($combined.FileName -ceq $pwshPath){throw 'Multiple-source regression did not reproduce.'}
$docker=Select-BackupWitnessExecutable $candidates
if($docker -isnot [string] -or $docker -cne $pwshPath){throw 'Executable selection did not return the first single path.'}
foreach($invalid in @(@(),@([pscustomobject]@{Source=''}))){
  $rejected=$false;try {$null=Select-BackupWitnessExecutable $invalid}catch {$rejected=$true}
  if(-not $rejected){throw 'Invalid executable candidates were accepted.'}
}
$arguments=@('-NoProfile','-Command','[Console]::Out.Write(''{"ok":true}'')')
$output=@(Docker-Process $arguments)
if($output.Count -ne 1 -or $output[0] -isnot [string] -or $output[0] -cne '{"ok":true}' -or -not ($output[0] | ConvertFrom-Json).ok){throw 'Process stdout was contaminated or changed.'}
$version='psql (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)'
$raw=@(Docker-Process @('-NoProfile','-Command','[Console]::Out.WriteLine(''psql (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)'')') '' '' $true)
if($raw.Count -ne 1 -or (Get-BackupWitnessVersionLine $raw[0]) -cne $version -or -not (Test-BackupWitnessToolVersion 'psql' (Get-BackupWitnessVersionLine $raw[0]))){throw 'Raw version process output rejected.'}
$extra=@(Docker-Process @('-NoProfile','-Command','[Console]::Out.WriteLine(''psql (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)''); [Console]::Out.WriteLine(''extra'')') '' '' $true)
$rejected=$false;try{$null=Get-BackupWitnessVersionLine $extra[0]}catch{$rejected=$true}
if($extra.Count -ne 1 -or -not $rejected){throw 'Extra raw process output accepted.'}
$failed=$false
try {$null=Docker-Process @('-NoProfile','-Command','exit 17')} catch {
  $failed=$true
  $message=Get-BackupWitnessDiagnostic 'image_inspection' $_.Exception
  if($message -cne 'phase=image_inspection category=operation_failed'){throw 'Incorrect sanitized process diagnostic.'}
}
if(-not $failed){throw 'Failed child incorrectly reported success.'}
Write-Output 'Offline child-process stdout and failure regressions passed.'
