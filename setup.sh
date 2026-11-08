#!/usr/bin/env bash
# Sets up this machine and starts the intelligent SIEM harness: Docker, the CIC-IDS-2017 dataset, the alerts of the
# sensor, the SIEM and the replay, a local language model (Ollama), the classifier of the triage, then the dashboard.
# Run it again any time: a step already done is skipped. Linux and macOS; Windows has setup.ps1. See SETUP.md.
set -euo pipefail

cd "$(cd "$(dirname "$0")" && pwd)"
PROJECT="$PWD"
DATASET_DIR="${CIC_DIR:-$(dirname "$PROJECT")/CIC-IDS-2017}"
MODEL="qwen3.5:4b"
WITH_PCAPS=1
WITH_MODEL=1
OLLAMA_IN_DOCKER=0
START=1
# The dataset, as its authors serve it (https://www.unb.ca/cic/datasets/ids-2017.html)
DATASET_URL="http://205.174.165.80/CICDataset/CIC-IDS-2017/Dataset"
PCAPS=(Monday-WorkingHours.pcap Tuesday-WorkingHours.pcap Wednesday-workingHours.pcap Thursday-WorkingHours.pcap
       Friday-WorkingHours.pcap)

usage() {
  cat <<EOF
Usage: ./setup.sh [options]
  --dataset-dir=DIR   where the CIC-IDS-2017 dataset is, or goes (default: $DATASET_DIR)
  --without-pcaps     do not download the captures (about 52 GB): the sensor step is then skipped
  --without-model     do not install Ollama nor download a model
  --model=NAME        the Ollama model to download (default: $MODEL)
  --ollama-in-docker  run Ollama as a container of the project (needs the NVIDIA container toolkit) rather than
                      on this machine
  --no-start          prepare everything but do not start the containers
EOF
}

for arg in "$@"; do
  case "$arg" in
    --dataset-dir=*) DATASET_DIR="${arg#*=}" ;;
    --without-pcaps) WITH_PCAPS=0 ;;
    --without-model) WITH_MODEL=0 ;;
    --model=*) MODEL="${arg#*=}" ;;
    --ollama-in-docker) OLLAMA_IN_DOCKER=1 ;;
    --no-start) START=0 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown option: $arg"; usage; exit 2 ;;
  esac
done

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
note() { printf '   %s\n' "$*"; }
have() { command -v "$1" >/dev/null 2>&1; }
OS="$(uname -s)"

# A download that stopped resumes on the next run: the file keeps its .part name until it is whole
fetch() {
  local url="$1" file="$2"
  if [ -f "$file" ]; then note "$(basename "$file") is already here"; return 0; fi
  note "downloading $(basename "$file")"
  curl -fL --retry 5 --retry-delay 10 -C - -o "$file.part" "$url"
  mv "$file.part" "$file"
}

# Every CSV of an archive into a folder, whatever the folders inside the archive
unzip_csvs() {
  local archive="$1" target="$2" tmp
  tmp="$(mktemp -d)"
  if have unzip; then
    unzip -q -o "$archive" -d "$tmp"
  elif have python3; then
    python3 -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$archive" "$tmp"
  else
    echo "unzip or python3 is needed to extract $archive"; exit 1
  fi
  mkdir -p "$target"
  find "$tmp" -name '*.csv' -exec mv {} "$target/" \;
  rm -rf "$tmp"
}

# ---- Docker

step "Docker"
if ! have docker; then
  case "$OS" in
    Darwin)
      if have brew; then
        note "installing Docker Desktop with Homebrew"
        brew install --cask docker
      else
        echo "Docker Desktop is needed: install Homebrew (https://brew.sh) and run this script again, or install"
        echo "Docker Desktop from https://www.docker.com/products/docker-desktop/ and run this script again."
        exit 1
      fi ;;
    Linux)
      note "installing Docker Engine with the script of docker.com (asks for your password)"
      curl -fsSL https://get.docker.com | sudo sh
      sudo usermod -aG docker "$USER"
      note "$USER added to the docker group" ;;
    *) echo "unsupported system: $OS"; exit 1 ;;
  esac
