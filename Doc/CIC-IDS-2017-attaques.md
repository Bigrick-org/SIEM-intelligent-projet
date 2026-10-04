# Types d'attaques de CIC-IDS-2017

Les comptes ci-dessous suivent le retrait des valeurs invalides fait par `build_dataset.py`. Ce script lit chaque ligne des huit fichiers CSV de `data/CIC-IDS-2017` (2 830 743 lignes), puis retire les lignes qui contiennent une valeur infinie ou une valeur manquante. Ce retrait enlève 2 867 lignes. Le tableau compte les 2 827 876 lignes qui restent.

`build_dataset.py` retire ensuite les lignes en double. Les comptes du tableau datent d'avant ce retrait : ils sont donc plus élevés que ceux de la table `logs`. Le script affiche les comptes à jour à la fin de son exécution.

| Étiquette | Flux |
| --- | ---: |
| BENIGN | 2 271 320 |
| DoS Hulk | 230 124 |
| PortScan | 158 804 |
| DDoS | 128 025 |
| DoS GoldenEye | 10 293 |
| FTP-Patator | 7 935 |
| SSH-Patator | 5 897 |
| DoS slowloris | 5 796 |
| DoS Slowhttptest | 5 499 |
| Bot | 1 956 |
| Web Attack - Brute Force | 1 507 |
| Web Attack - XSS | 652 |
| Infiltration | 36 |
| Web Attack - Sql Injection | 21 |
| Heartbleed | 11 |

Période de capture : du lundi 3 juillet 2017 à 9 h au vendredi 7 juillet 2017 à 17 h. Le lundi ne contient que du trafic bénin. Les attaques ont lieu le mardi, le mercredi, le jeudi et le vendredi [1].

## Références

[1] Canadian Institute for Cybersecurity, University of New Brunswick. « Intrusion detection evaluation dataset (CIC-IDS2017). » https://www.unb.ca/cic/datasets/ids-2017.html.
