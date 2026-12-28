<#
.SYNOPSIS
    Escape Firebase Service Account JSON untuk dimasukkan ke .env (satu baris)
.DESCRIPTION
    Script ini membaca file JSON service account, meng-escape newline dan quotes,
    dan output siap paste ke .env sebagai FIREBASE_SERVICE_ACCOUNT=
.USAGE
    .\scripts\escape-service-account.ps1 -InputFile "path\to\service-account.json"
    .\scripts\escape-service-account.ps1 -InputFile "path\to\service-account.json" -OutputFile "escaped.txt"
#>

param(
    [Parameter(Mandatory=$true)]
    [string]$InputFile,
    
    [string]$OutputFile
)

if (-not (Test-Path $InputFile)) {
    Write-Error "File tidak ditemukan: $InputFile"
    exit 1
}

try {
    $json = Get-Content $InputFile -Raw | ConvertFrom-Json
    # Convert back to JSON with no whitespace, then escape for .env
    $compact = $json | ConvertTo-Json -Compress -Depth 10
    # Escape untuk .env: backslash -> \\, double quote -> \", newline -> \n
    $escaped = $compact -replace '\\', '\\\\' -replace '"', '\"' -replace "`r`n", '\n' -replace "`n", '\n'
    
    $envLine = "FIREBASE_SERVICE_ACCOUNT=$escaped"
    
    if ($OutputFile) {
        $envLine | Set-Content $OutputFile -Encoding UTF8
        Write-Host "✅ Disimpan ke: $OutputFile" -ForegroundColor Green
    } else {
        Write-Host "✅ Copy baris ini ke .env:" -ForegroundColor Green
        Write-Host $envLine
    }
    
    Write-Host ""
    Write-Host "📋 Panjang: $($envLine.Length) karakter" -ForegroundColor Cyan
    Write-Host "⚠️  JANGAN commit ke git! Simpan di password manager." -ForegroundColor Yellow
}
catch {
    Write-Error "Gagal parse JSON: $_"
    exit 1
}