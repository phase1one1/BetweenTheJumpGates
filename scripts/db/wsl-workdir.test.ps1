# Nonsecret regression: test direct WSL --cd with spaces using a retained fixture.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$toolchain = (Resolve-Path -LiteralPath (Join-Path $root '.toolchain')).Path
if ((Get-Item -LiteralPath $toolchain -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected toolchain reparse point.' }
$scratch = Join-Path $toolchain ('wsl workdir test ' + [Guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory -Path $scratch)
$scratch = (Resolve-Path -LiteralPath $scratch).Path
if ([IO.Path]::GetDirectoryName($scratch) -cne $toolchain) { throw 'Fixture path escaped toolchain.' }
$expected = wsl -d Ubuntu-24.04 -- wslpath -u $scratch
if ($LASTEXITCODE -ne 0 -or -not $expected) { throw 'Cannot map fixture path.' }
$observed = wsl -d Ubuntu-24.04 --cd $scratch -- /bin/pwd -P
if ($LASTEXITCODE -ne 0 -or "$observed" -cne "$expected") { throw 'WSL working directory did not match the requested path.' }
Write-Output "WSL direct working-directory test passed; retained fixture: $scratch"
