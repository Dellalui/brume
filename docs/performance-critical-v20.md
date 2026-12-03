# V20 — Chemins critiques sans baisse de qualité

Base : `f7ac0748a29b490a99c73aa9c2c919df6578a483`. Cette passe traite une partie des constats A-005, A-015 et A-019.

- Hydraulique : identifier les sources avant de construire les bins d'obstacles. Une carte sèche n'évalue plus les emprises et hauteurs de tous ses blocs placés. Une frontière naturelle sans requête d'occupation évite également ce travail. Sur un vrai écoulement, conserver les mêmes obstacles, leur ordre, les formes irrégulières, les volumes finis et les règles de visibilité. Le solveur complet reste synchrone quand nécessaire.
- Portails : constituer la liste ordonnée des entrées portail pendant le parcours déjà obligatoire de purge du cache 3D. Réutiliser cette liste pour la vue locale et les captures de destination, sans rescanner toutes les racines. Le fallback pour appelants non indexés reste disponible. Aucun changement de la qualité, du budget de capture, de la récursion, des autorisations ou du préchauffage.
- Transfert de personnage : supprimer la demande de sauvegarde précédant celle du journal. La sauvegarde finale inclut l'arrivée, le cadrage et le journal ; le chemin distant garde sa sauvegarde unique.
- Profilage : chronométrer `refresh()` lorsque la capture est active et compter les racines examinées par le moteur de portails.

## Validation

```sh
npm ci
npm test
npm run benchmark:critical
```

Le nouveau benchmark CPU fixe 8 000 blocs placés, une source d'eau et un cache de 8 000 racines sans portail. Il publie P50/P95/P99/max et les visites. Pour une comparaison A/B, exécuter le même script avec le chemin d'un checkout de la base (`node scripts/benchmark-critical.mjs /chemin/vers/base`). Le chemin indexé n'existe pas dans la base et y reste équivalent au scan. Ne pas comparer des machines différentes.

En jeu, conserver seed, carte, résolution, qualité et horizon, puis rejouer les rafales d'impacts et dix franchissements. Exporter le diagnostic JSON, comparer P95/P99/max, les phases hydrauliques, l'actualisation de l'interface et les demandes de sauvegarde. Aucun gain matériel n'est annoncé avant ces mesures.

Restent à traiter séparément : vraie propagation hydraulique incrémentale, préparation de destination et publication GPU par budgets stricts, mémoire transversale et benchmark WebGL matériel.
