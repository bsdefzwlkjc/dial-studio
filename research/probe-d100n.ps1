param([ValidatePattern('^[0-9A-Fa-f]{12}$')][string]$Address='AABBCCDDEEFF', [switch]$LiveBle)
$ErrorActionPreference = 'Stop'
"Time: $(Get-Date -Format o)"
Get-Process UlanziDeck,JOBYDeviceService,JOBYIntegrationService,JOBYHookService,JOBYServiceWatcher -ErrorAction SilentlyContinue |
    ForEach-Object { "Process: $($_.Name) PID=$($_.Id)" }

# Run under Windows PowerShell 5.1. Keep compilation scratch inside the project.
$oldTemp,$oldTmp = $env:TEMP,$env:TMP
try {
    $env:TEMP = $env:TMP = $PSScriptRoot
    if (-not ('HidProbe' -as [type])) { Add-Type -Path (Join-Path $PSScriptRoot 'HidProbe.cs') }
} finally { $env:TEMP,$env:TMP = $oldTemp,$oldTmp }
[HidProbe]::Run()

Get-PnpDevice -PresentOnly -Class Bluetooth |
    Where-Object { $_.InstanceId -like "BTHLEDEVICE\*_$Address\*" } |
    ForEach-Object { "BLE PnP: $([regex]::Match($_.InstanceId, '\{([^}]+)\}').Groups[1].Value)" }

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

$mode = $cache::Cached
if ($LiveBle) { $mode = $cache::Uncached }
"BLE cache mode: $mode"
$device = $null
try {
    $device = Wait-WinRt ($ble::FromBluetoothAddressAsync([Convert]::ToUInt64($Address,16))) $ble
    if ($null -eq $device) { throw 'Address unavailable to WinRT' }
    "BLE name=$($device.Name) connection=$($device.ConnectionStatus)"
    $services = Wait-WinRt ($device.GetGattServicesAsync($mode)) $serviceResult
    "BLE services status=$($services.Status)"
    foreach ($service in $services.Services) {
        try {
            $chars = Wait-WinRt ($service.GetCharacteristicsAsync($mode)) $charResult
            "  service=$($service.Uuid) status=$($chars.Status)"
            foreach ($char in $chars.Characteristics) {
                "    char=$($char.Uuid) properties=$($char.CharacteristicProperties)"
                if ($LiveBle -and $service.Uuid -eq '0000180f-0000-1000-8000-00805f9b34fb' -and
                    $char.Uuid -eq '00002a19-0000-1000-8000-00805f9b34fb' -and ($char.CharacteristicProperties -band 2)) {
                    $read = Wait-WinRt ($char.ReadValueAsync($mode)) $readResult
                    "    battery status=$($read.Status)"
                    if ($read.Status -eq 'Success' -and $read.Value.Length -eq 1) {
                        $reader = [Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime]::FromBuffer($read.Value)
                        try { "    battery percent=$($reader.ReadByte())" } finally { $reader.Dispose() }
                    }
                }
            }
        } catch { "  service=$($service.Uuid) error=$($_.Exception.Message)" }
        finally { $service.Dispose() }
    }
} catch { "BLE unavailable: $($_.Exception.Message)" }
finally { if ($null -ne $device) { $device.Dispose() } }

