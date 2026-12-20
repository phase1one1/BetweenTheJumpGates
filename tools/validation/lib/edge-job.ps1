# Edge inherits this Windows job. Closing its sole handle tears down the entire tree,
# including when Node is terminated and the wrapper's stdin pipe closes.
param([Parameter(Mandatory)][string] $Executable)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class EdgeJob {
    [StructLayout(LayoutKind.Sequential)]
    struct Limits {
        public long ProcessTime, JobTime;
        public uint Flags;
        public UIntPtr MinWorkingSet, MaxWorkingSet;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint Priority, Scheduling;
        public ulong ReadOperations, WriteOperations, OtherOperations;
        public ulong ReadBytes, WriteBytes, OtherBytes;
        public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr CreateJobObject(IntPtr attributes, IntPtr name);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetInformationJobObject(IntPtr job, int type, ref Limits limits, int size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr job);

    public static IntPtr Bind() {
        IntPtr job = CreateJobObject(IntPtr.Zero, IntPtr.Zero);
        if (job == IntPtr.Zero) throw new Win32Exception();
        var limits = new Limits { Flags = 0x2000 }; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if (SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(limits))
            && AssignProcessToJobObject(job, Process.GetCurrentProcess().Handle)) return job;
        var error = new Win32Exception();
        CloseHandle(job);
        throw error;
    }
}
'@

# The caller supplies a Windows command line as a JSON string.
$line = [Console]::ReadLine()
if ($null -eq $line) { exit }
$edgeArgs = ConvertFrom-Json -InputObject $line
$job = [EdgeJob]::Bind()
$info = New-Object System.Diagnostics.ProcessStartInfo
$info.FileName = $Executable
$info.Arguments = $edgeArgs
$info.UseShellExecute = $false
$info.RedirectStandardInput = $true
$edge = [System.Diagnostics.Process]::Start($info)
$edge.StandardInput.Close()
[void]([Console]::In.ReadToEnd())
