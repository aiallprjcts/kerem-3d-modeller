<#
.SYNOPSIS
    ChatGPT paylasim (chatgpt.com/share/<id>) sohbetini kelimesi kelimesine Markdown dosyasina doker.

.DESCRIPTION
    Paylasim backend API'sinden (backend-api/share/<id>) tam sohbet JSON'unu ceker,
    linear_conversation uzerinde kronolojik olarak ilerler ve kullanici / asistan
    metin mesajlarini HIC DEGISTIRMEDEN .md dosyasina yazar.

    - Arka plan arac cagrilari (kod yurutme, web aramasi), system mesajlari,
      tool ciktilari ve modelin ic muhakemesi (thoughts / reasoning_recap) dokume alinmaz.
    - Ekli gorseller indirilmez, yerlerine "[Ekli gorsel ...]" notu dusulur.
    - Hedef dosya varsa uzerine yazmaz, "-2", "-3" ... soneki ekler.

.EXAMPLE
    .\chatgpt-share-to-md.ps1 -Url "https://chatgpt.com/share/6b0885a2-def8-83ed-9476-32d6c5bae7a0"

.EXAMPLE
    .\chatgpt-share-to-md.ps1 -Url "https://chatgpt.com/share/<id>" -OutFile "C:\yol\sohbet.md"
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$Url,

    [string]$OutFile
)

$ErrorActionPreference = 'Stop'
$ProgressPreference    = 'SilentlyContinue'

# ---------------------------------------------------------------- 0) KIMLIK
if ($Url -notmatch '([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})') {
    throw "Gecerli bir paylasim kimligi bulunamadi: $Url"
}
$shareId  = $Matches[1]
$shareUrl = "https://chatgpt.com/share/$shareId"
$apiUrl   = "https://chatgpt.com/backend-api/share/$shareId"

# ------------------------------------------------------------------ 1) VERI
Write-Host "Sohbet verisi indiriliyor..." -ForegroundColor Cyan

$raw = $null
for ($attempt = 1; $attempt -le 5; $attempt++) {
    try {
        $resp = Invoke-WebRequest -Uri $apiUrl -UseBasicParsing -TimeoutSec 120 -Headers @{
            'User-Agent'      = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
            'Accept-Language' = 'tr,en;q=0.9'
        }
        # UTF-8'i acikca coz: aksi halde Turkce karakterler bozulur
        $raw = [System.Text.Encoding]::UTF8.GetString($resp.RawContentStream.ToArray())
        break
    }
    catch {
        if ($attempt -eq 5) { throw "Sohbet verisi indirilemedi ($apiUrl): $($_.Exception.Message)" }
        Write-Host ("  ! deneme {0} basarisiz, tekrar deneniyor..." -f $attempt) -ForegroundColor DarkYellow
        Start-Sleep -Seconds ([math]::Pow(2, $attempt))
    }
}

$conv = $raw | ConvertFrom-Json
if (-not $conv.linear_conversation) { throw "linear_conversation alani bulunamadi." }
Write-Host ("  - {0} dugum alindi | baslik: {1}" -f $conv.linear_conversation.Count, $conv.title)

# ------------------------------------------------------- 2) METIN CIKARMA
function Get-MessageText {
    param($Message)

    $sb   = New-Object System.Text.StringBuilder
    $imgs = New-Object System.Collections.ArrayList

    if (-not $Message.content.parts) { return '' }

    foreach ($part in $Message.content.parts) {
        if ($null -eq $part) { continue }
        if ($part -is [string]) { [void]$sb.Append($part); continue }

        if ($part.content_type -eq 'image_asset_pointer') {
            $kb = [math]::Round($part.size_bytes / 1KB)
            [void]$imgs.Add(("- {0}×{1} px, {2}, {3} KB" -f $part.width, $part.height, $part.mime_type, $kb))
            continue
        }

        if ($part.PSObject.Properties.Name -contains 'text') { [void]$sb.Append($part.text) }
    }

    # Gorsel eklerinin yerine, metnin SONUNA not dusulur (icerik indirilmez)
    if ($imgs.Count -gt 0) {
        [void]$sb.Append("`n`n*Ekli görsel — paylaşımda dosya olarak yer almıyor:*`n`n")
        [void]$sb.Append(($imgs -join "`n"))
        [void]$sb.Append("`n")
    }

    return $sb.ToString()
}

