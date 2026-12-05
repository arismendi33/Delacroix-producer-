import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const SOURCE_RES = path.join(ROOT, 'android-res');
const TARGET_RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

if (!fs.existsSync(SOURCE_RES)) {
  console.error('Missing android-res directory. Run `npm run sync:apk-icons` first.');
  process.exit(1);
}

if (!fs.existsSync(path.join(ROOT, 'android'))) {
  console.log('android/ folder not initialized yet; skipping copy until Capacitor adds Android.');
  process.exit(0);
}

copyRecursive(SOURCE_RES, TARGET_RES);

// Ensure Capacitor Splash / MainActivity icons stay consistent if default XMLs exist
const colorsXmlPath = path.join(TARGET_RES, 'values', 'colors.xml');
if (fs.existsSync(colorsXmlPath)) {
  const content = fs.readFileSync(colorsXmlPath, 'utf-8');
  if (!content.includes('ic_launcher_background')) {
    const updated = content.replace(
      '</resources>',
      '    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>'
    );
    fs.writeFileSync(colorsXmlPath, updated, 'utf-8');
  }
}

console.log('Applied GO SVG adaptive launcher icons to android/app/src/main/res/.');
