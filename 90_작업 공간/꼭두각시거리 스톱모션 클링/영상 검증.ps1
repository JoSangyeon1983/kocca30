param(
  [Parameter(Mandatory=$true)][string]$VideoFolder,
  [Parameter(Mandatory=$true)][string]$PreviewFolder
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Path $PreviewFolder -Force | Out-Null
$expected = @{ '01'=24; '02'=23; '03'=22; '04'=28; '05'=22; '06'=28 }
$culture = [Globalization.CultureInfo]::InvariantCulture
$files = Get-ChildItem -LiteralPath $VideoFolder -Filter '*.mp4' | Sort-Object Name
$metrics = foreach ($file in $files) {
  $id = $file.Name.Substring(0,2)
  $raw = & ffprobe -v error -show_streams -show_format -of json $file.FullName
  if ($LASTEXITCODE -ne 0) { throw "ffprobe failed for $id" }
  $probe = ConvertFrom-Json ($raw -join "`n")
  $video = $probe.streams | Where-Object { $_.codec_type -eq 'video' } | Select-Object -First 1
  $audio = $probe.streams | Where-Object { $_.codec_type -eq 'audio' } | Select-Object -First 1
  if (-not $video) { throw "Missing video stream for $id" }
  $duration = [double]::Parse($probe.format.duration, $culture)
  if ($duration -gt 30) { throw "Clip $id exceeds limit: $duration" }
  & ffmpeg -v error -xerror -i $file.FullName -f null -
  if ($LASTEXITCODE -ne 0) { throw "Full decode failed for $id" }
  $target = Join-Path (Resolve-Path -LiteralPath $PreviewFolder).Path "$id.png"
  $stops = @(.1, .34, .59, .89) | ForEach-Object { ($duration * $_).ToString('0.00',$culture) }
  $sampleArgs = @('-hide_banner','-y','-v','error')
  foreach ($time in $stops) { $sampleArgs += @('-ss',$time,'-i',$file.FullName) }
  $layers = @()
  for ($i=0; $i -lt 4; $i++) { $layers += ('[{0}:v]trim=end_frame=1,setpts=PTS-STARTPTS,scale=640:360:flags=lanczos,setsar=1[f{0}]' -f $i) }
  $graph = ($layers -join ';') + ';[f0][f1][f2][f3]xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0[v]'
  $sampleArgs += @('-filter_complex_threads','1','-filter_complex',$graph,'-map','[v]','-frames:v','1','-threads','1','-update','1',$target)
  & ffmpeg @sampleArgs
  if ($LASTEXITCODE -ne 0) { throw "Preview extraction failed for $id" }
  [PSCustomObject]@{
    id=$id; file=$file.Name; expected=$expected[$id]; duration=$duration;
    width=$video.width; height=$video.height; fps=$video.avg_frame_rate; video=$video.codec_name;
    audio=$audio.codec_name; bytes=$file.Length; hash=(Get-FileHash -LiteralPath $file.FullName).Hash;
    sampleTimes=$stops
  }
}
ConvertTo-Json -Compress -InputObject @($metrics) -Depth 5
