# Resolve one executable token, never a stringified array of PATH matches.
function Select-BackupWitnessExecutable([object[]]$Candidates) {
  if($null -eq $Candidates -or $Candidates.Count -lt 1){throw 'Executable unavailable.'}
  $path=$Candidates[0].Source
  if($path -isnot [string] -or [string]::IsNullOrWhiteSpace($path)){throw 'Executable unavailable.'}
  return $path
}

# Require exactly one terminal line ending; reject other whitespace or lines.
function Get-BackupWitnessVersionLine([string]$Output) {
  if($Output.EndsWith("`r`n",[StringComparison]::Ordinal)){$line=$Output.Substring(0,$Output.Length-2)}
  elseif($Output.EndsWith("`n",[StringComparison]::Ordinal)){$line=$Output.Substring(0,$Output.Length-1)}
  else {throw 'Unexpected tool version output.'}
  if($line.Contains("`r") -or $line.Contains("`n")){throw 'Unexpected tool version output.'}
  return $line
}

# Exact strings observed from the pinned image. This does not authenticate the executable bytes.
function Test-BackupWitnessToolVersion([string]$Tool,[string]$Version) {
  if($Tool -cnotin @('psql','pg_dump','pg_restore')){return $false}
  return $Version -ceq "$Tool (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)"
}
