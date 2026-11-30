param(
    [Parameter(Mandatory = $true)][string]$PrinterName,
    [Parameter(Mandatory = $true)][string]$ImagePaths,
    [int]$WidthHundredths = 850,
    [int]$HeightHundredths = 1100,
    [string]$JobName = "Ex Libris Sticker Sheet",
    [string]$PrintQuality = "best",
    [string]$LabelFinish = "plain"
)

$ErrorActionPreference = "Stop"

try {
    $printer = Get-Printer -Name $PrinterName -ErrorAction Stop
    $statusStr = [string]$printer.PrinterStatus
    if ($statusStr -match "Offline|Error|NotAvailable|PaperOut") {
        [Console]::Error.WriteLine("Printer '$PrinterName' is currently $statusStr.")
        exit 2
    }
} catch {
    [Console]::Error.WriteLine("Printer '$PrinterName' was not found on Windows: $($_.Exception.Message)")
    exit 2
}

$files = @($ImagePaths -split '\|' | Where-Object { $_ -and (Test-Path $_) })
if ($files.Count -eq 0) {
    [Console]::Error.WriteLine("No rendered sheet images found to print.")
    exit 4
}

Add-Type -AssemblyName System.Drawing

$doc = New-Object System.Drawing.Printing.PrintDocument
try {
    $doc.DocumentName = $JobName
    $doc.PrinterSettings.PrinterName = $PrinterName
    if (-not $doc.PrinterSettings.IsValid) {
        [Console]::Error.WriteLine("Windows printer settings for '$PrinterName' are invalid.")
        exit 3
    }

    $doc.PrintController = New-Object System.Drawing.Printing.StandardPrintController
    $doc.OriginAtMargins = $false
    $doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)

    # Match existing printer paper size within 0.10 inch, or attach exact custom size
    $matchedPaper = $null
    foreach ($ps in $doc.PrinterSettings.PaperSizes) {
        if ([Math]::Abs($ps.Width - $WidthHundredths) -le 10 -and [Math]::Abs($ps.Height - $HeightHundredths) -le 10) {
            $matchedPaper = $ps
            break
        }
    }
    if ($null -ne $matchedPaper) {
        $doc.DefaultPageSettings.PaperSize = $matchedPaper
    } else {
        $doc.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("ExLibrisCustom", $WidthHundredths, $HeightHundredths)
    }

    try {
        $resList = @($doc.PrinterSettings.PrinterResolutions)
        if ($resList.Count -gt 0) {
            if ($PrintQuality -eq "best") {
                $highRes = $resList | Where-Object { $_.Kind -eq [System.Drawing.Printing.PrinterResolutionKind]::High } | Select-Object -First 1
                if ($null -eq $highRes) {
                    $highRes = $resList | Where-Object { $_.X -gt 0 } | Sort-Object -Property X -Descending | Select-Object -First 1
                }
                if ($null -ne $highRes) {
                    $doc.DefaultPageSettings.PrinterResolution = $highRes
                }
            } elseif ($PrintQuality -eq "normal") {
                $medRes = $resList | Where-Object { $_.Kind -eq [System.Drawing.Printing.PrinterResolutionKind]::Medium } | Select-Object -First 1
                if ($null -ne $medRes) {
                    $doc.DefaultPageSettings.PrinterResolution = $medRes
                }
            }
        }
    } catch {
        # Ignore drivers that do not expose selectable PrinterResolutions
    }

    $script:pageIndex = 0
    $handler = [System.Drawing.Printing.PrintPageEventHandler]{
        param($sender, $ev)
        $imgPath = $files[$script:pageIndex]
        $img = [System.Drawing.Image]::FromFile($imgPath)
        try {
            $ev.Graphics.PageUnit = [System.Drawing.GraphicsUnit]::Display
            $ev.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $ev.Graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $hx = [single]$ev.PageSettings.HardMarginX
            $hy = [single]$ev.PageSettings.HardMarginY
            $rect = New-Object System.Drawing.RectangleF((-$hx), (-$hy), [single]$WidthHundredths, [single]$HeightHundredths)
            $ev.Graphics.DrawImage($img, $rect)
        } finally {
            $img.Dispose()
        }
        $script:pageIndex += 1
        $ev.HasMorePages = ($script:pageIndex -lt $files.Count)
    }

    $doc.add_PrintPage($handler)
    $doc.Print()
} finally {
    $doc.Dispose()
}
