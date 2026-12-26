"""Transforme figma/variables.json (lu dans Figma) en variables CSS : src/styles/tokens.css.
Mêmes noms que dans Figma, « / » remplacé par « - ». Relancer : python3 scripts/tokens.py"""
import json, pathlib
root = pathlib.Path(__file__).resolve().parents[2]
data = json.loads((root / 'figma' / 'variables.json').read_text(encoding='utf-8'))
styles = ['papier', 'papier', 'bois', 'bois', 'plat', 'plat', 'pate', 'pate']
themes = ['light', 'dark'] * 4
weights = {'Bold': 700, 'Regular': 400, 'SemiBold': 600, 'Medium': 500}
fallback = {'Poppins': "'Poppins', system-ui, sans-serif", 'Alfa Slab One': "'Alfa Slab One', Georgia, serif",
            'Fredoka': "'Fredoka', system-ui, sans-serif", 'Caveat': "'Caveat', cursive"}
out = ['/* Fichier produit par scripts/tokens.py à partir des variables Figma. Ne pas modifier à la main. */']
for i, mode in enumerate(data['modes']):
    sel = f'[data-style="{styles[i]}"][data-theme="{themes[i]}"]'
    if i == 0:
        sel = ':root, ' + sel
    lines = [f'{sel} {{', f'  /* {mode} */', f'  color-scheme: {themes[i]};']
    for name, values in data['vars'].items():
        v = values[i]
        css = name.replace('/', '-')
        if name.startswith('police/') and not name.endswith('-style'):
            lines.append(f'  --{css}: {fallback[v]};')
        elif name.endswith('-style'):
            lines.append(f'  --{css}: {weights[v]};')
        elif isinstance(v, bool):
            lines.append(f'  --{css}: {1 if v else 0};')
        elif isinstance(v, (int, float)):
            lines.append(f'  --{css}: {v}px;')
        else:
            lines.append(f'  --{css}: {v};')
    lines += [
        '  --fx-relief: 0 var(--ombre-y) var(--ombre-flou) var(--couleur-shadow),',
        '    inset var(--relief-sombre-x) var(--relief-sombre-y) var(--relief-sombre-flou) var(--relief-creux-sombre),',
        '    inset var(--relief-reflet-x) var(--relief-reflet-y) var(--relief-reflet-flou) var(--relief-reflet);',
        '  --fx-creux: inset var(--relief-enfonce-x) var(--relief-enfonce-y) var(--relief-enfonce-flou) var(--relief-enfonce);',
        '  --fx-ombre: 0 var(--ombre-y) var(--ombre-flou) var(--couleur-shadow);',
        '}']
    out.append('\n'.join(lines))
dest = root / 'web' / 'src' / 'styles' / 'tokens.css'
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_text('\n\n'.join(out) + '\n', encoding='utf-8')
print('écrit', dest)
