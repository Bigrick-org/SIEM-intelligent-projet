"""Find constant and duplicate columns in the CIC-IDS-2017 CSV files.

The numbers in Doc/CIC-IDS-2017-pertinence-colonnes.md come from this script.
It reads every CSV in data/CIC-IDS-2017, replaces infinity with a missing
value, then reports:

- how many distinct values each low distinct values column has
- how many rows differ inside pairs of columns that look redundant
"""

from pathlib import Path

import numpy as np
import pandas as pd

DATA_DIR = Path("data") / "CIC-IDS-2017"

# Columns compared because the feature list describes them as the same quantity (see Doc/CIC-IDS-2017-definition-colonnes.md)
EQUAL_PAIRS = [
    ("Fwd Header Length", "Fwd Header Length.1"),
    ("Subflow Fwd Packets", "Total Fwd Packets"),
    ("Subflow Bwd Packets", "Total Backward Packets"),
    ("Subflow Fwd Bytes", "Total Length of Fwd Packets"),
    ("Subflow Bwd Bytes", "Total Length of Bwd Packets"),
    ("Avg Fwd Segment Size", "Fwd Packet Length Mean"),
    ("Avg Bwd Segment Size", "Bwd Packet Length Mean"),
]


def main():
    files = sorted(DATA_DIR.glob("*.csv"))
    if not files:
        raise FileNotFoundError(f"No CSV files in {DATA_DIR}")

    distinct_counts = None
    mismatches = {pair: 0 for pair in EQUAL_PAIRS}
    total_rows = 0

    for path in files:
        data = pd.read_csv(path, low_memory=False)
        
        # Get rid of leading and trailing spaces in column names
        data.columns = data.columns.str.strip()
        
        # Replace infinity with a nan
        data = data.replace([np.inf, -np.inf], np.nan)
        # Count the number of distinct values in each column, ignoring NaN values
        counts = data.nunique(dropna=True)
        if distinct_counts is None:
            distinct_counts = counts
        else:
            # Concatenate the counts and take the maximum of each column
            distinct_counts = pd.concat([distinct_counts, counts], axis=1).max(axis=1)

        # Count the total number of rows
        total_rows += len(data)
        # Count the number of rows where the two columns are not equal
        for left, right in EQUAL_PAIRS:
            if left in data.columns and right in data.columns:
                mismatches[(left, right)] += int((data[left] != data[right]).sum())

        print(f"{path.name}  rows {len(data)}", flush=True)

    print("\nColumns with 3 or fewer distinct values")
    for name, count in distinct_counts.sort_values().items():
        if count <= 3 and name != "Label":
            print(f"{int(count):6}  {name}")

    print("\nPair mismatches")
    for (left, right), count in mismatches.items():
        print(f"{count:8} mismatches / {total_rows}  {left} vs {right}")


if __name__ == "__main__":
    main()
