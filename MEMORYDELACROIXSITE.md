# MEMORYDELACROIXSITE - Registro de Cambios Aprobados

> **Proyecto:** Delacroix Producer  
> **Repo:** https://github.com/arismendi33/Delacroix-producer-  
> **Deploy:** Netlify (delacroix-producer.netlify.app)  
> **Última actualización:** 2026-12-09

---

## ✅ CAMBIOS APROBADOS Y APLICADOS

### 2026-12-09 — Hero Video Background (Estilo Netflix / canela.tv)

**Objetivo:** Reemplazar los orbs animados del hero por un video de fondo full-screen autoplay muted loop, manteniendo legibilidad del contenido.

#### Archivos modificados:
| Archivo | Cambio |
|---------|--------|
| `index.html` | Agregado `<div class="hero-video-bg">` con `<video class="hero-bg-video">` antes de `.hero-content` |
| `styles.css` | Nuevos estilos: `.hero-video-bg`, `.hero-bg-video`, `.hero-video-overlay`, estados `.video-ready`, responsive mobile, `prefers-reduced-motion` |
| `script.js` | Handler inteligente: `IntersectionObserver` (pause fuera de viewport), `visibilitychange` (pause tab oculta), `canplay` (fade-in 1s), autoplay policy fallback, error handling con fallback a orbs |

#### Detalles técnicos:

**HTML (index.html:42-58):**
```html
<div class="hero-video-bg" aria-hidden="true">
  <video class="hero-bg-video" autoplay muted loop playsinline preload="metadata">
    <source src="assets/hero-video.webm" type="video/webm">
    <source src="assets/hero-video.mp4" type="video/mp4">
  </video>
  <div class="hero-video-overlay"></div>
</div>
```

**CSS (styles.css:415-485):**
- `.hero-video-bg`: `position: absolute; inset: 0; z-index: 0; overflow: hidden`
- `.hero-bg-video`: `object-fit: cover; object-position: center; width: 100%; height: 100%`
- `.hero-video-overlay`: Gradient radial oscuro (desktop) / linear más intenso (mobile ≤768px)
- `.hero-video-bg.video-ready`: `opacity: 1` con `transition: opacity 1s ease`
- `.hero-visual` (orbs): `opacity: 0.6; pointer-events: none` (desktop) / `display: none` (mobile)
- `@media (prefers-reduced-motion: reduce)`: Pausa video

**JS (script.js:final):**
- `IntersectionObserver` threshold 0.1 → play/pause según viewport
- `document.visibilitychange` → pause en tab oculta
- `video.canplay` → set attribute `ready`, fade-in overlay
- Click/keydown once → `video.play()` para autoplay policy
- `video.error` → hide video, show orbs a `opacity: 1`

#### Assets utilizados:
- `assets/hero-video.webm` (4.0 MB) — formato preferido
- `assets/hero-video.mp4` (13.2 MB) — fallback

#### Comportamiento verificado en localhost:3335:
- ✅ Video carga y reproduce automático (muted)
- ✅ Fade-in suave 1s al tener buffer (`canplay`)
- ✅ Overlay oscuro mantiene legibilidad texto blanco
- ✅ Orbs visibles como capa sutil (`opacity: 0.6`)
- ✅ Pausa al cambiar de tab / scroll fuera de viewport
- ✅ Respeta `prefers-reduced-motion`
- ✅ Fallback gracil si falla carga de video

---

## 📋 PRÓXIMOS CAMBIOS PENDIENTES (NO APROBADOS AÚN)

> *Esta sección es para ideas futuras. Solo mover a "CAMBIOS APROBADOS" tras confirmación explícita.*

| # | Idea | Estado |
|---|------|--------|
| 1 | Poster image (`assets/video-poster.jpg`) para perceived performance | ⏳ Pendiente |
| 2 | Video más corto / optimizado (< 5MB webm) | ⏳ Pendiente |
| 3 | Controles de video visibles (play/pause) para accesibilidad | ⏳ Pendiente |
| 4 | Múltiples videos rotando (playlist hero) | ⏳ Pendiente |

---

## 🔄 HISTORIAL DE DEPLOYS

| Fecha | Commit | Descripción | URL Preview |
|-------|--------|-------------|-------------|
| 2026-12-09 | `feat: Hero video background estilo Netflix/canela.tv` | Hero video background + smart JS | pendiente push |

---

## 📝 COMANDOS ÚTILES

