$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'backup-witness-diagnostics.ps1')
$secret='fixture-secret-never-print'
$cases=@(
  @('image_inspection',[IO.IOException]::new($secret),'phase=image_inspection category=io_failure'),
  @('destination_restore',[OperationCanceledException]::new($secret),'phase=destination_restore category=timeout'),
  @('scratch',[UnauthorizedAccessException]::new($secret),'phase=scratch category=access_denied'),
  @('source_readiness',[Exception]::new($secret),'phase=source_readiness category=operation_failed'),
  @('source_marker',[Exception]::new($secret),'phase=source_marker category=operation_failed'),
  @('source_identity',[Exception]::new($secret),'phase=source_identity category=operation_failed'),
  @('source_tool_version',[Exception]::new($secret),'phase=source_tool_version category=operation_failed'),
  @('image_inspection',[ComponentModel.Win32Exception]::new(2,$secret),'phase=image_inspection category=process_start native_code=2'),
  @('image_inspection',[InvalidOperationException]::new($secret,[ComponentModel.Win32Exception]::new(5,$secret)),'phase=image_inspection category=process_start native_code=5'),
  @(('invalid-'+$secret),[Exception]::new($secret),'phase=unknown category=operation_failed'),
  @('source_backup',[InvalidOperationException]::new($secret,[IO.IOException]::new($secret)),'phase=source_backup category=io_failure')
)
foreach($case in $cases){
  $actual=Get-BackupWitnessDiagnostic $case[0] $case[1]
  if($actual -cne $case[2] -or $actual.Contains($secret)){throw 'Diagnostic classification or redaction failed.'}
}
Write-Output 'Synthetic diagnostic classification and redaction passed.'
