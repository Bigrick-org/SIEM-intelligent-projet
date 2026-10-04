'''
Reference : Attack Detection with CIC-IDS-2017
            https://www.kaggle.com/code/piyush295/attack-detection-with-cic-ids-2017

''' 

import sqlite3
from pathlib import Path

import pandas as pd
import numpy as np
import time

BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR / "data" / "CIC-IDS-2017"
DB_PATH = BASE_DIR / "data" / "cic_ids_2017.sqlite"
CSV_PATH = BASE_DIR / "data" / "cic_ids_2017_nettoye.csv"
TABLE_NAME = "logs"

# The 13 columns the feature-relevance note says to drop.
# See Doc/CIC-IDS-2017-pertinence-colonnes.md.
IRRELEVANT_COLUMNS = [
    "Bwd PSH Flags",
    "Bwd URG Flags",
    "Fwd Avg Bytes/Bulk",
    "Fwd Avg Packets/Bulk",
    "Fwd Avg Bulk Rate",
    "Bwd Avg Bytes/Bulk",
    "Bwd Avg Packets/Bulk",
    "Bwd Avg Bulk Rate",
    "Fwd Header Length.1",
    "Subflow Fwd Packets",
    "Subflow Bwd Packets",
    "Subflow Fwd Bytes",
    "Avg Fwd Segment Size",
]

def find_files(data_dir):
    return sorted(data_dir.glob("*.csv"))

def drop_irrelevant_columns(df):
    """
    Drop irrelavant columns if they exist
    """
    present = [column for column in IRRELEVANT_COLUMNS if column in df.columns]
    return df.drop(columns=present)

def save_to_sqlite(df, db_path=DB_PATH, table_name=TABLE_NAME):
    """
    Save the DataFrame to a SQLite database
    """
    db_path = Path(db_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(db_path) as connection:
        df.to_sql(
            table_name,
            connection,
            if_exists="replace",
            index=False,
            chunksize=50_000,
        )
    print(f"Saved {len(df)} rows to {db_path} table {table_name}")

def save_to_csv(df, csv_path=CSV_PATH):
    """
    Save the DataFrame to a CSV file
    """
    csv_path = Path(csv_path)
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(csv_path, index=False)
    print(f"Saved {len(df)} rows to {csv_path}")

def read_all_csv(data_dir=DATA_DIR):
    files = find_files(DATA_DIR)
    if not files:
        raise FileNotFoundError(f"No CSV files in {data_dir}")

    frames = []
    for file in files:
        data = pd.read_csv(file, low_memory=False)
        data.columns = data.columns.str.strip()
        frames.append(data)
    # Assemble all the frames into a single DataFrame
    df = pd.concat(frames, ignore_index=True)

    # 0: no inf, -inf, or NaN in the row. 1: at least one cell has one of those.
    # Checked before columns are dropped, so a bad value in a dropped column still counts.
    '''
    numeric = df.select_dtypes(include="number")
    invalid = np.zeros(len(df), dtype=bool)
    if not numeric.empty:
        values = numeric.to_numpy(dtype=np.float64, na_value=np.nan)
        invalid |= ~np.isfinite(values).all(axis=1)
    other = df.select_dtypes(exclude="number")
    if not other.empty:
        invalid |= other.isna().any(axis=1).to_numpy()
    df["has_invalid"] = invalid.astype(np.int8)
    print(f"Number of invalid rows: {(df['has_invalid'] == 1).sum()}")

    # SQLite cannot store infinity. Replace it with missing after the tag is set.
    df = df.replace([np.inf, -np.inf], np.nan)
    '''
    # Replace infinity and NaN with NaN and drop rows with NaN
    df = df.replace([np.inf, -np.inf], np.nan).dropna()

    # Take column Label which indicates the class, convert each value to text and
    # remove spaces at the beginning and end of each text. Leave a missing label missing.
    labels = df["Label"]
    df["Label"] = labels.astype(str).str.strip().where(labels.notna(), labels)
    df = drop_irrelevant_columns(df)

    total = len(df)
    print("\nAttack types present:")
    for attack, nb in df["Label"].value_counts().items():
        percentage = (nb / total) * 100
        print(f"{attack}: {nb} on {total} ({percentage:.2f} %)")
    
    return df

if __name__ == "__main__":
    print("Reading CSV files...")
    df = read_all_csv()
    print(f"{len(df)} rows, {len(df.columns)} columns")
    print("Saving to SQLite database...")
    start = time.time()
    save_to_sqlite(df)
    fin = time.time()
    print(f"SQLite database saved in {(fin - start):.1f} seconds")
    print("Saving to CSV...")
    start = time.time()
    save_to_csv(df)
    fin = time.time()
    print(f"CSV file saved in {(fin - start):.1f} seconds")
    print("Done!")
