# Fixed nonsecret labels only. Never return exception messages, paths or values.
function Get-BackupWitnessDiagnostic([string]$Phase,[Exception]$ErrorObject) {
  $allowed=@('preflight','scratch','image_inspection','source_creation','destination_creation','source_inspect','destination_inspect','source_readiness','destination_readiness','source_marker','destination_marker','source_identity','destination_identity','source_tool_version','destination_tool_version','source_seed','source_backup','source_advance','destination_preflight','destination_restore','restored_validation')
  if($Phase -cnotin $allowed){$Phase='unknown'}
  $category='operation_failed'
  $nativeCode=$null
  $current=$ErrorObject
  for($i=0;$i -lt 8 -and $null -ne $current;$i++){
    if($current -is [OperationCanceledException] -or $current -is [TimeoutException]){$category='timeout';break}
    if($current -is [UnauthorizedAccessException]){$category='access_denied';break}
    if($current -is [System.ComponentModel.Win32Exception]){$category='process_start';$nativeCode=$current.NativeErrorCode;break}
    if($current -is [IO.IOException]){$category='io_failure';break}
    $current=$current.InnerException
  }
  if($null -ne $nativeCode){return "phase=$Phase category=$category native_code=$nativeCode"}
  return "phase=$Phase category=$category"
}
