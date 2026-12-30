param([ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$Label='usb',[ValidateRange(1,86400)][int]$Seconds=30)
$ErrorActionPreference='Stop'
$dir=New-Item -ItemType Directory -Force "$PSScriptRoot\captures"
$file=Join-Path $dir "$(Get-Date -Format yyyyMMdd-HHmmss-fff)-$Label.jsonl"
$counts=[ordered]@{Keyboard=0;Consumer=0;System=0;Mouse=0;Touchscreen=0;MI_03=0}
$samples=@{}
foreach($key in $counts.Keys){ $samples[$key]=@{} }
function Write-Record($channel,$data) {
    $time=Get-Date -Format 'yyyy-MM-ddTHH:mm:ss.fffzzz'
    $writer.WriteLine(([ordered]@{time=$time;channel=$channel;data=$data}|ConvertTo-Json -Compress))
    [Console]::WriteLine("$time $channel $data")
    if($counts.Contains($channel)){ $counts[$channel]++; $samples[$channel][$data]=1 }
}
$inputWindow=$timer=$null
$reason='interrupted'
$writer=[IO.StreamWriter]::new($file,$false,[Text.UTF8Encoding]::new($false))
$writer.AutoFlush=$true
try {
    Write-Record status "label=$Label seconds=$Seconds file=$file"
    $oldTemp,$oldTmp=$env:TEMP,$env:TMP
    try {
        $env:TEMP=$env:TMP=$PSScriptRoot
        if (-not ('DialInput' -as [type])) {
            Add-Type -Path "$PSScriptRoot\HidProbe.cs","$PSScriptRoot\DialInput.cs" -ReferencedAssemblies System.Windows.Forms,System,System.Core
        }
    } finally { $env:TEMP,$env:TMP=$oldTemp,$oldTmp }
    $inputWindow=New-Object DialInput
    $running=Get-Process UlanziDeck,JOBY* -ErrorAction SilentlyContinue
    $names=@('UlanziDeck','JOBYDeviceService','JOBYIntegrationService','JOBYHookService','JOBYServiceWatcher')+@($running | ForEach-Object Name)
    foreach($name in ($names | Sort-Object -Unique)){
        $ids=($running | Where-Object Name -eq $name | ForEach-Object Id) -join ','
        if(!$ids){$ids='off'}
        Write-Record process "$name PID=$ids"
    }
    $inputWindow.Log={param($c,$d) Write-Record $c $d}
    $inputWindow.Start()
    Write-Record status READY
    $timer=[Diagnostics.Stopwatch]::StartNew()
    $next=5
    while($timer.Elapsed.TotalSeconds -lt $Seconds){
        try { $inputWindow.Pump() }
        catch { Write-Record error $_.Exception.ToString(); Start-Sleep -Milliseconds 200 }
        if($timer.Elapsed.TotalSeconds -ge $next){
            Write-Record status "running remaining=$([Math]::Ceiling($Seconds-$timer.Elapsed.TotalSeconds))s"
            $next+=5
        }
        Start-Sleep -Milliseconds 5
    }
    $timer.Stop()
    $reason='duration-complete'
} catch {
    $reason='failed'
    Write-Record error $_.Exception.ToString()
    throw
} finally {
    try {
        if($inputWindow){
            try { $inputWindow.Dispose() } catch { Write-Record error $_.Exception.ToString() }
        }
        foreach($key in $counts.Keys){
            $examples=($samples[$key].Keys | Select-Object -First 5) -join ' '
            Write-Record summary "$key packets=$($counts[$key]) unique=$($samples[$key].Count) samples=$examples"
        }
        Write-Record status "END reason=$reason elapsedMs=$([long]$timer.ElapsedMilliseconds) targetSeconds=$Seconds file=$file"
    } finally { $writer.Dispose() }
}
