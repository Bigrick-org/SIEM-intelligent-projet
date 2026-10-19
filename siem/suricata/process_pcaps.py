"""Run Suricata on the CIC-IDS-2017 captures and keep its alerts, one folder per day.

Runs inside the Suricata container (see compose.yaml and Doc/flux-alertes.md):

    docker compose run --rm suricata

For each capture in /pcaps, Suricata writes /out/<capture name>/eve.json, one alert per line.
A day already processed is skipped, so a capture added later (or a run that stopped halfway)
only costs the missing days. FORCE=1 processes every day again.
"""

import os
import subprocess
import sys
import time
from pathlib import Path

import yaml

PCAP_DIR = Path("/pcaps")
OUT_DIR = Path("/out")
DEFAULT_CONFIG = Path("/etc/suricata/suricata.yaml")
CONFIG = Path("/tmp/suricata.yaml")
RULES = Path("/var/lib/suricata/rules/suricata.rules")
DISABLE_CONF = Path(__file__).parent / "disable.conf"

# The network of the CIC-IDS-2017 victims. The attacks come from outside it, through the firewall (172.16.0.1).
# The default HOME_NET of Suricata also contains 172.16.0.0/12, which would make the attacker a local host.
HOME_NET = "[192.168.10.0/24]"


def write_config():
    """
    Write the configuration used for the captures: the default one of the image, with the network of the
    data set, larger memory limits (a whole day is read at once), and only the alerts in eve.json
    """
    config = yaml.safe_load(DEFAULT_CONFIG.read_text())
    config["vars"]["address-groups"]["HOME_NET"] = HOME_NET
    config["vars"]["address-groups"]["EXTERNAL_NET"] = "!$HOME_NET"

    config["flow"]["memcap"] = "1gb"
    config["stream"]["memcap"] = "1gb"
    config["stream"]["reassembly"]["memcap"] = "2gb"

    outputs = []
    for output in config["outputs"]:
        name = next(iter(output))
        if name == "eve-log":
            # Written in blocks: one write per alert is slow in a folder of the host
            output[name]["buffer-size"] = "1mb"
            output[name]["types"] = [{
                "alert": {
                    "payload": False,
                    "packet": False,
                    "tagged-packets": False,
                    # The application layer (http, tls, dns...), the counters of the flow, and the metadata of
                    # the rule (for ET Open: its severity, the target of the attack...)
                    "metadata": {"app-layer": True, "flow": True, "rule": {"metadata": True, "raw": False}},
                },
            }]
        elif name == "fast":
            output[name]["enabled"] = False
        outputs.append(output)
    config["outputs"] = outputs

    CONFIG.write_text("%YAML 1.1\n---\n" + yaml.safe_dump(config, sort_keys=False))


def update_rules():
    """
    Build the rule file from the ET Open rules and the rules of Suricata, without those of disable.conf.
    The ET Open rules are downloaded once and stay in the suricata-rules volume; UPDATE_RULES=1 downloads them again.
    """
    # No running Suricata to reload, and no test: the run of each capture loads the rules anyway
    command = ["suricata-update", "--no-test", "--no-reload", "--disable-conf", str(DISABLE_CONF)]
    if RULES.exists() and os.environ.get("UPDATE_RULES") != "1":
        command.append("--offline")
    subprocess.run(command, check=True)


def process(pcap):
    out = OUT_DIR / pcap.stem
    done = out / "done"
    if done.exists() and os.environ.get("FORCE") != "1":
        print(f"{pcap.name}: already processed, skipped")
        return
    # A capture changed in the last two minutes is probably still being downloaded
    if time.time() - pcap.stat().st_mtime < 120:
        print(f"{pcap.name}: still being written, skipped (run again once it is complete)")
        return
    out.mkdir(parents=True, exist_ok=True)
    for old in out.iterdir():
        old.unlink()
    print(f"{pcap.name}: processing...", flush=True)
    # -k none: the captures were made on hosts that let the network card compute the checksums,
    # so many packets have a wrong one. Checked, they would be dropped and their attacks missed.
    run = subprocess.run(
        ["suricata", "-c", str(CONFIG), "-r", str(pcap), "-k", "none", "-l", str(out), "--runmode", "autofp"],
        stderr=subprocess.PIPE, text=True,
    )
    sys.stderr.write(run.stderr)
    # Suricata ends normally even when it could not read the end of the capture (a truncated file)
    if run.returncode != 0 or "error reading dump file" in run.stderr:
        print(f"{pcap.name}: FAILED, the day is not marked as processed", flush=True)
        return
    alerts = sum(1 for _ in (out / "eve.json").open())
    done.write_text(f"{alerts}\n")
    print(f"{pcap.name}: {alerts} alerts", flush=True)


def main():
    pcaps = sorted(PCAP_DIR.glob("*.pcap"))
    if not pcaps:
        sys.exit(f"No capture in {PCAP_DIR}: check CIC_DIR (see Doc/flux-alertes.md)")
    update_rules()
    write_config()
    for pcap in pcaps:
        process(pcap)


if __name__ == "__main__":
    main()
