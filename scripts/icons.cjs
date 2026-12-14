// Génère les icônes PNG depuis le même sprite que l'app (pixel art original, rendu net).
// Usage : node scripts/icons.cjs   (Playwright + Chromium requis, en local seulement)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const www = path.join(__dirname, '..', 'www');
const logic = fs.readFileSync(path.join(www, 'logic.js'), 'utf8');
const ICONS = [['icon-192.png', 192, 2], ['icon-512.png', 512, 2], ['icon-maskable-512.png', 512, 6]];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent('<script>' + logic + '</script>');
  for (const [name, size, pad] of ICONS) {
    const data = await p.evaluate(([size, pad]) => {
      const n = 24 + pad * 2, cv = document.createElement('canvas'); cv.width = cv.height = size;
      const c = cv.getContext('2d'), k = size / n; c.imageSmoothingEnabled = false;
      c.fillStyle = '#1b2a1f'; c.fillRect(0, 0, size, size);
      const skin = BF.SPECIES[0], col = { contour: "#0f1a12", reflet: "#ffffff", joue: "#ff9cc0", terre: "#8a5a3b", terre2: "#a8724c", coeur: "#ff8a3d" };
      for (const q of BF.sprite(3, 1, false)) {
        c.fillStyle = col[q.c] || skin[q.c];
        c.fillRect(Math.floor((q.x + pad) * k), Math.floor((q.y + pad) * k), Math.ceil(k), Math.ceil(k));
      }
      return cv.toDataURL('image/png').split(',')[1];
    }, [size, pad]);
    fs.writeFileSync(path.join(www, name), Buffer.from(data, 'base64'));
    console.log(name);
  }
  await b.close();
})();
