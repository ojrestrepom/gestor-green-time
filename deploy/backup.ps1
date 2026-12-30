# Windows PowerShell 5.1. Ejecutar con la cuenta de respaldo.
[CmdletBinding()]
param([Parameter(Mandatory)][ValidateSet('PROD')][string]$Target,
      [Parameter(Mandatory)][string]$Offsite,
      [ValidateRange(1,3650)][int]$RetentionDays=30)
$ErrorActionPreference = 'Stop'
if ($Offsite -notmatch '^\\\\[^\\]+\\[^\\]+' -or !(Test-Path -LiteralPath $Offsite -PathType Container)) {
    throw 'Se requiere un destino UNC externo disponible.'
}
$pg = 'C:\Program Files\PostgreSQL\18\bin'
$env:PGPASSFILE = 'C:\GreenTime\config\backup.pgpass'
$env:PGCLIENTENCODING = 'UTF8'
$login = @('-h','127.0.0.1','-p','5432','-U','green_time_prod_owner','-w','-d','green_time')
function Read-BackupQuery([string]$Query) {
    $result = & "$pg\psql.exe" @login -X -A -t -v ON_ERROR_STOP=1 -c $Query
    if ($LASTEXITCODE) { throw 'Consulta de respaldo fallida.' }
    return $result
}
function Copy-BackupTree([string]$Source,[string]$Destination) {
    & robocopy.exe $Source $Destination /E /XJ /R:2 /W:3 /COPY:DAT /NFL /NDL /NP
    if ($LASTEXITCODE -ge 8) { throw 'Copia incompleta.' }
    $global:LASTEXITCODE = 0
}
function Get-BackupManifest([string]$Base) {
    Get-ChildItem -LiteralPath $Base -Recurse -Force -File | Sort-Object FullName | ForEach-Object {
        $relative = $_.FullName.Substring($Base.Length+1)
        if ($relative -notin 'SHA256.txt','COMPLETE') {
            (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash + '  ' + $relative
        }
    }
}
$id = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ') + '-' + [guid]::NewGuid().ToString('N')
$set = Join-Path 'C:\GreenTime\backups' $id
$copy = Join-Path $Offsite $id
$files = 'C:\GreenTime\storage\product-files'
if ((Read-BackupQuery "select current_database(),current_user,session_user,inet_server_addr(),inet_server_port(),current_user=pg_get_userbyid(datdba) from pg_database where datname=current_database()") -ne 'green_time|green_time_prod_owner|green_time_prod_owner|127.0.0.1|5432|t') { throw 'Identidad incorrecta.' }
if ((Get-Item -LiteralPath $files).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Ruta no admitida.' }
foreach ($service in 'GreenTimeProxy','GreenTimeWeb') {
    if ((Get-Service $service).Status -ne 'Running') { throw 'Se requiere inicio normal de los servicios.' }
}
New-Item -ItemType Directory -Path $set | Out-Null
New-Item -ItemType Directory -Path $copy | Out-Null
try {
    Stop-Service GreenTimeProxy
    Stop-Service GreenTimeWeb
    if ((Read-BackupQuery "select count(*) from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid() and backend_type='client backend'") -ne '0') { throw 'Otras conexiones activas.' }
    $inventory = @(Read-BackupQuery 'select storage_key,size_bytes from public.product_files order by storage_key')
    $entries = @(Get-ChildItem -LiteralPath $files -Force)
    if ($entries.Count -ne $inventory.Count) { throw 'Conciliar almacenamiento antes de continuar.' }
    foreach ($line in $inventory) {
        if ($line -notmatch '^([a-f0-9-]{36})\|([0-9]+)$') { throw 'Clave inesperada.' }
        $entry = Get-Item -LiteralPath (Join-Path $files $Matches[1])
        if ($entry.PSIsContainer -or ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $entry.Length -ne [long]$Matches[2]) { throw 'Archivo incompatible.' }
    }
    [IO.File]::WriteAllLines("$set\inventory.txt",[string[]]$inventory)
    Copy-Item -LiteralPath 'C:\GreenTime\app\.next\BUILD_ID' -Destination $set
    Read-BackupQuery 'select id,hash from drizzle.__drizzle_migrations order by id' | Set-Content "$set\migrations.txt" -Encoding ASCII
    & "$pg\pg_dump.exe" @login -Fc -f "$set\database.dump"
    if ($LASTEXITCODE) { throw 'Fallo pg_dump.' }
    New-Item -ItemType Directory -Path "$set\files" | Out-Null
    Copy-BackupTree $files "$set\files"
    foreach ($item in $entries) {
        if ((Get-FileHash -LiteralPath $item.FullName).Hash -ne (Get-FileHash -LiteralPath (Join-Path "$set\files" $item.Name)).Hash) { throw 'Copia local diferente.' }
    }
} finally {
    Start-Service GreenTimeWeb
    Start-Service GreenTimeProxy
}
& "$pg\pg_restore.exe" --list "$set\database.dump" | Out-Null
if ($LASTEXITCODE) { throw 'No se pudo leer el respaldo.' }
$manifest = @(Get-BackupManifest $set)
$manifest | Set-Content "$set\SHA256.txt" -Encoding ASCII
Copy-BackupTree $set $copy
if ((Compare-Object $manifest @(Get-BackupManifest $copy)) -or
    (Get-FileHash "$set\SHA256.txt").Hash -ne (Get-FileHash "$copy\SHA256.txt").Hash) { throw 'Copia externa diferente.' }
$id | Set-Content "$copy\COMPLETE" -Encoding ASCII
$id | Set-Content "$set\COMPLETE" -Encoding ASCII
Write-Output "Conjunto verificado $id"
# Solo informar candidatos. La retirada requiere comprobar las copias y autorizacion.
Get-ChildItem 'C:\GreenTime\backups' -Directory | Where-Object {
    $_.Name -match '^\d{8}T\d{6}Z-[a-f0-9]{32}$' -and $_.CreationTimeUtc -lt [DateTime]::UtcNow.AddDays(-$RetentionDays) -and
    (Test-Path (Join-Path $_.FullName 'COMPLETE'))
} | Select-Object -ExpandProperty Name
