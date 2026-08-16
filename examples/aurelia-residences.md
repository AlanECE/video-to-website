# Exemple : Aurelia Residences (vitrine immobilière, Dubaï)

Site en ligne : <https://aurelia-palm.vercel.app/>

Ce site a été produit en un prompt dans Claude Code, avec le skill
`video-to-website` chargé dans le projet. Les 4 vidéos (drone, orbite, salon,
suite) ont été générées via le MCP Higgsfield (Seedance), les images via GPT
Image 2. Le prompt ci-dessous est celui qui a été utilisé, tel quel.

Ce qu'il montre de la bonne façon de demander :

- **des visuels décrits plan par plan** (mouvement de caméra, lumière, durée) ;
- **la structure du site racontée dans l'ordre du scroll** : quelle section
  vit par-dessus quel clip ;
- **des chiffres fournis** pour les compteurs (4 chambres, 720 m²…) : le skill
  n'invente jamais de données ;
- **une direction artistique en une phrase** (fond sable, accent doré, serif
  éditoriale) ;
- **la consigne de tester en local** avant de rendre la main.

## Le prompt

```
Construis-moi un site VITRINE IMMOBILIER DE LUXE cinématique en "3D scroll", digne d'un prix, pour AURELIA RESIDENCES — un penthouse d'exception sur Palm Jumeirah, Dubaï. Étudie les codes des sites primés Awwwards dans l'architecture et le luxe : typographie éditoriale massive, séquences pilotées par le scroll, grand vide généreux, un élément vidéo central qui reste "vivant" tout au long du scroll.

VISUELS — génère tout via Higgsfield MCP.

Vidéo (Seedance 2.0, mode std, 1080p, 16:9, sans audio, ~15s par clip) :
1. HERO DRONE — La caméra drone survole la Palm Jumeirah au lever du soleil et amorce une descente lente vers le dernier étage de la tour ; la façade vitrée s'illumine d'or.
2. ORBITE GOLDEN HOUR — Orbite lente à 360° du drone autour du penthouse en fin de journée, mer turquoise et skyline de Dubaï en arrière-plan.
3. SALON — Travelling avant fluide à travers le salon : baies vitrées du sol au plafond, vue panoramique sur le Golfe, mobilier minimaliste haut de gamme.
4. SUITE PARENTALE — Lent panoramique dans la chambre principale, terrasse privée avec piscine à débordement visible en arrière-plan.

Images (GPT Image 2, rendus photoréalistes haute résolution, formats 16:9 et 3:4) : piscine à débordement au coucher du soleil, hall d'entrée en marbre sous double hauteur, cuisine ouverte avec îlot en pierre naturelle, plan masse stylisé de la résidence.

SITE WEB — au scroll, la vidéo HERO DRONE se scrub comme une séquence d'images sur canvas : "AURELIA RESIDENCES" en typographie serif display géante qui se révèle lettre par lettre, sous-titre "Un penthouse. Une île. Une vue sur l'infini." Bandeau de chiffres qui s'incrémentent au scroll : 4 chambres, 720 m² habitables, vue à 180° sur la mer, exemplaire unique. Section PRESTATIONS par-dessus le clip ORBITE GOLDEN HOUR, révélant trois piliers un par un : vue panoramique à 360°, conciergerie privée 24/7, accès plage et marina privés. Section INTÉRIEURS par-dessus les clips SALON et SUITE PARENTALE, avec une carte par espace, légende courte et léger zoom au survol. FINALE : "Demander une visite privée" avec deux boutons ("Prendre rendez-vous" / "Télécharger la brochure"), liens footer vers Instagram et WhatsApp.

Design : fond sable clair/blanc cassé, texte anthracite, un seul accent doré champagne, typographie serif éditoriale pour les titres + sans-serif fine pour le corps, grain photo subtil, scroll fluide façon Lenis, esthétique ultra épurée, luxe silencieux, zéro surcharge visuelle.

Site entièrement responsive : sur mobile, les séquences vidéo basculent en clips courts autoplay/loop plutôt qu'en scrub frame-by-frame, pour rester fluides.

Lance le site en local (localhost) et vérifie que le scroll et les transitions vidéo sont parfaitement fluides avant de me dire que c'est fini.

Utilise le skill video-to-website (fourni dans le pack) afin de transformer — pas toutes, seulement les sections concernées — les séquences vidéo en site scroll responsive.
```

## Ce que Claude Code a fait avec

1. `scripts/extract-frames.mjs` sur les 4 clips → 4 actes (150 / 120 / 105 / 105 images) + clips mobiles + `js/manifest.js` ;
2. copie de `template/`, puis adaptation : hero serif « AURELIA RESIDENCES » lettre par lettre, sections Prestations et Intérieurs posées sur les actes 2, 3 et 4, bandeau de chiffres sur voile sombre, CTA persistante ;
3. mode vidéo automatique sous 860 px ;
4. `npx serve` + vérification du scroll dans les deux sens.