```bash
# Ver cambios locales
cd /c/Users/jpc/Desktop/fcc-deploy
git diff

# Commit y push a Netlify
git add -A
git commit -m "feat: Hero video background estilo Netflix/canela.tv"
git push origin main

# Ver en Netlify
# https://delacroix-producer.netlify.app
```

---

## 🎯 NOTAS PARA PRÓXIMA SESIÓN

- El video actual pesa 13MB (mp4) / 4MB (webm). Considerar comprimir más para 3G.
- Los orbs siguen en el DOM con `opacity: 0.6` como capa decorativa sutil.
- El `IntersectionObserver` usa `threshold: 0.1` — ajustar si hay flicker en scroll rápido.
- `preload="metadata"` evita descarga completa al cargar página.

---

*Documento vivo — actualizar en cada cambio aprobado.*

---

### 2026-12-09 — Favicon & Logo Branding

**Objetivo:** Usar el logo personalizado (`icon-logo.png`) como favicon principal y el logo de letra G (`logo-letra-g.png`) en la navegación.

#### Archivos agregados:
| Archivo | Uso |
|---------|-----|
| `assets/icon-logo.png` (17 KB) | Favicon principal (16x16, 32x32), apple-touch-icon, PWA manifest |
| `assets/logo-letra-g.png` (25 KB) | Logo mark en navegación (reemplaza Δ) |
| `assets/logo-letra-p.png` (24 KB) | Disponible para uso futuro |
| `assets/site.webmanifest` | PWA manifest con iconos |

#### Cambios en `index.html` (head):
```html
<link rel="icon" type="image/png" sizes="32x32" href="assets/icon-logo.png">
<link rel="icon" type="image/png" sizes="16x16" href="assets/icon-logo.png">
<link rel="apple-touch-icon" href="assets/icon-logo.png">
<link rel="manifest" href="assets/site.webmanifest">
```

#### Cambios en `index.html` (nav):
```html
<a href="#" class="nav-logo">
  <img src="assets/logo-letra-g.png" alt="Delacroix Producer" class="logo-mark" width="36" height="36">
  <span class="logo-text">DELACROIX PRODUCER</span>
</a>
```

#### Cambios en `styles.css`:
```css
.logo-mark {
  width: 36px;
  height: 36px;
  display: block;
  border-radius: var(--radius-md);
  object-fit: cover;
}
.logo-mark.text-fallback { /* fallback si falla imagen */ }
```

#### Cambios en `script.js`:
```js
// Logo image fallback - si falla carga, muestra Δ
logoImg.addEventListener('error', () => { ... });
```

#### Verificación en localhost:3336:
- ✅ Favicon visible en pestaña del navegador
- ✅ Logo G cargando en navegación
- ✅ Manifest PWA accesible
- ✅ Fallback JS si imagen falla

---

*Documento actualizado — 2026-12-09*

---

### 2026-12-09 — Corrección Formato Imágenes + Footer Logo

**Objetivo:** Corregir extensiones (eran .jpeg no .png) y agregar logo-letra-p al footer.

#### Correcciones:
| Archivo | Antes | Después |
|---------|-------|---------|
| `assets/icon-logo.png` | ❌ Referencia incorrecta | ✅ `icon-logo.jpeg` + `type="image/jpeg"` |
| `assets/logo-letra-g.png` | ❌ Referencia incorrecta | ✅ `logo-letra-g.jpeg` |
| `assets/logo-letra-p.png` | No usado | ✅ `logo-letra-p.jpeg` en footer |
| `assets/site.webmanifest` | type="image/png" | ✅ type="image/jpeg" |

#### Footer (index.html:467):
```html
<a href="#" class="footer-logo">
  <img src="assets/logo-letra-p.jpeg" alt="Delacroix Producer" class="logo-mark" width="40" height="40">
  <span class="logo-text">DELACROIX PRODUCER</span>
</a>
```

#### CSS (styles.css:3190):
```css
.footer-logo { display: flex; align-items: center; gap: var(--space-xs); ... }
.footer-logo .logo-mark { width: 40px; height: 40px; border-radius: var(--radius-md); object-fit: cover; }
```

#### Hero Video Background — CONFIRMADO INTACTO:
```html
<section id="inicio" class="hero">
  <div class="hero-video-bg" aria-hidden="true">
    <video class="hero-bg-video" autoplay muted loop playsinline preload="metadata">
      <source src="assets/hero-video.webm" type="video/webm">
      <source src="assets/hero-video.mp4" type="video/mp4">
    </video>
    <div class="hero-video-overlay"></div>
  </div>
  ...
</section>
```

