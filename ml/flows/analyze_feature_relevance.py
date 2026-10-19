"""Find constant and duplicate columns in the CIC-IDS-2017 CSV files.

The numbers in Doc/CIC-IDS-2017-pertinence-colonnes.md come from this script.
It reads every CSV in data/CIC-IDS-2017, removes the rows that contain
infinity or a missing value (same rule as build_dataset.py), then reports:

- how many rows each file has before and after that removal
- how many distinct values each low distinct values column has
- how many rows differ inside pairs of columns that look redundant
- how many rows differ between a column and the square of another column
"""

import numpy as np
import pandas as pd

from ml.flows.build_dataset import DATA_DIR, drop_invalid_rows, find_files, read_raw_csv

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

# Columns compared because the first one should be the square of the second one
SQUARE_PAIRS = [
    ("Packet Length Variance", "Packet Length Std"),
]


def main():
    files = find_files(DATA_DIR)
    if not files:
        raise FileNotFoundError(f"No CSV files in {DATA_DIR}")

    distinct_counts = None
    mismatches = {pair: 0 for pair in EQUAL_PAIRS}
    square_mismatches = {pair: 0 for pair in SQUARE_PAIRS}
    total_raw_rows = 0
    total_rows = 0

    for path in files:
        data = read_raw_csv(path)
        raw_rows = len(data)
        data = drop_invalid_rows(data)

        # Count the number of distinct values in each column
        counts = data.nunique()
        if distinct_counts is None:
            distinct_counts = counts
        else:
            # Concatenate the counts and take the maximum of each column
            distinct_counts = pd.concat([distinct_counts, counts], axis=1).max(axis=1)

        # Count the total number of rows
        total_raw_rows += raw_rows
        total_rows += len(data)
        # Count the number of rows where the two columns are not equal
        for left, right in EQUAL_PAIRS:
            if left in data.columns and right in data.columns:
                mismatches[(left, right)] += int((data[left] != data[right]).sum())
        # Count the number of rows where the first column is not the square of the second one.
        # The values are rounded in the CSV, so the comparison allows a small relative gap.
        for squared, base in SQUARE_PAIRS:
            if squared in data.columns and base in data.columns:
                close = np.isclose(data[squared], data[base] ** 2, rtol=1e-4, atol=1e-4)
                square_mismatches[(squared, base)] += int((~close).sum())

        print(f"{path.name}  raw rows {raw_rows}  rows kept {len(data)}", flush=True)

    print(f"\nTotal  raw rows {total_raw_rows}  rows kept {total_rows}")

    print("\nColumns with 3 or fewer distinct values")
    for name, count in distinct_counts.sort_values().items():
        if count <= 3 and name != "Label":
            print(f"{int(count):6}  {name}")

    print("\nPair mismatches")
    for (left, right), count in mismatches.items():
        print(f"{count:8} mismatches / {total_rows}  {left} vs {right}")

    print("\nSquare mismatches")
    for (squared, base), count in square_mismatches.items():
        print(f"{count:8} mismatches / {total_rows}  {squared} vs {base} squared")


if __name__ == "__main__":
    main()
