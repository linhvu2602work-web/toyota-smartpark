param(
    [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$publicDir = Join-Path $scriptDir 'public'

if (-not (Test-Path $publicDir)) {
    Write-Error "Public directory not found: $publicDir"
    exit 1
}

$mimeMap = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml; charset=utf-8'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.ico'  = 'image/x-icon'
    '.txt'  = 'text/plain; charset=utf-8'
}

$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)

try {
    $listener.Start()
} catch {
    Write-Warning "Could not bind $prefix ($($_.Exception.Message)). Trying 127.0.0.1:$Port..."
    $listener = New-Object System.Net.HttpListener
    $prefix = "http://127.0.0.1:$Port/"
    $listener.Prefixes.Add($prefix)
    $listener.Start()
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  Toyota SmartPark Local Server" -ForegroundColor Red
Write-Host "  URL: $prefix" -ForegroundColor Green
Write-Host "  Serving: $publicDir" -ForegroundColor Gray
Write-Host "  Press Ctrl+C to stop." -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        $rawPath = $request.Url.AbsolutePath
        if ($rawPath -eq '/api/health') {
            $healthJson = '{"ok":true,"service":"toyota-smartpark","mode":"local-powershell"}'
            $hBytes = [System.Text.Encoding]::UTF8.GetBytes($healthJson)
            $response.StatusCode = 200
            $response.ContentType = 'application/json; charset=utf-8'
            $response.ContentLength64 = $hBytes.Length
            $response.OutputStream.Write($hBytes, 0, $hBytes.Length)
            $response.Close()
            continue
        }
        if ($rawPath -eq '/' -or [string]::IsNullOrWhiteSpace($rawPath)) {
            $rawPath = '/index.html'
        }

        $relPath = $rawPath.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)
        $targetPath = [System.IO.Path]::GetFullPath((Join-Path $publicDir $relPath))
        $rootFull = [System.IO.Path]::GetFullPath($publicDir)

        if (-not $targetPath.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
            $response.StatusCode = 403
            $errBytes = [System.Text.Encoding]::UTF8.GetBytes('403 Forbidden')
            $response.ContentType = 'text/plain; charset=utf-8'
            $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
            $response.Close()
            continue
        }

        if (-not (Test-Path -LiteralPath $targetPath -PathType Leaf)) {
            $response.StatusCode = 404
            $notFound = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
            $response.ContentType = 'text/plain; charset=utf-8'
            $response.OutputStream.Write($notFound, 0, $notFound.Length)
            $response.Close()
            continue
        }

        $ext = [System.IO.Path]::GetExtension($targetPath).ToLowerInvariant()
        $contentType = $mimeMap[$ext]
        if (-not $contentType) {
            $contentType = 'application/octet-stream'
        }

        $bytes = [System.IO.File]::ReadAllBytes($targetPath)
        $response.StatusCode = 200
        $response.ContentType = $contentType
        $response.ContentLength64 = $bytes.Length
        $response.Headers['Cache-Control'] = 'no-cache'
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
        $response.Close()
    }
} finally {
    if ($listener.IsListening) {
        $listener.Stop()
    }
    $listener.Close()
}