# Kronolojik tur listesi: her kullanici mesaji bir tur, arkasindan gelen
# asistan metin mesajlari o turun cevaplari.
$turns   = New-Object System.Collections.ArrayList
$current = $null
$skipped = 0

foreach ($node in $conv.linear_conversation) {
    $msg = $node.message
    if ($null -eq $msg) { $skipped++; continue }

    $ctype = $msg.content.content_type
    $role  = $msg.author.role

    # Arka plan arac cagrilari (kod bloklari) ayri bir ek bolumune toplanir
    if ($ctype -eq 'code') {
        if ($null -ne $current) {
            $lang = $msg.content.language
            if ([string]::IsNullOrWhiteSpace($lang) -or $lang -eq 'unknown') { $lang = 'text' }
            [void]$current.Tools.Add([pscustomobject]@{ Lang = $lang; Code = $msg.content.text })
        }
        continue
    }

    if ($ctype -ne 'text' -and $ctype -ne 'multimodal_text') { $skipped++; continue }
    if ($role -ne 'user' -and $role -ne 'assistant') { $skipped++; continue }

    $text = (Get-MessageText -Message $msg).Trim()
    if ([string]::IsNullOrWhiteSpace($text)) { $skipped++; continue }

    if ($role -eq 'user') {
        $current = [pscustomobject]@{
            User    = $text
            Answers = (New-Object System.Collections.ArrayList)
            Tools   = (New-Object System.Collections.ArrayList)
        }
        [void]$turns.Add($current)
    }
    elseif ($null -ne $current) {
        [void]$current.Answers.Add($text)
    }
}

$answerTotal = 0
$toolTotal   = 0
foreach ($t in $turns) {
    $answerTotal += $t.Answers.Count
    $toolTotal   += $t.Tools.Count
}
Write-Host ("  - {0} kullanici mesaji, {1} asistan mesaji, {2} arac cagrisi, {3} dugum atlandi" -f $turns.Count, $answerTotal, $toolTotal, $skipped)

# --------------------------------------------------------------- 3) RENDER
function Format-Stamp([double]$epoch) {
    if (-not $epoch) { return '-' }
    return ([DateTimeOffset]::FromUnixTimeSeconds([int64]$epoch)).ToLocalTime().ToString('yyyy-MM-dd HH:mm')
}

$sb = New-Object System.Text.StringBuilder

[void]$sb.AppendLine("# $($conv.title)")
[void]$sb.AppendLine()
[void]$sb.AppendLine("> **Kaynak:** <$shareUrl>  ")
[void]$sb.AppendLine("> **Sohbet kimliği:** $shareId  ")
[void]$sb.AppendLine("> **Model:** $($conv.default_model_slug)  ")
[void]$sb.AppendLine("> **Oluşturulma:** $(Format-Stamp $conv.create_time)  ")
[void]$sb.AppendLine("> **Son güncelleme:** $(Format-Stamp $conv.update_time)  ")
[void]$sb.AppendLine("> **Döküm tarihi:** $((Get-Date).ToString('yyyy-MM-dd HH:mm'))  ")
[void]$sb.AppendLine("> **Kapsam:** $($turns.Count) kullanıcı mesajı, $answerTotal asistan mesajı, $toolTotal araç çağrısı (Ek bölümünde)")
[void]$sb.AppendLine()
[void]$sb.AppendLine("Bu dosya, paylaşılan sohbetin **kelimesi kelimesine** metin dökümüdür. Kullanıcı ve asistan")
[void]$sb.AppendLine("mesajları değiştirilmeden, sohbetteki sırasıyla aktarılmıştır. Arka planda çalışan araç")
[void]$sb.AppendLine("çağrıları (kod yürütme, web araması), sistem mesajları ve modelin iç muhakemesi döküme dahil")
[void]$sb.AppendLine("edilmemiştir. Ekli görseller indirilmemiş, yerlerine not düşülmüştür.")
[void]$sb.AppendLine()
[void]$sb.AppendLine('---')
[void]$sb.AppendLine()
[void]$sb.AppendLine('## İçindekiler')
[void]$sb.AppendLine()

