#!/usr/bin/env python3
"""Liste des cartes NOROHE publiées, avec leur taille et leur empreinte SHA-256.

  empreintes.py <sortie.json>            fabrique la liste (à mettre en ligne : norohe.com/cartes-empreintes.json)
  empreintes.py --verifier <liste.json>  compare une liste à ce qui est publié ; sort en erreur s'il y a une différence

L'application refuse une carte absente de cette liste ou différente de ce qu'elle annonce. Après CHAQUE publication de carte :
refaire la liste, puis la mettre en ligne avec la page des cartes. GitHub calcule l'empreinte lui-même à la réception du fichier.
Accès : « gh » connecté, ou rien (dépôt public)."""
import json, subprocess, sys, time

DEPOT = 'rochlaurentprive-bit/Sailing-Live-Logbook'


def publiees():
    d = json.loads(subprocess.run(['gh', 'api', f'repos/{DEPOT}/releases/tags/cartes-monde'], capture_output=True, text=True, check=True).stdout)
    out, page = {}, 1
    while True:
        a = json.loads(subprocess.run(['gh', 'api', f"repos/{DEPOT}/releases/{d['id']}/assets?per_page=100&page={page}"], capture_output=True, text=True, check=True).stdout)
        for x in a:
            if not x['name'].endswith('.norohe.mbtiles') or '-essai_' in x['name']:
                continue
            g = x.get('digest') or ''
            if x['state'] != 'uploaded' or not g.startswith('sha256:') or len(g) != 71:
                sys.exit(f"empreinte absente pour {x['name']} : publication en cours ? Relancer plus tard.")
            out[x['name']] = [x['size'], g[7:]]
        if len(a) < 100:
            return dict(sorted(out.items()))
        page += 1


if len(sys.argv) == 3 and sys.argv[1] == '--verifier':
    a, b = json.load(open(sys.argv[2], encoding='utf-8'))['cartes'], publiees()
    diff = sorted(n for n in a.keys() | b.keys() if a.get(n) != b.get(n))
    print('\n'.join(f"DIFFÉRENTE : {n}" for n in diff) or f'{len(b)} cartes, tout correspond')
    sys.exit(1 if diff else 0)
if len(sys.argv) != 2:
    sys.exit(__doc__)
c = publiees()
with open(sys.argv[1], 'w', encoding='utf-8') as f:
    f.write('{"maj":"%s","cartes":{\n%s\n}}\n' % (time.strftime('%Y-%m-%dT%H:%MZ', time.gmtime()), ',\n'.join(f'{json.dumps(n)}:{json.dumps(v)}' for n, v in c.items())))
print(len(c), 'cartes')
