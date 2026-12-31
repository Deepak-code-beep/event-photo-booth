# Silent photo printing for the event booth.
# Runs under Windows PowerShell 5.1 (powershell.exe), which ships with Windows
# and includes System.Drawing.Printing. Do not run this with pwsh.exe unless
# System.Drawing.Common is installed.
#
# Usage:
#   powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass `
#     -File print-photo.ps1 -ImagePath "C:\photos\tmp\photo.jpg" `
#     -PrinterName "Canon SELPHY CP1500" -WidthInches 6 -HeightInches 4 -Copies 1

param(
    [Parameter(Mandatory = $true)][string]$ImagePath,
    [string]$PrinterName = "",
    [double]$WidthInches = 6,
    [double]$HeightInches = 4,
    [int]$Copies = 1
)

$ErrorActionPreference = "Stop"

try {
    Add-Type -AssemblyName System.Drawing
}
catch {
    Write-Error "System.Drawing is not available: $($_.Exception.Message)"
    exit 10
}

if (-not (Test-Path -LiteralPath $ImagePath)) {
    Write-Error "Image not found: $ImagePath"
    exit 2
}

$image = $null
$doc = $null

try {
    $image = [System.Drawing.Image]::FromFile($ImagePath)

    $doc = New-Object System.Drawing.Printing.PrintDocument
    if ($PrinterName -ne "") {
        $doc.PrinterSettings.PrinterName = $PrinterName
    }

    if (-not $doc.PrinterSettings.IsValid) {
        Write-Error "Printer not available: '$($doc.PrinterSettings.PrinterName)'"
        exit 3
    }

    $doc.DocumentName = "Event Photo Booth"
    if ($Copies -lt 1) { $Copies = 1 }
    $doc.PrinterSettings.Copies = [short]$Copies

    $widthHundredths = [int][math]::Round($WidthInches * 100)
    $heightHundredths = [int][math]::Round($HeightInches * 100)

    # Prefer a paper size the driver already knows about (in either orientation).
    $target = $null
    foreach ($paper in $doc.PrinterSettings.PaperSizes) {
        $matchesDirect = ([math]::Abs($paper.Width - $widthHundredths) -le 15) -and ([math]::Abs($paper.Height - $heightHundredths) -le 15)
        $matchesRotated = ([math]::Abs($paper.Width - $heightHundredths) -le 15) -and ([math]::Abs($paper.Height - $widthHundredths) -le 15)
        if ($matchesDirect -or $matchesRotated) { $target = $paper; break }
    }

    if ($null -eq $target) {
        $shortSide = [math]::Min($widthHundredths, $heightHundredths)
        $longSide = [math]::Max($widthHundredths, $heightHundredths)
        $target = New-Object System.Drawing.Printing.PaperSize("Booth Photo", $shortSide, $longSide)
        $target.RawKind = 256
        Write-Output "PRINT_INFO custom paper size $shortSide x $longSide (hundredths of an inch)"
    }

    $doc.DefaultPageSettings.PaperSize = $target
    $doc.DefaultPageSettings.Landscape = ($WidthInches -gt $HeightInches)
    $doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
    $doc.OriginAtMargins = $false

    $doc.add_PrintPage({
            param($printSender, $e)

            $bounds = $e.PageBounds
            $graphics = $e.Graphics
            $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

            # Fill the whole sheet, centre-cropping any overflow (borderless photo look).
            $scale = [math]::Max($bounds.Width / $image.Width, $bounds.Height / $image.Height)
            $drawWidth = $image.Width * $scale
            $drawHeight = $image.Height * $scale
            $x = $bounds.X + (($bounds.Width - $drawWidth) / 2)
            $y = $bounds.Y + (($bounds.Height - $drawHeight) / 2)

            $graphics.DrawImage($image, [float]$x, [float]$y, [float]$drawWidth, [float]$drawHeight)
            $e.HasMorePages = $false
        })

    $doc.Print()

    Write-Output "PRINT_OK printer=$($doc.PrinterSettings.PrinterName) copies=$Copies"
    exit 0
}
catch {
    Write-Error "Print failed: $($_.Exception.Message)"
    exit 4
}
finally {
    if ($null -ne $doc) { $doc.Dispose() }
    if ($null -ne $image) { $image.Dispose() }
}