fi
if ! docker info >/dev/null 2>&1; then
  case "$OS" in
    Darwin) note "starting Docker Desktop"; open -a Docker ;;
    Linux)
      if getent group docker | grep -qw "$USER" && ! id -nG | grep -qw docker; then
        # The group applies to new logins: the rest of this script runs in a shell that has it
        note "continuing in a shell of the docker group"
        exec sg docker -c "bash '$0' $(printf '%q ' "$@")"
      fi
      sudo systemctl start docker 2>/dev/null || true ;;
  esac
fi
for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 3; done
if ! docker info >/dev/null 2>&1; then
  echo "Docker does not answer. Start it (Docker Desktop, or 'sudo systemctl start docker') and run this script again."
  exit 1
fi
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is needed ('docker compose')."; exit 1; }
note "$(docker --version)"

# ---- The dataset

step "CIC-IDS-2017 dataset in $DATASET_DIR"
mkdir -p "$DATASET_DIR/PCAPs" "$DATASET_DIR/GeneratedLabelledFlows/TrafficLabelling_" "$PROJECT/data/CIC-IDS-2017"
if ! ls "$DATASET_DIR/GeneratedLabelledFlows/TrafficLabelling_"/*.csv >/dev/null 2>&1; then
  fetch "$DATASET_URL/CSVs/GeneratedLabelledFlows.zip" "$DATASET_DIR/GeneratedLabelledFlows.zip"
  unzip_csvs "$DATASET_DIR/GeneratedLabelledFlows.zip" "$DATASET_DIR/GeneratedLabelledFlows/TrafficLabelling_"
fi
note "$(ls "$DATASET_DIR/GeneratedLabelledFlows/TrafficLabelling_"/*.csv | wc -l | tr -d ' ') labelled flow files (for the labelling of the alerts)"
if ! ls "$PROJECT/data/CIC-IDS-2017"/*.csv >/dev/null 2>&1; then
  fetch "$DATASET_URL/CSVs/MachineLearningCSV.zip" "$DATASET_DIR/MachineLearningCSV.zip"
  unzip_csvs "$DATASET_DIR/MachineLearningCSV.zip" "$PROJECT/data/CIC-IDS-2017"
fi
note "$(ls "$PROJECT/data/CIC-IDS-2017"/*.csv | wc -l | tr -d ' ') flow files in data/CIC-IDS-2017 (for the flow classifier)"
if [ "$WITH_PCAPS" = 1 ]; then
  note "the five captures take about 52 GB; a download that stops resumes on the next run"
  for name in "${PCAPS[@]}"; do fetch "$DATASET_URL/PCAPs/$name" "$DATASET_DIR/PCAPs/$name"; done
else
  note "captures not downloaded (--without-pcaps)"
fi

# ---- The settings of this machine

step "Settings (.env)"
if [ -f .env ]; then
  note ".env kept as it is"
else
  OLLAMA_URL="http://host.docker.internal:11434/v1"
  [ "$OLLAMA_IN_DOCKER" = 1 ] && OLLAMA_URL="http://ollama:11434/v1"
  cat > .env <<EOF
# Written by setup.sh on $(date +%F). Every setting is described in Doc/assistant.md; the Settings page of the
# dashboard changes the models without a restart.
CIC_DIR=$DATASET_DIR
LLM_PROVIDER=ollama
LLM_TIER2_MODEL=$MODEL
LLM_TIER3_MODEL=$MODEL
OLLAMA_URL=$OLLAMA_URL
EOF
  note ".env written"
fi

# ---- The local language model

if [ "$WITH_MODEL" = 1 ] && [ "$OLLAMA_IN_DOCKER" = 0 ]; then
  step "Ollama and the model $MODEL"
  if ! have ollama; then
    case "$OS" in
      Darwin)
        if have brew; then brew install ollama; else
          echo "install Ollama from https://ollama.com/download and run this script again"; exit 1; fi ;;
      Linux)
        note "installing Ollama with the script of ollama.com (asks for your password)"
        curl -fsSL https://ollama.com/install.sh | sh ;;
    esac
  fi
  if [ "$OS" = Linux ] && have systemctl && [ -d /etc/systemd/system ]; then
    # The containers reach the machine through its bridge address: Ollama must listen on every address
    if ! grep -qs "OLLAMA_HOST" /etc/systemd/system/ollama.service.d/override.conf 2>/dev/null; then
      sudo mkdir -p /etc/systemd/system/ollama.service.d
      printf '[Service]\nEnvironment="OLLAMA_HOST=0.0.0.0:11434"\n' | sudo tee /etc/systemd/system/ollama.service.d/override.conf >/dev/null
      sudo systemctl daemon-reload
      sudo systemctl restart ollama 2>/dev/null || true
    fi
  fi
  if ! curl -fs http://localhost:11434/api/tags >/dev/null 2>&1; then
    note "starting Ollama"
    if [ "$OS" = Darwin ] && have brew; then brew services start ollama >/dev/null 2>&1 || (nohup ollama serve >/dev/null 2>&1 &)
    else (nohup ollama serve >/dev/null 2>&1 &); fi
    for _ in $(seq 1 30); do curl -fs http://localhost:11434/api/tags >/dev/null 2>&1 && break; sleep 2; done
  fi
  ollama pull "$MODEL"
fi

# ---- The containers

if [ "$START" = 0 ]; then
  step "Done (not started: --no-start)"
  exit 0
fi
step "Starting the containers (the first build takes a few minutes)"
PROFILES=(--profile siem)
[ "$OLLAMA_IN_DOCKER" = 1 ] && PROFILES+=(--profile ollama)
docker compose "${PROFILES[@]}" up -d --build
if [ "$WITH_MODEL" = 1 ] && [ "$OLLAMA_IN_DOCKER" = 1 ]; then
  docker compose exec ollama ollama pull "$MODEL"
fi
note "waiting for the API"
for _ in $(seq 1 100); do curl -fs http://localhost:8000/api/health >/dev/null 2>&1 && break; sleep 3; done

# ---- The alerts of the sensor, the labelled alerts, the classifier

step "Alerts of the sensor (Suricata)"
days="$(ls -d data/suricata/*/done 2>/dev/null | wc -l | tr -d ' ')"
if [ "$days" -ge 5 ]; then
  note "the five days are read"
