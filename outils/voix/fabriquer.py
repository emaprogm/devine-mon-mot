"""Fabrique les voix enregistrées du jeu (fichiers .mp3 dans web/public/voix).

Voix : Piper, modèle « fr-siwis-medium » (jeu de données SIWIS, licence CC BY 4.0),
téléchargé depuis https://github.com/rhasspy/piper/releases/tag/v0.0.2
Usage : python3 fabriquer.py <chemin du fichier fr-siwis-medium.onnx>
Besoin : pip install piper-tts, et ffmpeg.
"""
import json, os, subprocess, sys, tempfile, wave
from piper import PiperVoice

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, '..', '..', 'web', 'public', 'voix')
# Nom des lettres écrit comme il se prononce, pour que la voix le dise bien.
LETTRES = {'A': 'a', 'B': 'bé', 'C': 'cé', 'D': 'dé', 'E': 'eu', 'F': 'èf', 'G': 'jé', 'H': 'ache', 'I': 'i', 'J': 'ji',
           'K': 'ka', 'L': 'èl', 'M': 'èm', 'N': 'ène', 'O': 'o', 'P': 'pé', 'Q': 'ku', 'R': 'èr', 'S': 'èss', 'T': 'té',
           'U': 'u', 'V': 'vé', 'W': 'double vé', 'X': 'iks', 'Y': 'i grec', 'Z': 'zèd', 'Ñ': 'ègné'}

phrases = json.load(open(os.path.join(ICI, 'phrases.json'), encoding='utf-8'))
for l, nom in LETTRES.items():
    phrases['demande-' + ('NN' if l == 'Ñ' else l)] = f"Ton adversaire demande s'il y a la lettre {nom}, dans ton mot."

voix = PiperVoice.load(sys.argv[1])
os.makedirs(SORTIE, exist_ok=True)
for cle, texte in phrases.items():
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as t:
        chemin = t.name
    with wave.open(chemin, 'wb') as w:
        voix.synthesize_wav(texte, w)
    # Mono, 64 kb/s, niveau égalisé, petit blanc retiré au début et à la fin.
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', chemin, '-af',
                    'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-14:TP=-1.5',
                    '-ac', '1', '-ar', '22050', '-b:a', '64k', os.path.join(SORTIE, cle + '.mp3')], check=True)
    os.unlink(chemin)
json.dump(phrases, open(os.path.join(SORTIE, 'phrases.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(phrases), 'voix fabriquées dans', os.path.normpath(SORTIE))
