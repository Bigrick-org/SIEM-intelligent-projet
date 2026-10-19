"""Turn a Suricata alert into the numbers the triage model reads.

The same code serves the training (alerts read from the files Suricata writes, see ml/triage/label_alerts.py) and the
stream (alerts read from the SIEM, see backend/stream.py), so the model sees the same numbers in both.

Wazuh keeps the fields of a Suricata alert under "data", but writes numbers as text and lists as
comma-separated text: read_alert() accepts both forms.

The addresses are not given to the model. In CIC-IDS-2017 every attack comes from the same few machines,
so a model that saw them would learn those machines rather than what the alerts say.
"""

import ipaddress
import zlib
from collections import Counter, deque
from dataclasses import dataclass
from datetime import datetime, timedelta

# The network of the company that runs the SIEM (the victims of CIC-IDS-2017).
# The same value is given to Suricata (siem/suricata/process_pcaps.py).
HOME_NET = ipaddress.ip_network("192.168.10.0/24")

# How far back the context of an alert looks: what else the same machine did just before
CONTEXT_WINDOW = timedelta(seconds=60)
# When the time of the traffic goes back by more than this, the capture started again (a replay starting over): the
# context starts empty. The same as PASS_BACK in backend/incidents.py. An alert that goes back less arrived late
# (250 times, 1 to 10 minutes late, in a million replayed alerts): it is counted with the others.
CAPTURE_RESTART = timedelta(hours=1)

PROTOCOLS = {"TCP": 6, "UDP": 17, "ICMP": 1, "IPV6-ICMP": 58}

# Severity given by the authors of the rule (ET Open), from the least to the most severe
SIGNATURE_SEVERITIES = {"": 0, "Informational": 1, "Minor": 2, "Major": 3, "Critical": 4}

# The columns the model reads, in this order
FEATURES = [
    "signature_id",
    "signature_family",
    "category",
    "rule_severity",
    "signature_severity",
    "protocol",
    "app_protocol",
    "dest_port",
    "src_internal",
    "dest_internal",
    "pkts_toserver",
    "pkts_toclient",
    "bytes_toserver",
    "bytes_toclient",
    "flow_age",
    "src_alerts",
    "src_signatures",
    "src_dest_ports",
    "pair_alerts",
    "signature_alerts",
]
# The features that are codes of names (signature_family, category and app_protocol are the CRC32 of the text, see
# code()): the model reads them as categories, never as quantities
CATEGORICAL_FEATURES = ["signature_id", "signature_family", "category", "protocol", "app_protocol"]


@dataclass(frozen=True)
class SuricataAlert:
    """What the triage needs from one Suricata alert. The fields without a packet address are None or 0."""
    timestamp: datetime
    signature_id: int
    signature: str
    category: str
    rule_severity: int
    signature_severity: str
    src_ip: str | None
    src_port: int
    dest_ip: str | None
    dest_port: int
    protocol: str
    app_protocol: str
    pkts_toserver: int
    pkts_toclient: int
    bytes_toserver: int
    bytes_toclient: int
    flow_start: datetime | None
    flow_id: str


def _number(value):
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return 0


def _first(value):
    """A list kept as a list by Suricata, or turned into comma-separated text by Wazuh: its first element"""
    if isinstance(value, list):
        return str(value[0]) if value else ""
    return str(value or "").split(",")[0].strip()


def _time(value):
    # Suricata writes 2017-07-07T12:03:43.725485+0000
    return datetime.strptime(value, "%Y-%m-%dT%H:%M:%S.%f%z") if value else None


def read_alert(record):
    """
    Read one alert written by Suricata (one line of eve.json, or the "data" field of a Wazuh alert).
    Return None for an event that is not an alert.
    """
    if record.get("event_type") != "alert" or "alert" not in record:
        return None
    alert = record["alert"]
    flow = record.get("flow") or {}
    return SuricataAlert(
        timestamp=_time(record["timestamp"]),
        signature_id=_number(alert.get("signature_id")),
        signature=str(alert.get("signature", "")),
        category=str(alert.get("category", "")),
        rule_severity=_number(alert.get("severity")),
        signature_severity=_first((alert.get("metadata") or {}).get("signature_severity")),
        src_ip=record.get("src_ip"),
        src_port=_number(record.get("src_port")),
        dest_ip=record.get("dest_ip"),
        dest_port=_number(record.get("dest_port")),
        protocol=str(record.get("proto", "")).upper(),
        app_protocol=str(record.get("app_proto", "")),
        pkts_toserver=_number(flow.get("pkts_toserver")),
        pkts_toclient=_number(flow.get("pkts_toclient")),
        bytes_toserver=_number(flow.get("bytes_toserver")),
        bytes_toclient=_number(flow.get("bytes_toclient")),
        flow_start=_time(flow.get("start")),
        flow_id=str(record.get("flow_id", "")),
    )


