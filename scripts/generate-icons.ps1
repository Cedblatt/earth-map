# Erzeugt alle App-Symbole aus assets/logo-original.jpg.
# Aufruf: powershell -ExecutionPolicy Bypass -File scripts/generate-icons.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$sourcePath = Join-Path $root 'assets/logo-original.jpg'
$source = [System.Drawing.Image]::FromFile($sourcePath)
$corner = $source.GetPixel(2, 2)

function New-Canvas([int]$width, [int]$height) {
  $bitmap = New-Object System.Drawing.Bitmap($width, $height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $graphics.Clear($corner)
  return @($bitmap, $graphics)
}

function Add-RoundedRect($path, [double]$x, [double]$y, [double]$width, [double]$height, [double]$radius) {
  $diameter = $radius * 2
  $path.AddArc($x, $y, $diameter, $diameter, 180, 90)
  $path.AddArc($x + $width - $diameter, $y, $diameter, $diameter, 270, 90)
  $path.AddArc($x + $width - $diameter, $y + $height - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc($x, $y + $height - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
}

function Set-CoverageMask($bitmap, [string]$shape, [double]$radiusRatio) {
  $width = $bitmap.Width; $height = $bitmap.Height
  $rect = New-Object System.Drawing.Rectangle(0, 0, $width, $height)
  $data = $bitmap.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadWrite, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $height)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $halfW = $width / 2.0; $halfH = $height / 2.0
  $radius = [Math]::Min($width, $height) * $radiusRatio
  for ($y = 0; $y -lt $height; $y++) {
    for ($x = 0; $x -lt $width; $x++) {
      $px = $x + 0.5 - $halfW; $py = $y + 0.5 - $halfH
      if ($shape -eq 'circle') {
        $distance = [Math]::Sqrt($px * $px + $py * $py) - ([Math]::Min($halfW, $halfH) - 0.5)
      } else {
        $qx = [Math]::Abs($px) - ($halfW - $radius)
        $qy = [Math]::Abs($py) - ($halfH - $radius)
        $ox = [Math]::Max($qx, 0.0); $oy = [Math]::Max($qy, 0.0)
        $distance = [Math]::Sqrt($ox * $ox + $oy * $oy) + [Math]::Min([Math]::Max($qx, $qy), 0.0) - $radius
      }
      $coverage = [Math]::Min(1.0, [Math]::Max(0.0, 0.5 - $distance))
      if ($coverage -lt 1.0) {
        $index = $y * $data.Stride + $x * 4 + 3
        $bytes[$index] = [byte][Math]::Round($bytes[$index] * $coverage)
      }
    }
  }
  [System.Runtime.InteropServices.Marshal]::Copy($bytes, 0, $data.Scan0, $bytes.Length)
  $bitmap.UnlockBits($data)
}

function Save-Bitmap($bitmap, [string]$path) {
  $directory = Split-Path -Parent $path
  if (-not (Test-Path $directory)) { New-Item -ItemType Directory -Path $directory -Force | Out-Null }
  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

function Save-Jpeg($bitmap, [string]$path, [long]$quality) {
  $directory = Split-Path -Parent $path
  if (-not (Test-Path $directory)) { New-Item -ItemType Directory -Path $directory -Force | Out-Null }
  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
  $parameters = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $parameters.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, $quality)
  $bitmap.Save($path, $codec, $parameters)
  $parameters.Dispose()
}

function New-LogoBitmap([int]$size, [double]$radiusRatio) {
  $pair = New-Canvas $size $size
  $bitmap = $pair[0]; $graphics = $pair[1]
  $graphics.DrawImage($source, 0, 0, $size, $size)
  $graphics.Dispose()
  if ($radiusRatio -gt 0) { Set-CoverageMask $bitmap 'rounded' $radiusRatio }
  return $bitmap
}

function Export-Icon([int]$size, [string]$path, [string]$shape) {
  $pair = New-Canvas $size $size
  $bitmap = $pair[0]; $graphics = $pair[1]
  $graphics.DrawImage($source, 0, 0, $size, $size)
  $graphics.Dispose()
  if ($shape -ne 'square') { Set-CoverageMask $bitmap $shape 0.22 }
  Save-Bitmap $bitmap $path
  $bitmap.Dispose()
}

function Export-Splash([int]$width, [int]$height, [string]$path) {
  $pair = New-Canvas $width $height
  $bitmap = $pair[0]; $graphics = $pair[1]
  # Weicher, dunkler Hintergrund aus dem Logo selbst.
  $small = New-Object System.Drawing.Bitmap(48, 48)
  $smallGraphics = [System.Drawing.Graphics]::FromImage($small)
  $smallGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
  $smallGraphics.DrawImage($source, 0, 0, 48, 48)
  $smallGraphics.Dispose()
  $scale = [Math]::Max($width / 1536.0, $height / 1536.0)
  $drawWidth = [int][Math]::Round(1536 * $scale); $drawHeight = [int][Math]::Round(1536 * $scale)
  $graphics.DrawImage($small, [int](($width - $drawWidth) / 2), [int](($height - $drawHeight) / 2), $drawWidth, $drawHeight)
  $small.Dispose()
  $overlay = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(170, 3, 7, 20))
  $graphics.FillRectangle($overlay, 0, 0, $width, $height)
  $overlay.Dispose()
  $graphics.Dispose()

  $logoSize = [int][Math]::Round([Math]::Min($width, $height) * 0.52)
  $logo = New-LogoBitmap $logoSize 0.055
  $x = [int](($width - $logoSize) / 2); $y = [int](($height - $logoSize) / 2)
  $final = [System.Drawing.Graphics]::FromImage($bitmap)
  $final.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $final.DrawImage($logo, $x, $y, $logoSize, $logoSize)
  $borderRadius = $logoSize * 0.055
  $pathShape = New-Object System.Drawing.Drawing2D.GraphicsPath
  Add-RoundedRect $pathShape $x $y $logoSize $logoSize $borderRadius
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(70, 150, 180, 255), [Math]::Max(1, $logoSize * 0.004))
  $final.DrawPath($pen, $pathShape)
  $pen.Dispose(); $pathShape.Dispose(); $final.Dispose(); $logo.Dispose()
  Save-Jpeg $bitmap $path 90
  $bitmap.Dispose()
}

