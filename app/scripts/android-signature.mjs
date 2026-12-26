// Branche la clé de signature Android de test sur le projet Android généré par Tauri.
// Usage : node scripts/android-signature.mjs <chemin du fichier .jks> <mot de passe> <alias>
// Le script peut être relancé sans risque : il ne modifie le fichier qu'une fois.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const [storeFile, password, alias] = process.argv.slice(2);
if (!storeFile || !password || !alias) { console.error('Usage : android-signature.mjs <fichier.jks> <mot de passe> <alias>'); process.exit(1); }
const android = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src-tauri', 'gen', 'android');
const gradle = path.join(android, 'app', 'build.gradle.kts');
if (!fs.existsSync(gradle)) { console.error('Projet Android introuvable : ' + gradle); process.exit(1); }
fs.writeFileSync(path.join(android, 'keystore.properties'),
  `storeFile=${storeFile.replace(/\\/g, '/')}\npassword=${password}\nkeyAlias=${alias}\n`);
let s = fs.readFileSync(gradle, 'utf8');
const MARK = '// Signature de test Devine mon mot';
if (!s.includes(MARK)) {
  if (!/^\s*buildTypes \{/m.test(s) || !s.includes('getByName("release") {')) { console.error('build.gradle.kts : forme inattendue, signature non ajoutée.'); process.exit(1); }
  if (!s.includes('import java.io.FileInputStream')) s = 'import java.io.FileInputStream\n' + s;
  if (!s.includes('import java.util.Properties')) s = 'import java.util.Properties\n' + s;
  const block = `    ${MARK}
    signingConfigs {
        create("release") {
            val props = Properties()
            props.load(FileInputStream(rootProject.file("keystore.properties")))
            keyAlias = props["keyAlias"] as String
            keyPassword = props["password"] as String
            storeFile = file(props["storeFile"] as String)
            storePassword = props["password"] as String
        }
    }
`;
  s = s.replace(/^(\s*)buildTypes \{/m, (m) => block + m);
  s = s.replace('getByName("release") {', 'getByName("release") {\n            signingConfig = signingConfigs.getByName("release")');
  fs.writeFileSync(gradle, s);
  console.log('Signature ajoutée à ' + gradle);
} else console.log('Signature déjà en place.');
