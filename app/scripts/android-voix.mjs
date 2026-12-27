// Branche la voix du téléphone (TextToSpeech) sur le projet Android généré par Tauri.
// Usage : node scripts/android-voix.mjs   (après « tauri android init »). Relançable sans risque.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const android = path.join(app, 'src-tauri', 'gen', 'android', 'app', 'src', 'main');
const trouver = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? trouver(p) : e.name === 'MainActivity.kt' ? [p] : [];
});
const [main] = trouver(path.join(android, 'java'));
if (!main) { console.error('MainActivity.kt introuvable'); process.exit(1); }
let s = fs.readFileSync(main, 'utf8');
const pkg = /^package\s+([\w.]+)/m.exec(s)?.[1];
if (!pkg) { console.error('package introuvable dans MainActivity.kt'); process.exit(1); }
fs.writeFileSync(path.join(path.dirname(main), 'VoixAndroid.kt'),
  fs.readFileSync(path.join(app, 'android', 'VoixAndroid.kt'), 'utf8').replace('__PACKAGE__', pkg));
const MARK = '// Voix Devine mon mot';
if (!s.includes(MARK)) {
  // Selon la version de Tauri, la classe a un corps « { … } » ou n'en a pas.
  if (/class MainActivity\s*:\s*TauriActivity\(\)\s*$/m.test(s)) s = s.replace(/(class MainActivity\s*:\s*TauriActivity\(\))\s*$/m, '$1 {\n}');
  const re = /class MainActivity\s*:\s*TauriActivity\(\)\s*\{/;
  if (!re.test(s)) { console.error('MainActivity.kt : forme inattendue'); process.exit(1); }
  s = s.replace(re, (m) => `${m}
  ${MARK}
  private var voix: VoixAndroid? = null
  override fun onWebViewCreate(webView: android.webkit.WebView) {
    super.onWebViewCreate(webView)
    val v = voix ?: VoixAndroid(this).also { voix = it }
    webView.addJavascriptInterface(v, "VoixAndroid")
  }
`);
  fs.writeFileSync(main, s);
}
// Android 11+ : sans cette déclaration, l'appli ne « voit » pas le moteur de voix du téléphone.
const manifest = path.join(android, 'AndroidManifest.xml');
let m = fs.readFileSync(manifest, 'utf8');
if (!m.includes('android.intent.action.TTS_SERVICE')) {
  m = m.replace(/(\s*)<application/, `$1<queries><intent><action android:name="android.intent.action.TTS_SERVICE" /></intent></queries>$1<application`);
  fs.writeFileSync(manifest, m);
}
console.log('Voix branchée :', path.relative(app, main));