$android = Join-Path $root 'android-test/android/app/src/main/res'
$densities = @{ 'mdpi' = 48; 'hdpi' = 72; 'xhdpi' = 96; 'xxhdpi' = 144; 'xxxhdpi' = 192 }

foreach ($density in $densities.Keys) {
  $size = $densities[$density]
  $folder = Join-Path $android "mipmap-$density"
  Export-Icon $size (Join-Path $folder 'ic_launcher.png') 'square'
  Export-Icon $size (Join-Path $folder 'ic_launcher_round.png') 'circle'
  Export-Icon ([int]($size * 2.25)) (Join-Path $folder 'ic_launcher_foreground.png') 'square'
}

# Splash: gleiche Maße wie die vorhandenen Capacitor-Dateien, Logo mittig.
$splashes = @(
  @('drawable', 480, 320), @('drawable-land-mdpi', 480, 320), @('drawable-land-hdpi', 800, 480),
  @('drawable-land-xhdpi', 1280, 720), @('drawable-land-xxhdpi', 1600, 960), @('drawable-land-xxxhdpi', 1920, 1280),
  @('drawable-port-mdpi', 320, 480), @('drawable-port-hdpi', 480, 800), @('drawable-port-xhdpi', 720, 1280),
  @('drawable-port-xxhdpi', 960, 1600), @('drawable-port-xxxhdpi', 1280, 1920)
)
foreach ($splash in $splashes) {
  $folder = Join-Path $android $splash[0]
  $legacy = Join-Path $folder 'splash.png'
  if (Test-Path $legacy) { Remove-Item $legacy -Force }
  Export-Splash $splash[1] $splash[2] (Join-Path $folder 'splash.jpg')
}

# Web: Favicon, Apple Touch Icon und PWA-Symbole.
$web = Join-Path $root 'public/icons'
Export-Icon 32 (Join-Path $web 'favicon-32.png') 'square'
Export-Icon 64 (Join-Path $web 'favicon-64.png') 'square'
Export-Icon 96 (Join-Path $web 'brand-96.png') 'rounded'
Export-Icon 180 (Join-Path $web 'apple-touch-icon.png') 'square'
Export-Icon 192 (Join-Path $web 'icon-192.png') 'square'
Export-Icon 512 (Join-Path $web 'icon-512.png') 'square'
$oldMaskable = Join-Path $web 'icon-maskable-512.png'
if (Test-Path $oldMaskable) { Remove-Item $oldMaskable -Force }

$source.Dispose()
Write-Host 'Symbole erzeugt.'