def signature_family(signature):
    """The first two words of the signature: "ET SCAN", "SURICATA STREAM"..."""
    return " ".join(signature.split()[:2])


def code(text):
    """A number for a text, the same on every machine and in every run (unlike hash())"""
    return zlib.crc32(text.encode("utf-8"))


def internal(ip):
    try:
        return int(ipaddress.ip_address(ip) in HOME_NET)
    except ValueError:
        return 0


class AlertContext:
    """
    What happened just before an alert: how many alerts the same source raised in the last minute, how many
    different signatures and destination ports, and so on. An analyst looks at the same things.
    The alerts must be given in the order of their timestamps.
    """

    def __init__(self, window=CONTEXT_WINDOW):
        self.window = window
        self.clear()

    def clear(self):
        """Forget every alert: the window starts empty"""
        # The alerts of the window, oldest first, with the keys they were counted under
        self.recent = deque()
        # One counter per key: (what is counted, value) -> number of alerts in the window
        self.counts = Counter()
        # Per source: the signatures and destination ports seen in the window, with their number of alerts
        self.signatures_by_src = {}
        self.ports_by_src = {}

    @staticmethod
    def _remove(counter, key):
        counter[key] -= 1
        if counter[key] == 0:
            del counter[key]

    def _forget_before(self, moment):
        while self.recent and self.recent[0][0] < moment:
            _, src, keys, signature, port = self.recent.popleft()
            for key in keys:
                self._remove(self.counts, key)
            self._remove(self.signatures_by_src[src], signature)
            self._remove(self.ports_by_src[src], port)
            if not self.signatures_by_src[src]:
                del self.signatures_by_src[src], self.ports_by_src[src]

    def observe(self, alert):
        """Add the alert to the context and return the context it was raised in, itself included"""
        # The capture started again: the alerts held are of another moment. Kept, they would never be forgotten, the
        # oldest of them being newer than every alert to come, and the counts of a source would add up over the whole
        # pass: every busy machine would look like a burst, and the model would read those counts too.
        if self.recent and alert.timestamp < self.recent[-1][0] - CAPTURE_RESTART:
            self.clear()
        self._forget_before(alert.timestamp - self.window)
        src = alert.src_ip or ""
        keys = (("src", src), ("pair", src, alert.dest_ip or ""), ("signature", alert.signature_id))
        self.recent.append((alert.timestamp, src, keys, alert.signature_id, alert.dest_port))
        self.counts.update(keys)
        self.signatures_by_src.setdefault(src, Counter())[alert.signature_id] += 1
        self.ports_by_src.setdefault(src, Counter())[alert.dest_port] += 1
        return {
            "src_alerts": self.counts[keys[0]],
            "src_signatures": len(self.signatures_by_src[src]),
            "src_dest_ports": len(self.ports_by_src[src]),
            "pair_alerts": self.counts[keys[1]],
            "signature_alerts": self.counts[keys[2]],
        }


def alert_features(alert, context):
    """The row the model reads for one alert, with the context returned by AlertContext.observe()"""
    flow_age = (alert.timestamp - alert.flow_start).total_seconds() if alert.flow_start else 0.0
    row = {
        "signature_id": alert.signature_id,
        "signature_family": code(signature_family(alert.signature)),
        "category": code(alert.category),
        "rule_severity": alert.rule_severity,
        "signature_severity": SIGNATURE_SEVERITIES.get(alert.signature_severity, 0),
        "protocol": PROTOCOLS.get(alert.protocol, 0),
        "app_protocol": code(alert.app_protocol),
        "dest_port": alert.dest_port,
        "src_internal": internal(alert.src_ip or ""),
        "dest_internal": internal(alert.dest_ip or ""),
        "pkts_toserver": alert.pkts_toserver,
        "pkts_toclient": alert.pkts_toclient,
        "bytes_toserver": alert.bytes_toserver,
        "bytes_toclient": alert.bytes_toclient,
        "flow_age": flow_age,
        **context,
    }
    return {name: row[name] for name in FEATURES}
