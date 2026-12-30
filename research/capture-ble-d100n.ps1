param([ValidatePattern('^[0-9A-Fa-f]{12}$')][string]$Address='AABBCCDDEEFF',[ValidateRange(1,86400)][int]$Seconds=30)
$ErrorActionPreference='Stop'
function Write-Ble($channel,$data,$stamp=[DateTimeOffset]::Now) {
    $time=$stamp.ToString('yyyy-MM-ddTHH:mm:ss.fffzzz')
    $writer.WriteLine(([ordered]@{time=$time;channel=$channel;data=$data}|ConvertTo-Json -Compress))
    [Console]::WriteLine("$time $channel $data")
}
function Read-Bytes($buffer) {
    return ,([DialEvents]::Bytes($buffer,$buffer.Length))
}
function Receive-Dial {
    $item=$null
    while($events.Queue.TryDequeue([ref]$item)){
        try {
            $bytes=Read-Bytes $item.Item2.CharacteristicValue
            Write-Ble FD00 ([BitConverter]::ToString($bytes)) $item.Item1
            $script:packets++
        } catch { Write-Ble error $_.Exception.ToString() }
    }
}
$events=$timer=$null
$reason='interrupted'
$script:packets=0
$device=$services=$fd=$null
$subscribed=$false
$dir=New-Item -ItemType Directory -Force "$PSScriptRoot\captures"
$file=Join-Path $dir "$(Get-Date -Format yyyyMMdd-HHmmss-fff)-ble.jsonl"
$writer=[IO.StreamWriter]::new($file,$false,[Text.UTF8Encoding]::new($false))
$writer.AutoFlush=$true
try {
    Write-Ble status "Uncached address=$Address file=$file"
    $oldTemp,$oldTmp=$env:TEMP,$env:TMP
    try {
        $env:TEMP=$env:TMP=$PSScriptRoot
        if(-not ('DialEvents' -as [type])){ Add-Type -Path "$PSScriptRoot\DialEvents.cs" }
    } finally { $env:TEMP,$env:TMP=$oldTemp,$oldTmp }
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $ble = [Windows.Devices.Bluetooth.BluetoothLEDevice,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
    $cache = [Windows.Devices.Bluetooth.BluetoothCacheMode,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
    $serviceResult = [Windows.Devices.Bluetooth.GenericAttributeProfile.GattDeviceServicesResult,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
    $charResult = [Windows.Devices.Bluetooth.GenericAttributeProfile.GattCharacteristicsResult,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
    $readResult = [Windows.Devices.Bluetooth.GenericAttributeProfile.GattReadResult,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
    $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and
        $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation?1'
    } | Select-Object -First 1

    function Wait-WinRt($operation, [type]$resultType) {
        $task = $asTask.MakeGenericMethod($resultType).Invoke($null,@($operation))
        if (-not $task.Wait(7000)) { throw 'WinRT call timed out after 7 seconds' }
        $task.Result
    }

    $mode=$cache::Uncached
    $descriptor=[Windows.Devices.Bluetooth.GenericAttributeProfile.GattClientCharacteristicConfigurationDescriptorValue,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
    $statusType=[Windows.Devices.Bluetooth.GenericAttributeProfile.GattCommunicationStatus,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
    $characteristic=[Windows.Devices.Bluetooth.GenericAttributeProfile.GattCharacteristic,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
    $events=[DialEvents]::new()
    $device=Wait-WinRt ($ble::FromBluetoothAddressAsync([Convert]::ToUInt64($Address,16))) $ble
    if(!$device){throw 'Device unavailable. Check pairing and address.'}
    $services=Wait-WinRt ($device.GetGattServicesAsync($mode)) $serviceResult
    Write-Ble status "$($device.Name) connection=$($device.ConnectionStatus) discovery=$($services.Status)"
    if($services.Status -ne 'Success'){throw 'Live discovery failed'}
    foreach($id in '180f','1812','2013'){
        $found=$false
        foreach($svc in $services.Services){
            if($svc.Uuid -ne "0000$id-0000-1000-8000-00805f9b34fb"){continue}
            $found=$true
            try {
                $chars=Wait-WinRt ($svc.GetCharacteristicsAsync($mode)) $charResult
                Write-Ble service "$id status=$($chars.Status)"
                foreach($ch in $chars.Characteristics){
                    Write-Ble characteristic "$id $($ch.Uuid) $($ch.CharacteristicProperties)"
                    if($id -eq '2013' -and $ch.Uuid -eq '0000fd00-0000-1000-8000-00805f9b34fb'){ $fd=$ch }
                    if($id -eq '180f' -and $ch.Uuid -eq '00002a19-0000-1000-8000-00805f9b34fb'){
                        $read=Wait-WinRt ($ch.ReadValueAsync($mode)) $readResult
                        Write-Ble status "2A19 read=$($read.Status)"
                        if($read.Status -eq 'Success'){
                            $bytes=Read-Bytes $read.Value
                            if($bytes.Length -ne 1 -or $bytes[0] -gt 100){throw 'Invalid battery level'}
                            Write-Ble batteryPercent ([int]$bytes[0])
                        }
                    }
                }
            } catch { Write-Ble error "$id $($_.Exception.Message)" }
        }
        if(!$found){Write-Ble service "$id unavailable"}
    }
    if(!$fd -or !($fd.CharacteristicProperties -band 16)){throw 'FD00 Notify unavailable'}
    $events.Attach($fd,$characteristic)
    $result=Wait-WinRt ($fd.WriteClientCharacteristicConfigurationDescriptorAsync($descriptor::Notify)) $statusType
    if($result -ne 'Success'){throw "FD00 subscription $result"}
    $subscribed=$true
    Write-Ble status "READY FD00 Notify seconds=$Seconds"
    $timer=[Diagnostics.Stopwatch]::StartNew()
    $next=5
    while($timer.Elapsed.TotalSeconds -lt $Seconds){
        Receive-Dial
        if($timer.Elapsed.TotalSeconds -ge $next){
            Write-Ble status "running remaining=$([Math]::Ceiling($Seconds-$timer.Elapsed.TotalSeconds))s FD00=$script:packets"
            $next+=5
        }
        Start-Sleep -Milliseconds 10
    }
    $timer.Stop()
    $reason='duration-complete'
    Write-Ble status "end connection=$($device.ConnectionStatus)"
} catch {
    $reason='failed'
    Write-Ble error $_.Exception.ToString()
    throw
} finally {
    try {
        if($subscribed){
            try {
                $result=Wait-WinRt ($fd.WriteClientCharacteristicConfigurationDescriptorAsync($descriptor::None)) $statusType
                Write-Ble status "unsubscribe=$result"
            } catch { Write-Ble error $_.Exception.Message }
        }
        if($events){
            try { $events.Detach() } catch { Write-Ble error $_.Exception.ToString() }
            Receive-Dial
        }
        if($services){
            foreach($svc in $services.Services){
                try { $svc.Dispose() } catch { Write-Ble error $_.Exception.ToString() }
            }
        }
        if($device){
            try { $device.Dispose() } catch { Write-Ble error $_.Exception.ToString() }
        }
    } catch { Write-Ble error $_.Exception.ToString() }
    finally {
        try { Write-Ble summary "END reason=$reason elapsedMs=$([long]$timer.ElapsedMilliseconds) targetSeconds=$Seconds FD00=$script:packets file=$file" }
        finally { $writer.Dispose() }
    }
}