$idx = 0
foreach ($t in $turns) {
    $idx++

    # Icindekiler icin ilk anlamli satiri sec (gorsel yer tutucularini atla)
    $line = $null
    foreach ($candidate in ($t.User -split "`r?`n")) {
        $c = $candidate.Trim()
        if ([string]::IsNullOrWhiteSpace($c)) { continue }
        if ($c.StartsWith('*[Ekli görsel')) { continue }
        $line = $c
        break
    }
    if ([string]::IsNullOrWhiteSpace($line)) { $line = ($t.User -split "`r?`n")[0].Trim() }
    if ([string]::IsNullOrWhiteSpace($line)) { $line = '(boş mesaj)' }
    if ($line.Length -gt 95) { $line = $line.Substring(0, 95).TrimEnd() + '…' }

    [void]$sb.AppendLine("$idx. $line")
}

$idx = 0
foreach ($t in $turns) {
    $idx++

    [void]$sb.AppendLine()
    [void]$sb.AppendLine('---')
    [void]$sb.AppendLine()
    [void]$sb.AppendLine("## Kullanıcı — Soru $idx")
    [void]$sb.AppendLine()
    [void]$sb.AppendLine($t.User)

    $k = 0
    foreach ($a in $t.Answers) {
        $k++
        [void]$sb.AppendLine()
        if ($t.Answers.Count -eq 1) {
            [void]$sb.AppendLine("### Asistan — Cevap $idx")
        }
        else {
            [void]$sb.AppendLine("### Asistan — Cevap $idx.$k")
        }
        [void]$sb.AppendLine()
        [void]$sb.AppendLine($a)
    }
}

# --------------------------------------------------- 3b) EK: ARAC CAGRILARI
if ($toolTotal -gt 0) {
    [void]$sb.AppendLine()
    [void]$sb.AppendLine('---')
    [void]$sb.AppendLine()
    [void]$sb.AppendLine('## Ek: Arka Plandaki Araç Çağrıları')
    [void]$sb.AppendLine()
    [void]$sb.AppendLine('Bu bölüm, sohbet sırasında modelin arka planda çalıştırdığı kod/komutları kronolojik')
    [void]$sb.AppendLine('sırayla içerir. Sohbet metninin parçası değildir; şeffaflık için döküme eklenmiştir.')
    [void]$sb.AppendLine()

    $ti = 0
    foreach ($t in $turns) {
        $ti++
        if ($t.Tools.Count -eq 0) { continue }

        [void]$sb.AppendLine('### Soru ' + $ti + ' — Araç çağrıları (' + $t.Tools.Count + ')')
        [void]$sb.AppendLine()

        $k = 0
        foreach ($tool in $t.Tools) {
            $k++
            [void]$sb.AppendLine('**' + $ti + '.' + $k + '** — `' + $tool.Lang + '`')
            [void]$sb.AppendLine()
            [void]$sb.AppendLine('```' + $tool.Lang)
            [void]$sb.AppendLine(($tool.Code).TrimEnd())
            [void]$sb.AppendLine('```')
            [void]$sb.AppendLine()
        }
    }
}

# ---------------------------------------------------------------- 4) YAZMA
if (-not $OutFile) {
    $safe = ($conv.title -replace '[\\/:*?"<>|]', '-').Trim()
    if ([string]::IsNullOrWhiteSpace($safe)) { $safe = "chatgpt-sohbet-$shareId" }
    $OutFile = Join-Path -Path (Get-Location).Path -ChildPath "$safe.md"
}

$dir = Split-Path -Parent $OutFile
if ($dir -and -not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
}

if (Test-Path -LiteralPath $OutFile) {
    $base = [System.IO.Path]::GetFileNameWithoutExtension($OutFile)
    $ext  = [System.IO.Path]::GetExtension($OutFile)
    $n    = 2
    do {
        $candidate = Join-Path $dir "$base-$n$ext"
        $n++
    } while (Test-Path -LiteralPath $candidate)
    Write-Host ("  ! hedef dosya zaten vardi, yeni ad: {0}" -f $candidate) -ForegroundColor DarkYellow
    $OutFile = $candidate
}

$md = $sb.ToString()
[System.IO.File]::WriteAllText($OutFile, $md, (New-Object System.Text.UTF8Encoding($false)))

$sizeKb = [math]::Round((Get-Item -LiteralPath $OutFile).Length / 1KB)
$lines  = ($md -split "`n").Count

Write-Host ''
Write-Host ("TAMAM  -> {0}" -f $OutFile) -ForegroundColor Green
Write-Host ("         {0:N0} karakter | {1:N0} satır | {2:N0} KB | {3:N0} soru" -f $md.Length, $lines, $sizeKb, $turns.Count)

