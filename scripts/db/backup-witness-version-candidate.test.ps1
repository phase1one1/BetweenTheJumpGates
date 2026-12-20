# Offline candidate only: does not run Docker or determine image tool versions.
$ErrorActionPreference='Stop'
function Test-CandidateVersion([string]$tool,[string]$actual) {
  if ($tool -cnotin @('psql','pg_dump','pg_restore')) { return $false }
  $name=[regex]::Escape($tool)
  return $actual -cmatch ("\A$name \(PostgreSQL\) 17\.12(?: \(Debian 17\.12-[A-Za-z0-9.+:~_-]+\))?\z")
}
foreach ($tool in @('psql','pg_dump','pg_restore')) {
  foreach ($version in @("$tool (PostgreSQL) 17.12", "$tool (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)")) {
    if (-not (Test-CandidateVersion $tool $version)) { throw 'Valid candidate rejected.' }
  }
  foreach ($version in @("$tool (PostgreSQL) 17.120", "$tool (PostgreSQL) 17.13", "$tool (PostgreSQL) 17.12 (Debian 17.13-1)", "$tool (PostgreSQL) 17.12 extra", "$tool (PostgreSQL) 17.12`n")) {
    if (Test-CandidateVersion $tool $version) { throw 'Invalid candidate accepted.' }
  }
}
if (Test-CandidateVersion 'other' 'other (PostgreSQL) 17.12') { throw 'Unknown tool accepted.' }
Write-Output 'Offline proposed version formats passed; image version output remains unverified.'
