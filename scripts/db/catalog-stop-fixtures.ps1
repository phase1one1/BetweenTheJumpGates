# One-time stop for the two specifically identified fixtures from this session.
# No container, network, image or volume is removed.
$ErrorActionPreference = 'Stop'
$names = @(
  'b5-catalog-pg-1f35b32f59194a599c2a77bd5f5a9250',
  'b5-catalog-pg-6d62bf4c9151403bb97de256d6a2c3bf'
)
$verified = @()
foreach ($name in $names) {
  $info = (docker inspect $name | ConvertFrom-Json)[0]
  if ($LASTEXITCODE -ne 0 -or $info.Name -ne "/$name" -or $info.Id -notmatch '^[0-9a-f]{64}$') { throw 'Exact fixture identity verification failed.' }
  if (@($info.Mounts | Where-Object { $null -ne $_ -and $_.Type -ne 'tmpfs' }).Count -ne 0 -or @($info.HostConfig.Binds | Where-Object { $null -ne $_ }).Count -ne 0 -or -not $info.HostConfig.Tmpfs.'/var/lib/postgresql/data') { throw "Unexpected mount on $name; no containers stopped." }
  $verified += [PSCustomObject]@{ Name = $name; Id = $info.Id }
}
foreach ($item in $verified) {
  $null = docker stop $item.Id
  if ($LASTEXITCODE -ne 0) { throw "Could not stop $($item.Name); resources retained." }
  $state = docker inspect --format '{{.State.Status}}' $item.Id
  if ($LASTEXITCODE -ne 0 -or $state -ne 'exited') { throw "Could not confirm stopped state for $($item.Name)." }
  Write-Output "Stopped and retained: $($item.Name)"
}
