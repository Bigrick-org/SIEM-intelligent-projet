<#
Sets up this machine and starts the intelligent SIEM harness: Docker Desktop, the CIC-IDS-2017 dataset, the alerts
of the sensor, the SIEM and the replay, a local language model (Ollama), the classifier of the triage, then the
dashboard. Run it again any time: a step already done is skipped. Windows; Linux and macOS have setup.sh.

    powershell -ExecutionPolicy Bypass -File setup.ps1 [-DatasetDir D:\CIC-IDS-2017] [-WithoutPcaps] [-WithoutModel]
                                                        [-Model qwen3.5:4b] [-OllamaInDocker] [-NoStart]
or double-click setup.cmd. See SETUP.md.
#>
[CmdletBinding()]
param(
  # Where the CIC-IDS-2017 dataset is, or goes
  [string]$DatasetDir = $(if ($env:CIC_DIR) { $env:CIC_DIR } else { Join-Path (Split-Path $PSScriptRoot -Parent) 'CIC-IDS-2017' }),
  # Do not download the captures (about 52 GB): the sensor step is then skipped
  [switch]$WithoutPcaps,
  # Do not install Ollama nor download a model
  [switch]$WithoutModel,
  # The Ollama model to download
  [string]$Model = 'qwen3.5:4b',
  # Run Ollama as a container of the project (needs an NVIDIA card and its container toolkit) rather than on Windows
  [switch]$OllamaInDocker,
  # Prepare everything but do not start the containers
  [switch]$NoStart
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-Location $PSScriptRoot
# The dataset, as its authors serve it (https://www.unb.ca/cic/datasets/ids-2017.html)
$DatasetUrl = 'http://205.174.165.80/CICDataset/CIC-IDS-2017/Dataset'
$Pcaps = @('Monday-WorkingHours.pcap', 'Tuesday-WorkingHours.pcap', 'Wednesday-workingHours.pcap',
           'Thursday-WorkingHours.pcap', 'Friday-WorkingHours.pcap')

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }
function Note($text) { Write-Host "   $text" }
function Have($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function DockerUp { try { docker info 2>$null | Out-Null; return $LASTEXITCODE -eq 0 } catch { return $false } }
function Answers($url) { try { Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5 | Out-Null; return $true } catch { return $false } }

# A download that stopped resumes on the next run: the file keeps its .part name until it is whole
function Fetch($url, $file) {
  if (Test-Path $file) { Note "$(Split-Path $file -Leaf) is already here"; return }
  Note "downloading $(Split-Path $file -Leaf)"
  & curl.exe -fL --retry 5 --retry-delay 10 -C - -o "$file.part" $url
  if ($LASTEXITCODE -ne 0) { throw "the download of $url failed (run the script again to resume it)" }
  Move-Item "$file.part" $file -Force
}

# Every CSV of an archive into a folder, whatever the folders inside the archive
function UnzipCsvs($archive, $target) {
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('siem-unzip-' + [IO.Path]::GetRandomFileName())
  Expand-Archive -Path $archive -DestinationPath $tmp -Force
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  Get-ChildItem $tmp -Recurse -Filter *.csv | Move-Item -Destination $target -Force
  Remove-Item $tmp -Recurse -Force
}

# ---- Docker Desktop

Step 'Docker Desktop'
if (-not (Have docker)) {
  Note 'installing Docker Desktop with winget (Windows asks to allow it)'
  winget install --id Docker.DockerDesktop -e --accept-package-agreements --accept-source-agreements
  Write-Host 'Docker Desktop is installed. Log out and in again (or restart Windows), then run this script again.' -ForegroundColor Yellow
  exit 0
}
# The memory of the WSL 2 machine, capped so that Windows keeps enough for a language model (Doc/docker.md)
$wslConfig = Join-Path $env:USERPROFILE '.wslconfig'
$capped = (Test-Path $wslConfig) -and (Select-String -Path $wslConfig -Pattern '^\s*memory\s*=' -Quiet)
if (-not $capped) {
  if (DockerUp) {
    Note "no memory cap in $wslConfig yet: once the containers are stopped, add '[wsl2]' and 'memory=10GB' to it and run 'wsl --shutdown' (Doc/docker.md)"
  } elseif ((Test-Path $wslConfig) -and (Select-String -Path $wslConfig -Pattern '^\s*\[wsl2\]' -Quiet)) {
    (Get-Content $wslConfig -Raw) -replace '(?m)^\s*\[wsl2\]\s*$', "[wsl2]`nmemory=10GB" | Set-Content $wslConfig
    Note "memory cap of 10 GB added to $wslConfig"
  } else {
    Add-Content $wslConfig "`n[wsl2]`nmemory=10GB`n"
    Note "memory cap of 10 GB written to $wslConfig"
  }
}
if (-not (DockerUp)) {
  Note 'starting Docker Desktop'
  Start-Process (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe')
  for ($i = 0; $i -lt 80 -and -not (DockerUp); $i++) { Start-Sleep 3 }
}
if (-not (DockerUp)) { throw 'Docker does not answer: open Docker Desktop, wait until it is started, and run this script again' }
docker compose version | Out-Null
Note (docker --version)

# ---- The dataset

Step "CIC-IDS-2017 dataset in $DatasetDir"
$flows = Join-Path $DatasetDir 'GeneratedLabelledFlows\TrafficLabelling_'
$pcapDir = Join-Path $DatasetDir 'PCAPs'
$flowsForModel = Join-Path $PSScriptRoot 'data\CIC-IDS-2017'
New-Item -ItemType Directory -Force -Path $flows, $pcapDir, $flowsForModel | Out-Null
if (-not (Get-ChildItem $flows -Filter *.csv)) {
  Fetch "$DatasetUrl/CSVs/GeneratedLabelledFlows.zip" (Join-Path $DatasetDir 'GeneratedLabelledFlows.zip')
  UnzipCsvs (Join-Path $DatasetDir 'GeneratedLabelledFlows.zip') $flows
}
Note "$((Get-ChildItem $flows -Filter *.csv).Count) labelled flow files (for the labelling of the alerts)"
if (-not (Get-ChildItem $flowsForModel -Filter *.csv)) {
  Fetch "$DatasetUrl/CSVs/MachineLearningCSV.zip" (Join-Path $DatasetDir 'MachineLearningCSV.zip')
  UnzipCsvs (Join-Path $DatasetDir 'MachineLearningCSV.zip') $flowsForModel
}
Note "$((Get-ChildItem $flowsForModel -Filter *.csv).Count) flow files in data\CIC-IDS-2017 (for the flow classifier)"
if (-not $WithoutPcaps) {
  Note 'the five captures take about 52 GB; a download that stops resumes on the next run'
  foreach ($name in $Pcaps) { Fetch "$DatasetUrl/PCAPs/$name" (Join-Path $pcapDir $name) }
} else {
  Note 'captures not downloaded (-WithoutPcaps)'
}

# ---- The settings of this machine

Step 'Settings (.env)'
if (Test-Path '.env') {
  Note '.env kept as it is'
} else {
  $ollamaUrl = if ($OllamaInDocker) { 'http://ollama:11434/v1' } else { 'http://host.docker.internal:11434/v1' }
  @"
# Written by setup.ps1 on $(Get-Date -Format yyyy-MM-dd). Every setting is described in Doc/assistant.md; the Settings
# page of the dashboard changes the models without a restart.
CIC_DIR=$DatasetDir
LLM_PROVIDER=ollama
LLM_TIER2_MODEL=$Model
LLM_TIER3_MODEL=$Model
OLLAMA_URL=$ollamaUrl
"@ | Set-Content '.env' -Encoding utf8
  Note '.env written'
}

# ---- The local language model

if (-not $WithoutModel -and -not $OllamaInDocker) {
  Step "Ollama and the model $Model"
  $ollama = (Get-Command ollama -ErrorAction SilentlyContinue).Source
  if (-not $ollama) {
    Note 'installing Ollama with winget'
    winget install --id Ollama.Ollama -e --accept-package-agreements --accept-source-agreements
    $ollama = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
    if (-not (Test-Path $ollama)) { $ollama = (Get-Command ollama -ErrorAction SilentlyContinue).Source }
    if (-not $ollama) { throw 'Ollama is installed but not found: open a new terminal and run this script again' }
  }
  if (-not (Answers 'http://localhost:11434/api/tags')) {
    Note 'starting Ollama'
    Start-Process $ollama -ArgumentList 'serve' -WindowStyle Hidden
    for ($i = 0; $i -lt 30 -and -not (Answers 'http://localhost:11434/api/tags'); $i++) { Start-Sleep 2 }
  }
  & $ollama pull $Model
}

# ---- The containers

if ($NoStart) { Step 'Done (not started: -NoStart)'; exit 0 }
Step 'Starting the containers (the first build takes a few minutes)'
$profiles = @('--profile', 'siem')
if ($OllamaInDocker) { $profiles += @('--profile', 'ollama') }
docker compose @profiles up -d --build
if ($LASTEXITCODE -ne 0) { throw 'docker compose up failed' }
if (-not $WithoutModel -and $OllamaInDocker) { docker compose exec ollama ollama pull $Model }
Note 'waiting for the API'
for ($i = 0; $i -lt 100 -and -not (Answers 'http://localhost:8000/api/health'); $i++) { Start-Sleep 3 }

# ---- The alerts of the sensor, the labelled alerts, the classifier

Step 'Alerts of the sensor (Suricata)'
$days = (Get-ChildItem 'data\suricata' -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path (Join-Path $_.FullName 'done') }).Count
if ($days -ge 5) {
  Note 'the five days are read'
} elseif (Get-ChildItem $pcapDir -Filter *.pcap -ErrorAction SilentlyContinue) {
  Note 'Suricata reads the captures: about five minutes per day of traffic'
  docker compose run --rm suricata
} else {
  Note 'no capture here: skipped (run the script without -WithoutPcaps to download them)'
}

Step 'Classifier of the triage'
if (-not (Test-Path 'data\alerts_training.sqlite')) {
  if (Get-ChildItem 'data\suricata' -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path (Join-Path $_.FullName 'done') }) {
    Note 'labelling the alerts of the sensor with the flows of the dataset'
    docker compose run --rm api python -m ml.triage.label_alerts
  } else {
    Note 'no alert of the sensor yet: labelling skipped'
  }
}
if (-not (Test-Path 'models\alert_triage.joblib') -and (Test-Path 'data\alerts_training.sqlite')) {
  Note 'training the classifier'
  docker compose run --rm api python -m ml.triage.train_alert_triage
}

Step 'Done'
Note 'dashboard  http://localhost:5173'
Note 'API        http://localhost:8000/api/health'
Note 'Wazuh      https://localhost:5601 (admin / SecretPassword)'
Note 'The Settings page of the dashboard (the gear at the bottom of the menu) checks each piece and holds the models.'
Start-Process 'http://localhost:5173'
