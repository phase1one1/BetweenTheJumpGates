$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'fixture-argv.ps1')
$pre = @('psql','-X','-q','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-U','b5executor','-d','b5fixture','-f','/tmp/b5-pre.sql')
if (-not (Test-FixtureClientArgv -Tokens $pre -Phase 'pre')) { throw 'Expected pre client was rejected.' }
$post = @('/usr/lib/postgresql/17/bin/psql','-X','-q','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-U','b5executor','-d','b5fixture','-f','/tmp/b5-post.sql')
if (-not (Test-FixtureClientArgv -Tokens $post -Phase 'post')) { throw 'Expected post client was rejected.' }
if (Test-FixtureClientArgv -Tokens $pre -Phase 'post') { throw 'Wrong phase was accepted.' }
if (Test-FixtureClientArgv -Tokens ($pre + '--password=synthetic-secret') -Phase 'pre') { throw 'Extra argument was accepted.' }
$wrong = @($pre); $wrong[0] = '/tmp/psql'
if (Test-FixtureClientArgv -Tokens $wrong -Phase 'pre') { throw 'Unexpected executable token was accepted.' }
$wrong = @($pre); $wrong[8] = 'other_role'
if (Test-FixtureClientArgv -Tokens $wrong -Phase 'pre') { throw 'Unexpected role was accepted.' }
if (Test-FixtureClientArgv -Tokens $pre -Phase '../pre') { throw 'Unexpected phase was accepted.' }
$wrong = @($pre); $wrong[10] = 'b5_dev'
if (Test-FixtureClientArgv -Tokens $wrong -Phase 'pre') { throw 'Unexpected database was accepted.' }
$wrong = @($pre); $wrong[12] = '/tmp/b5-pre.sql; touch /tmp/other'
if (Test-FixtureClientArgv -Tokens $wrong -Phase 'pre') { throw 'Altered script argument was accepted.' }
if (Test-FixtureClientArgv -Tokens ($pre + @('-c', 'COMMIT')) -Phase 'pre') { throw 'Additional command was accepted.' }
if (Test-FixtureClientArgv -Tokens $pre[0..11] -Phase 'pre') { throw 'Truncated command was accepted.' }
Write-Output 'Strict fixture argv tests passed.'
