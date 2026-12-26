"""
Fabrique les dictionnaires du jeu (web/public/dict.<langue>.json).

- Mots : lemmes des dictionnaires Hunspell (paquets npm dictionary-fr, dictionary-en,
  dictionary-es), mêmes règles que dict.fr.json d'origine : minuscules seulement,
  lettres seulement, pas de « œ » ni « æ », chaque lettre = une touche A à Z,
  4 à 10 lettres après normalisation.
- Fréquence : chaque mot reçoit sa fréquence d'usage (échelle Zipf × 10, de 0 à 80)
  tirée de wordfreq (données CC BY-SA 4.0). Elle sert au niveau des mots
  (simples, standards, compliqués) et aux propositions.
- Français : les mots surtout employés en anglais (« snack », « week ») sont marqués
  pour l'option « 100 % français ».

Usage : python3 construire.py <dossier des paquets décompressés> <dossier de sortie>
"""
import json, sys, unicodedata, re
from pathlib import Path
from wordfreq import zipf_frequency

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
LANGUES = {
    'fr': ('dictionary-fr-3.0.0', 'Dictionnaire orthographique français Grammalecte 7.5 (paquet dictionary-fr 3.0.0)', 'MPL-2.0', 'https://grammalecte.net/'),
    'en': ('dictionary-en-4.0.0', 'English Hunspell dictionary, SCOWL / wooorm (paquet dictionary-en 4.0.0)', 'MIT et BSD', 'http://wordlist.aspell.net/'),
    'es': ('dictionary-es-4.0.0', 'Diccionario español RLA-ES (paquet dictionary-es 4.0.0)', 'GPL-3.0, LGPL-3.0 ou MPL-1.1', 'https://github.com/sbosio/rla-es'),
}
LOWER = re.compile(r'^[^\W\d_A-ZÀ-Þ]+$')

def norm(w: str) -> str:
    return ''.join(c for c in unicodedata.normalize('NFD', w) if unicodedata.category(c) != 'Mn').upper()

def jouable(w: str) -> bool:
    if re.search('[œæ]', w, re.I): return False
    return all(re.fullmatch('[A-Z]', norm(c)) for c in unicodedata.normalize('NFC', w))

def zipf10(w, lang): return round(zipf_frequency(w, lang) * 10)

# Graphies typiquement anglaises (w, k, ee, oo, sh, ck, gh, th, -ing, -y final après consonne).
ANGLAIS = re.compile(r'w|k|ee|oo|sh|ck|gh|th|ing$|[^aeiouy]y$|^y|ea[^u]|ea$|ow|ay$|ey$')
anglais = {l.split('/')[0].strip() for l in (SRC / 'dictionary-en-4.0.0' / 'package' / 'index.dic').read_text('utf-8').splitlines()[1:]}

for lang, (pkg, name, lic, url) in LANGUES.items():
    lines = (SRC / pkg / 'package' / 'index.dic').read_text('utf-8').splitlines()[1:]
    by = {}
    for line in lines:
        w = unicodedata.normalize('NFC', line.split('/')[0].strip())
        if not w or w != w.lower() or not w.isalpha() or not jouable(w): continue
        n = norm(w)
        if not 4 <= len(n) <= 10: continue
        by.setdefault(len(n), {})[w] = n
    out = {'format': 1, 'langue': lang, 'source': {'name': name, 'version': pkg.rsplit('-', 1)[-1], 'licence': lic, 'url': url},
           'frequences': {'name': 'wordfreq 3 (Robyn Speer)', 'licence': 'CC BY-SA 4.0', 'url': 'https://github.com/rspeer/wordfreq'},
           'rules': ['Lemmes du fichier Hunspell, sans dérivation des affixes.', 'Minuscules et lettres seulement ; pas de « œ » ni « æ ».',
                     'Mots de 4 à 10 lettres après normalisation (NFD, sans diacritiques, majuscules).',
                     'Troisième valeur de chaque mot : fréquence Zipf × 10 (wordfreq).'],
           'count': 0, 'byLength': {}}
    if lang == 'fr':
        out['rules'].append('« anglicismes » : mots aussi anglais, de graphie anglaise (k, w, oo, sh, -ing…) et plus fréquents en anglais (option « 100 % français »).')
        angl = []
    for n in range(4, 11):
        entries = []
        for w, nm in sorted(by.get(n, {}).items()):
            z = zipf10(w, lang)
            entries.append([w, nm, z])
            if lang == 'fr' and norm(w) == w.upper() and w in anglais and ANGLAIS.search(w) and zipf10(w, 'en') > z:
                angl.append(nm)
        out['byLength'][str(n)] = entries
        out['count'] += len(entries)
    if lang == 'fr': out['anglicismes'] = sorted(set(angl))
    (OUT / f'dict.{lang}.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', 'utf-8')
    (OUT / f'NOTICE-{lang}.txt').write_text((SRC / pkg / 'package' / 'license').read_text('utf-8'), 'utf-8')
    print(lang, out['count'], {k: len(v) for k, v in out['byLength'].items()}, len(out.get('anglicismes', [])))
