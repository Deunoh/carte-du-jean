# 🃏 La Carte du Jean

Chaque jour, un nouveau booster à ouvrir et une carte **Jean-Ba…** à dévoiler.
Jean Bateau, Jean Batman, Jean Baltrou, Jean Bannette… 85 cartes, 5 raretés.

- **Même carte pour tout le monde** le même jour (tirage déterministe, pas de serveur).
- **Raretés** : Commune, Rare, Épique, Légendaire, Mythique — plus la rareté est haute, plus l'animation est folle.
- **Jeandex** : collection des cartes dévoilées (stockée dans le navigateur).
- **Jours passés** : les boosters des 30 derniers jours restent ouvrables.
- **Dates spéciales** : 6 janvier (Jean Balthazar), 24 juin — Saint Jean-Baptiste (la carte Mythique), 25 décembre.

## Ajouter / modifier des cartes

Tout est dans [`js/cards.js`](js/cards.js). Copie une ligne, change l'`id` (unique) et le reste.

⚠️ Ajouter ou retirer une carte **change l'ordre des tirages à venir**. Les cartes déjà sorties dans l'historique peuvent aussi changer. Mieux vaut donc ajouter les cartes avant de partager le lien.

## Tester une date

Ajoute `?date=AAAA-MM-JJ` à l'URL, par exemple `?date=2027-06-24` pour voir la Mythique.

## Lancer en local

```bash
python3 -m http.server 4173
```

Puis ouvre http://localhost:4173.

## Mettre en ligne sur GitHub Pages

1. Crée un dépôt public sur GitHub, par exemple `carte-du-jean`.
2. Pousse le code :
   ```bash
   git remote add origin https://github.com/<ton-pseudo>/carte-du-jean.git
   git push -u origin main
   ```
3. Sur GitHub : **Settings → Pages → Source : Deploy from a branch → `main` / `(root)`**.
4. Après environ une minute, le site est en ligne sur `https://<ton-pseudo>.github.io/carte-du-jean/`.
