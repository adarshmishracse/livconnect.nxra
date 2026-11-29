# Starts Expo so a phone on the same Wi-Fi can scan the QR code.
# --offline skips the api.expo.dev check (which fails on some networks) but would put 127.0.0.1
# in the QR code; REACT_NATIVE_PACKAGER_HOSTNAME forces the laptop's Wi-Fi IP instead.
param([int]$Port = 8081, [switch]$Clear)

$ip = Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.InterfaceAlias -match 'Wi-Fi|Wireless|WLAN|Ethernet' -and $_.InterfaceAlias -notmatch 'vEthernet' -and $_.IPAddress -notmatch '^(169\.254|127\.)' } |
  Select-Object -First 1 -ExpandProperty IPAddress

if (-not $ip) { Write-Host "No Wi-Fi/Ethernet IP found. Connect to Wi-Fi first." -ForegroundColor Red; exit 1 }

$env:REACT_NATIVE_PACKAGER_HOSTNAME = $ip
Write-Host "Phone will connect to: exp://${ip}:$Port  (phone and laptop must be on the same Wi-Fi)" -ForegroundColor Cyan

$expoArgs = @('expo', 'start', '--offline', '--port', $Port)
if ($Clear) { $expoArgs += '--clear' }
npx @expoArgs