elif ls "$DATASET_DIR/PCAPs"/*.pcap >/dev/null 2>&1; then
  note "Suricata reads the captures: about five minutes per day of traffic"
  docker compose run --rm suricata
else
  note "no capture here: skipped (run the script without --without-pcaps to download them)"
fi

step "Classifier of the triage"
if [ ! -f data/alerts_training.sqlite ]; then
  if ls data/suricata/*/done >/dev/null 2>&1; then
    note "labelling the alerts of the sensor with the flows of the dataset"
    docker compose run --rm api python -m ml.triage.label_alerts
  else
    note "no alert of the sensor yet: labelling skipped"
  fi
fi
if [ ! -f models/alert_triage.joblib ] && [ -f data/alerts_training.sqlite ]; then
  note "training the classifier"
  docker compose run --rm api python -m ml.triage.train_alert_triage
fi

step "Done"
note "dashboard  http://localhost:5173"
note "API        http://localhost:8000/api/health"
note "Wazuh      https://localhost:5601 (admin / SecretPassword)"
note "The Settings page of the dashboard (the gear at the bottom of the menu) checks each piece and holds the models."
case "$OS" in
  Darwin) open http://localhost:5173 ;;
  Linux) have xdg-open && xdg-open http://localhost:5173 >/dev/null 2>&1 || true ;;
esac
