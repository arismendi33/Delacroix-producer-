import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const RESOURCES_DIR = path.join(ROOT, 'resources');
const ANDROID_RES_DIR = path.join(ROOT, 'android-res');

// Exact 1:1 GO vector paths (from 89340.svg)
const GO_PATHS = `
    <path
      fill-rule="evenodd"
      d="
        M 54,332
        L 348,332
        A 218 218 0 0 1 554,478
        L 442,478
        A 118 118 0 0 0 348,432
        A 118 118 0 0 0 230,550
        A 118 118 0 0 0 348,668
        A 118 118 0 0 0 461,582
        L 364,582
        L 364,505
        L 570,505
        L 570,758
        L 496,758
        C 454,765 404,768 348,768
        A 218 218 0 0 1 130,550
        C 130,518 136,490 146,464
        L 54,424
        L 142,390
        Z
      "
    />
    <path
      fill-rule="evenodd"
      d="
        M 595,425
        L 768,425
        A 173 173 0 0 1 941,598
        A 173 173 0 0 1 768,771
        A 173 173 0 0 1 595,598
        L 595,425
        Z
        M 768,526
        A 72 72 0 1 0 768,670
        A 72 72 0 1 0 768,526
        Z
      "
    />
`;

function makeSquareSvg({ bgColor, fgColor = '#000000', scale = 0.42, size = 512, transparentBg = false }) {
  const center = size / 2;
  const scaled = (scale * size) / 512;
  const bgRect = transparentBg ? '' : `<rect width="${size}" height="${size}" fill="${bgColor}" />`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <!-- Go Delivery GO SVG Icon -->
  ${bgRect}
  <g transform="translate(${center}, ${center}) scale(${scaled}) translate(-497.5, -551.5)" fill="${fgColor}">
${GO_PATHS}
  </g>
</svg>
`;
}

function makeSplashSvg({ bgColor, fgColor = '#000000', contourColor = null, size = 2732 }) {
  const center = size / 2;
  const contourGroup = contourColor
    ? `<g transform="translate(${center}, ${center}) scale(1.15) translate(-497.5, -551.5)" stroke="${contourColor}" stroke-width="28" stroke-linejoin="round" stroke-linecap="round" fill="${contourColor}">
${GO_PATHS}
  </g>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <rect width="${size}" height="${size}" fill="${bgColor}" />
  ${contourGroup}
  <g transform="translate(${center}, ${center}) scale(1.15) translate(-497.5, -551.5)" fill="${fgColor}">
${GO_PATHS}
  </g>
</svg>
`;
}

// Wrap PNG buffers inside a valid multi-size Windows/Web ICO file
function buildIcoFromPngs(pngEntries) {
  const count = pngEntries.length;
  const headerSize = 6 + count * 16;
  const parts = [];
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(count, 4);
  parts.push(header);

  let offset = headerSize;
  const dirs = [];
  const payloads = [];
  for (const { size, buffer } of pngEntries) {
    const dir = Buffer.alloc(16);
    dir.writeUInt8(size >= 256 ? 0 : size, 0);
    dir.writeUInt8(size >= 256 ? 0 : size, 1);
    dir.writeUInt8(0, 2);
    dir.writeUInt8(0, 3);
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(buffer.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirs.push(dir);
    payloads.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([...parts, ...dirs, ...payloads]);
}

async function svgToPng(svgString, width, height = width) {
  return sharp(Buffer.from(svgString, 'utf-8'), { density: 300 })
    .resize(width, height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function main() {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  fs.mkdirSync(RESOURCES_DIR, { recursive: true });
  fs.mkdirSync(ANDROID_RES_DIR, { recursive: true });

  // 1. Canonical SVGs in /public
  const driverSvg = makeSquareSvg({ bgColor: '#ffffff', scale: 0.42, size: 512 });
  const driverMaskableSvg = makeSquareSvg({ bgColor: '#ffffff', scale: 0.315, size: 512 });
  const driverForegroundSvg = makeSquareSvg({ bgColor: '#ffffff', scale: 0.315, size: 512, transparentBg: true });
  const devSvg = makeSquareSvg({ bgColor: '#FFD600', scale: 0.42, size: 512 });
  const devMaskableSvg = makeSquareSvg({ bgColor: '#FFD600', scale: 0.315, size: 512 });

  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.svg'), driverSvg, 'utf-8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon-driver.svg'), driverSvg, 'utf-8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon-maskable.svg'), driverMaskableSvg, 'utf-8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon-dev.svg'), devSvg, 'utf-8');

  // 2. PWA & Browser Icons in /public
  const pwaWrites = [
    ['pwa-192x192.png', driverSvg, 192],
    ['pwa-512x512.png', driverSvg, 512],
    ['pwa-maskable-192x192.png', driverMaskableSvg, 192],
    ['pwa-maskable-512x512.png', driverMaskableSvg, 512],
    ['apple-touch-icon.png', driverSvg, 180],
    ['favicon.png', driverSvg, 64],
    ['pwa-dev-192x192.png', devSvg, 192],
    ['pwa-dev-512x512.png', devSvg, 512],
    ['pwa-dev-maskable-192x192.png', devMaskableSvg, 192],
    ['pwa-dev-maskable-512x512.png', devMaskableSvg, 512],
    ['apple-touch-icon-dev.png', devSvg, 180]
  ];

  for (const [filename, svg, size] of pwaWrites) {
    const buf = await svgToPng(svg, size);
    fs.writeFileSync(path.join(PUBLIC_DIR, filename), buf);
  }

  // Multi-resolution favicon.ico (16, 32, 48)
  const icoSizes = [16, 32, 48];
  const icoEntries = [];
  for (const s of icoSizes) {
    icoEntries.push({ size: s, buffer: await svgToPng(driverSvg, s) });
  }
  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.ico'), buildIcoFromPngs(icoEntries));

  // Large 1200x630 OpenGraph social preview image of GO SVG
  const ogShareSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <rect width="1200" height="630" fill="#ffffff" />
  <g transform="translate(600, 315) scale(0.78) translate(-497.5, -551.5)" fill="#000000">
${GO_PATHS}
  </g>
</svg>
`;
  const ogShareBuf = await sharp(Buffer.from(ogShareSvg, 'utf-8'), { density: 200 })
    .resize(1200, 630)
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(PUBLIC_DIR, 'og-share-go.png'), ogShareBuf);

  // 3. Capacitor / Native APK Resources in /resources (1024x1024 & 2732x2732)
  const capIconSvg = makeSquareSvg({ bgColor: '#ffffff', scale: 0.42, size: 1024 });
  const capFgSvg = makeSquareSvg({ bgColor: '#ffffff', scale: 0.315, size: 1024, transparentBg: true });
  const capBgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><rect width="1024" height="1024" fill="#ffffff" /></svg>`;
  const splashLightSvg = makeSplashSvg({ bgColor: '#ffffff', fgColor: '#000000', size: 2732 });
  const splashDarkSvg = makeSplashSvg({ bgColor: '#06070a', fgColor: '#000000', contourColor: '#ffffff', size: 2732 });

  const ASSETS_DIR = path.join(ROOT, 'assets');
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  const iconOnlyBuf = await svgToPng(capIconSvg, 1024);
  const iconFgBuf = await svgToPng(capFgSvg, 1024);
  const iconBgBuf = await svgToPng(capBgSvg, 1024);
  const splashLightBuf = await svgToPng(splashLightSvg, 2732);
  const splashDarkBuf = await svgToPng(splashDarkSvg, 2732);

  fs.writeFileSync(path.join(RESOURCES_DIR, 'icon.png'), iconOnlyBuf);
  fs.writeFileSync(path.join(RESOURCES_DIR, 'icon-foreground.png'), iconFgBuf);
  fs.writeFileSync(path.join(RESOURCES_DIR, 'icon-background.png'), iconBgBuf);
  fs.writeFileSync(path.join(RESOURCES_DIR, 'splash.png'), splashLightBuf);
  fs.writeFileSync(path.join(RESOURCES_DIR, 'splash-dark.png'), splashDarkBuf);

  fs.writeFileSync(path.join(ASSETS_DIR, 'icon-only.png'), iconOnlyBuf);
  fs.writeFileSync(path.join(ASSETS_DIR, 'icon-foreground.png'), iconFgBuf);
  fs.writeFileSync(path.join(ASSETS_DIR, 'icon-background.png'), iconBgBuf);
  fs.writeFileSync(path.join(ASSETS_DIR, 'splash.png'), splashLightBuf);
  fs.writeFileSync(path.join(ASSETS_DIR, 'splash-dark.png'), splashDarkBuf);

  // 4. Direct Android Adaptive Icon & Mipmap Resources in /android-res
  // (Applied automatically to android/app/src/main/res/ during APK CI build)
  const densities = [
    ['mipmap-mdpi', 48, 108],
    ['mipmap-hdpi', 72, 162],
    ['mipmap-xhdpi', 96, 216],
    ['mipmap-xxhdpi', 144, 324],
    ['mipmap-xxxhdpi', 192, 432]
  ];

  for (const [folder, legacySize, adaptiveSize] of densities) {
    const dir = path.join(ANDROID_RES_DIR, folder);
    fs.mkdirSync(dir, { recursive: true });

    const launcherBuf = await svgToPng(driverSvg, legacySize);
    const fgBuf = await svgToPng(driverForegroundSvg, adaptiveSize);

    // Round icon with circular mask for Android <= 7.1
    const circleMask = Buffer.from(
      `<svg width="${legacySize}" height="${legacySize}"><circle cx="${legacySize / 2}" cy="${legacySize / 2}" r="${legacySize / 2}" fill="#fff"/></svg>`
    );
    const safeForCircle = await svgToPng(driverMaskableSvg, legacySize);
    const roundBuf = await sharp(safeForCircle)
      .composite([{ input: circleMask, blend: 'dest-in' }])
      .png()
      .toBuffer();

    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), launcherBuf);
    fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), roundBuf);
    fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), fgBuf);
  }

  const anyDpiDir = path.join(ANDROID_RES_DIR, 'mipmap-anydpi-v26');
  const valuesDir = path.join(ANDROID_RES_DIR, 'values');
  fs.mkdirSync(anyDpiDir, { recursive: true });
  fs.mkdirSync(valuesDir, { recursive: true });

  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf-8');
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf-8');

  const bgColorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#FFFFFF</color>
</resources>
`;
  fs.writeFileSync(path.join(valuesDir, 'ic_launcher_background.xml'), bgColorsXml, 'utf-8');

  console.log('Successfully synced GO SVG icons across /public, /resources, and /android-res.');
}

main().catch((err) => {
  console.error('Failed to sync APK icons:', err);
  process.exit(1);
});