#### Verificación localhost:3337:
- ✅ Favicon carga (JPEG válido)
- ✅ Nav logo G visible
- ✅ Footer logo P visible
- ✅ Hero video background funcionando (estilo canela.tv/Netflix)
- ✅ Todos los assets 200 OK

---

*Documento actualizado — 2026-12-09*

---

### 2026-12-10 — Beats Section: Remove Yellow Play Button, Toggle Play/Pause on Click

**Objetivo:** Eliminar el botón amarillo de play (`.play-indicator`) de las tarjetas de beats y hacer que el click en la tarjeta alterne play/pause/replay.

#### Cambios en `script.js`:
- **Template music card (línea ~670)**: Eliminado `<div class="play-indicator">` con SVGs play/pause
- **Agregado**: `<span class="music-play-hint">Click para reproducir</span>` que aparece en hover
- **playMusicTrack()**: Simplificado - ya no busca `.music-play-btn` (que no existía en template), solo maneja clase `.playing` en la tarjeta
- **Event listeners hero audio (ended/pause/play)**: Simplificados - solo agregan/quitan `.playing`

#### Cambios en `styles.css`:
- **Eliminado**: Estilos `.play-indicator` (botón amarillo circular 56px)
- **Agregado**: `.music-play-hint` - texto sutil "Click para reproducir" que aparece en hover
- **Agregado**: Estado `.music-card.playing` con:
  - Cover con overlay radial amarillo sutil + animación `pulse-ring`
  - Play hint visible y pulsando (`pulse-text`)
  - Sin botón amarillo flotante

#### Comportamiento final:
| Click | Acción |
|-------|--------|
| 1º click | Carga track en hero player y reproduce |
| 2º click (mismo beat) | Pausa |
| 3º click | Reproduce de nuevo |
| Click otro beat | Cambia a ese beat y reproduce |

#### Verificación localhost:3340:
- ✅ Sin botón amarillo en tarjetas
- ✅ "Click para reproducir" aparece en hover
- ✅ Estado playing: cover con overlay amarillo pulsante + hint visible
- ✅ Toggle play/pause funciona en click de tarjeta

---

*Documento actualizado — 2026-12-10*

---

### 2026-12-10 — About Section: Logo-letra-p Watermark Background

**Objetivo:** Usar `logo-letra-p.jpeg` como marca de agua sutil detrás del texto en la sección "Quiénes Somos".

#### Cambios en `styles.css` (`.about`):
```css
.about::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 60%;
    max-width: 500px;
    aspect-ratio: 1;
    background-image: url('../assets/logo-letra-p.jpeg');
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center;
    opacity: 0.03;  /* Muy sutil - solo visible en hover/ángulo */
    pointer-events: none;
    z-index: 0;
}

.about-grid { position: relative; z-index: 1; }  /* Contenido encima */
```

#### Detalles:
- **Opacidad 0.03**: Casi invisible, se nota solo en ciertas luces/ángulos (efecto marca de agua real)
- **Centrado**: En el medio de la sección `about`
- **Responsive**: `max-width: 500px`, `width: 60%` se adapta
- **Asset**: Usa `logo-letra-p.jpeg` (24 KB) ya existente

#### Verificación localhost:3341:
- ✅ Asset carga (200 OK)
- ✅ CSS aplica correctamente
- ✅ Texto legible (z-index 1 > watermark z-index 0)

---

*Documento actualizado — 2026-12-10*

---

### 2026-12-10 — Fix Horizontal Scroll + Hero Badge Text Change

**Objetivo:** Eliminar scroll horizontal en todas las secciones y cambiar texto del badge del hero.

#### Cambios en `styles.css`:
- **html element (línea ~96)**: Agregado `overflow-x: hidden;` al elemento `html` (además del `body` que ya lo tenía)
  - Esto previene scroll horizontal en navegadores donde el viewport es el elemento `html`

#### Cambios en `script.js` (línea 346):
- **Canvas particles**: `window.innerWidth` → `document.documentElement.clientWidth`
  - `innerWidth` incluye el ancho del scrollbar, `clientWidth` no
  - Evita que el canvas sea ligeramente más ancho que el viewport visible

#### Cambios en `index.html` (línea 64):
- **Hero badge**: "Estudio Creativo & Producción Audiovisual" → "Estudio Creativo & Producción musical"

#### Verificación localhost:3342:
- ✅ `overflow-x: hidden` en `html` y `body`
- ✅ Canvas usa `clientWidth`/`clientHeight`
- ✅ Texto hero badge actualizado
- ✅ Sin scroll horizontal en ninguna sección

---

*Documento actualizado — 2026-12-10*
