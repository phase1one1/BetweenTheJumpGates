# Strict token matching for the two hard-coded process-death fixture clients.
# No argv values are returned or printed, including on mismatch.
function Test-FixtureClientArgv {
  param([string[]] $Tokens, [string] $Phase)
  if ($Phase -cne 'pre' -and $Phase -cne 'post') { return $false }
  $expected = @('psql','-X','-q','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-U','b5executor','-d','b5fixture','-f',"/tmp/b5-$Phase.sql")
  if ($Tokens.Count -ne $expected.Count) { return $false }
  if ($Tokens[0] -cne 'psql' -and $Tokens[0] -cne '/usr/lib/postgresql/17/bin/psql') { return $false }
  for ($i = 1; $i -lt $expected.Count; $i++) {
    if ($Tokens[$i] -cne $expected[$i]) { return $false }
  }
  return $true
}
