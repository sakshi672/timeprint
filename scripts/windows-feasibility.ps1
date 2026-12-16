param([switch]$ObserveOnce)

# No tracking occurs without the explicit switch. Prints no titles, paths or content.
$ErrorActionPreference = 'Stop'
if (-not $ObserveOnce) {
    Write-Output 'Observation is off. Pass -ObserveOnce to inspect one foreground app and session idle sample. Nothing is stored or uploaded.'
    Write-Output ('Rust available: ' + [bool](Get-Command cargo -ErrorAction SilentlyContinue))
    exit 0
}
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class TimePrintProbe {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [StructLayout(LayoutKind.Sequential)] public struct LastInput { public uint size; public uint tick; }
    [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LastInput input);
    public static long IdleMilliseconds() {
        var input = new LastInput { size = (uint)Marshal.SizeOf<LastInput>() };
        if (!GetLastInputInfo(ref input)) return -1;
        return unchecked((uint)Environment.TickCount - input.tick);
    }
}
'@
$probeWindow = [TimePrintProbe]::GetForegroundWindow()
$probeProcessId = [uint32]0
if ($probeWindow -eq [IntPtr]::Zero) {
    Write-Output 'No foreground window; treat sample as unknown.'
} else {
    [void][TimePrintProbe]::GetWindowThreadProcessId($probeWindow, [ref]$probeProcessId)
    try {
        $probeProcess = Get-Process -Id $probeProcessId -ErrorAction Stop
        Write-Output ('Foreground app: ' + $probeProcess.ProcessName)
    } catch { Write-Output 'Process unavailable; treat sample as unknown.' }
}
Write-Output ('Session idle milliseconds: ' + [TimePrintProbe]::IdleMilliseconds())
