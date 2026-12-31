#!/usr/bin/env python3
"""Écrit la liste des versions des cartes NOROHE publiées : python3 tools/cartes/versions.py sortie.json
Seuls les en-têtes et la table metadata sont lus (requêtes partielles). À relancer après chaque publication de carte."""
import json, re, struct, subprocess, sys, datetime

DEPOT = 'rochlaurentprive-bit/NOROHE'
BASE = 'https://github.com/%s/releases/download/cartes-monde/' % DEPOT

def lire(url, o, n):
    r = subprocess.run(['curl', '-sfL', '--retry', '3', '-r', '%d-%d' % (o, o + n - 1), url], capture_output=True, check=True)
    assert len(r.stdout) <= n, 'requête partielle ignorée'
    return r.stdout

def varint(b, i):
    v = 0
    for k in range(9):
        c = b[i]; i += 1
        if k == 8: return (v << 8) | c, i
        v = (v << 7) | (c & 127)
        if c < 128: return v, i

def metadata(url, depart):
    """Lit la table metadata d'une base SQLite placée à l'octet « depart » du fichier."""
    tete = lire(url, depart, 100); assert tete[:15] == b'SQLite format 3'
    taille = struct.unpack('>H', tete[16:18])[0]; taille = 65536 if taille == 1 else taille
    utile = taille - tete[20]
    page = lambda n: lire(url, depart + (n - 1) * taille, taille)
    def lignes(n):
        p = page(n); h = 100 if n == 1 else 0; t = p[h]; nb = struct.unpack('>H', p[h + 3:h + 5])[0]
        debut = h + (12 if t == 5 else 8)
        for k in range(nb):
            c = struct.unpack('>H', p[debut + 2 * k:debut + 2 * k + 2])[0]
            if t == 5: yield from lignes(struct.unpack('>I', p[c:c + 4])[0]); continue
            assert t == 13, 'page inattendue'
            long, c = varint(p, c); _, c = varint(p, c)
            local = long
            if long > utile - 35:
                m = (utile - 12) * 32 // 255 - 23; local = m + (long - m) % (utile - 4); local = local if local <= utile - 35 else m
            d = p[c:c + local]
            if local < long:
                suite = struct.unpack('>I', p[c + local:c + local + 4])[0]
                while suite and len(d) < long:
                    q = page(suite); suite = struct.unpack('>I', q[:4])[0]; d += q[4:4 + min(utile - 4, long - len(d))]
            hl, i = varint(d, 0); types = []
            while i < hl: s, i = varint(d, i); types.append(s)
            v, i = [], hl
            for s in types:
                n_ = {0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 8, 7: 8, 8: 0, 9: 0}.get(s, (s - 12) // 2); x = d[i:i + n_]; i += n_
                v.append(x.decode('utf-8', 'replace') if s >= 13 and s % 2 else int.from_bytes(x, 'big') if 1 <= s <= 6 else 1 if s == 9 else 0 if s == 8 else None)
            yield v
        if t == 5: yield from lignes(struct.unpack('>I', p[h + 8:h + 12])[0])
    racine = next(r[3] for r in lignes(1) if r[0] == 'table' and r[1] == 'metadata')
    return {r[0]: r[1] for r in lignes(racine)}

def version(url):
    debut = lire(url, 0, 12)
    if debut[:8] != b'NOROHEPK': bases = [0]
    else:
        n = struct.unpack('<I', debut[8:12])[0]; bases = [12 + n + e['o'] for e in json.loads(lire(url, 12, n))]
    v, d = 0, ''
    for b in bases:
        m = metadata(url, b); x = int(m.get('carte_version') or 0)
        if x >= v: v, d = x, m.get('carte_date') or d
    return v, d

def main(sortie):
    r = subprocess.run(['gh', 'api', 'repos/%s/releases/tags/cartes-monde' % DEPOT, '--jq', '.assets[]|[.name,.size]|@tsv'], capture_output=True, text=True, check=True)
    zones = {}
    for ligne in r.stdout.splitlines():
        nom, taille = ligne.split('\t'); m = re.fullmatch(r'([a-z0-9-]+)_standard\.norohe\.mbtiles', nom)
        if not m: continue
        v, d = version(BASE + nom)
        if v: zones[m.group(1)] = [v, d, round(int(taille) / 1e6, 1)]
        print(nom, v, d, file=sys.stderr)
    with open(sortie, 'w') as f:
        json.dump({'v': 1, 'fait': datetime.date.today().isoformat(), 'zones': dict(sorted(zones.items()))}, f, separators=(',', ':'))
    print(len(zones), 'zones', file=sys.stderr)

if __name__ == '__main__': main(sys.argv[1])
