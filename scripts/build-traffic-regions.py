"""Reduce DB-IP City Lite to country and US state boundaries for the edge function.

Source: https://db-ip.com/db/download/ip-to-city-lite (CC BY 4.0)
Run with python3 scripts/build-traffic-regions.py dbip-city-lite.mmdb
Requires maxminddb. The initial December 2026 data was packaged by dbip-city-lite@1.0.20.
"""
import gzip
import json
from pathlib import Path
import sys
import maxminddb

out = Path(__file__).resolve().parents[1] / 'supabase/functions/traffic-region'
states = json.loads((out / 'states.json').read_text())
codes = {name: 'US-' + code for code, name in states.items()}
codes['Washington, D.C.'] = 'US-DC'
labels = {'': 0}
tables = {4: bytearray(), 6: bytearray()}
previous = {4: (0, ''), 6: (0, '')}


def boundary(version, start, label):
    index = labels.setdefault(label, len(labels))
    tables[version].extend(start.to_bytes(4 if version == 4 else 16, 'big'))
    tables[version].extend(index.to_bytes(2, 'big'))


with maxminddb.open_database(sys.argv[1]) as db:
    for network, record in db:
        label = record.get('country', {}).get('iso_code', '')
        if label == 'US':
            divisions = record.get('subdivisions')
            label = codes.get(divisions[0]['names']['en'], 'US') if divisions else 'US'
        version = network.version
        start = int(network.network_address)
        end, last = previous[version]
        assert start >= end
        if start > end and last:
            boundary(version, end, '')
            last = ''
        if label != last:
            boundary(version, start, label)
        previous[version] = (int(network.broadcast_address) + 1, label)

for version, table in tables.items():
    end, last = previous[version]
    if last and end < 1 << (32 if version == 4 else 128):
        boundary(version, end, '')
    print(version, len(table))
    (out / f'v{version}.gz').write_bytes(gzip.compress(table, compresslevel=6, mtime=0))
(out / 'regions.json').write_text(json.dumps(list(labels)) + '\n')
