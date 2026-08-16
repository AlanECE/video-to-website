# video-to-website

**Transforme une vidéo en site web animé au scroll.** Le skill découpe ta vidéo en
une série d'images, puis construit un site où la vidéo se lit au fur et à mesure
que tu descends dans la page, et se rembobine quand tu remontes. Tout est
automatique : tu donnes les vidéos, il fait le reste.

Un skill pour [Claude Code](https://claude.com/claude-code), créé par
[Alan (iAlan)](https://github.com/AlanECE). Gratuit, open source (MIT).

**Exemple construit avec ce skill → <https://aurelia-palm.vercel.app/>**
(vitrine immobilière à Dubaï, 4 vidéos générées avec Seedance 2.5, site généré
par Claude Code en un seul prompt).

![Aperçu du site Aurelia Residences](docs/preview.jpg)

---

## Comment ça marche

```
ta vidéo .mp4
   │
   ▼  scripts/extract-frames.mjs   (ffprobe + ffmpeg)
frames/hero/frame_0001.webp … frame_0150.webp   +  assets/video/hero-m.mp4 (mobile)  +  js/manifest.js
   │
   ▼  template/  (Lenis + GSAP ScrollTrigger + canvas)
un site : hero plein écran → révélation en cercle → la vidéo se lit au scroll,
sections qui entrent chacune différemment, marquee géant, chiffres qui comptent,
CTA final. Sur mobile, les images sont remplacées par des clips vidéo légers.
```

Le principe technique : un `<canvas>` fixe affiche l'image n° `progression × nombre
d'images`. Descendre = avancer, remonter = reculer. Pas de lecteur vidéo, pas de
décodage : ça reste fluide à 60 fps, dans les deux sens.

## Installation

### Dans Claude Code (le plus simple)

1. Télécharge le zip du repo (bouton **Code → Download ZIP**) ou clone-le.
2. Glisse-dépose le dossier `video-to-website` dans ton projet Claude Code, ou
   copie `SKILL.md`, `scripts/` et `template/` dans `.claude/skills/video-to-website/`.
3. Claude Code détecte le skill dès que tu parles de « site animé au scroll »,
   « video to website », « scrub vidéo »…

### Prérequis

- **FFmpeg** dans le PATH (le script te dit quoi installer sinon) :
  `winget install Gyan.FFmpeg` · `brew install ffmpeg` · `sudo apt install ffmpeg`
- **Node.js 18+**
- pour ouvrir le site : n'importe quel serveur HTTP (`npx serve .`)

## Utilisation

Le prompt minimal, dans Claude Code :

```
Utilise le skill video-to-website : transforme la vidéo ./hero.mp4 en un site
scroll-driven pour <ton produit>. Sections : <ce que tu veux raconter>.
Lance le site en local et vérifie que le scroll est fluide avant de me dire que c'est fini.
```

Le prompt complet qui a produit le site d'exemple est dans
[`examples/aurelia-residences.md`](examples/aurelia-residences.md).

À la main, sans Claude Code :

```bash
# 1. découper la (ou les) vidéo(s) et générer le manifest
node scripts/extract-frames.mjs hero.mp4 orbit.mp4 --names=hero,orbit --out=./mon-site

# 2. partir du gabarit
cp -r template/* ./mon-site/

# 3. ouvrir
npx serve ./mon-site
```

Puis adapte les textes dans `index.html`, les couleurs dans `css/style.css`, et
au besoin les constantes en tête de `js/app.js` (`FRAME_SPEED`, `IMAGE_SCALE`…).

## Ce qu'il y a dans le repo

| Chemin | Rôle |
|---|---|
| `SKILL.md` | le skill : checklist premium, workflow en 6 étapes, anti-patterns, dépannage |
| `scripts/extract-frames.mjs` | analyse la vidéo (ffprobe), choisit la cadence, extrait les images WebP, encode les clips mobiles, écrit `js/manifest.js` |
| `template/` | site de départ complet et testé : `index.html`, `css/style.css`, `js/app.js` |
| `examples/` | prompts complets qui ont produit de vrais sites |
| `.claude/skills/video-to-website/` | le même skill, au bon endroit pour un projet Claude Code |

## Options du script

```
node scripts/extract-frames.mjs <video1> [video2 ...]
  --out=<dir>       dossier du site (défaut : .)
  --frames=<n>      images visées par vidéo (défaut 150, entre 60 et 300)
  --width=<px>      largeur des images (défaut 1600, max 1920)
  --quality=<q>     qualité WebP (défaut 80)
  --names=a,b,c     noms des actes (défaut : nom du fichier)
  --no-mobile       pas de clips mobiles
  --dry             affiche le plan sans rien écrire
```

Plusieurs vidéos = plusieurs **actes** : chacune reçoit une part du scroll
proportionnelle à sa durée, et tu poses tes sections par-dessus l'acte qui
correspond.

## Licence

MIT. Fais-en ce que tu veux, un lien vers ce repo fait toujours plaisir.
