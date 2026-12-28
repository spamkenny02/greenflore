/**
 * Vérifie que l'environnement Node peut charger `node:sqlite`.
 * Exécuté automatiquement avant `npm run dev` et `npm start`.
 */
try {
  await import('node:sqlite');
} catch {
  const version = process.versions.node;
  console.error('');
  console.error(`  node:sqlite est indisponible avec Node ${version}.`);
  console.error('  Ce projet nécessite Node 24 (ou Node 22.5+ avec --experimental-sqlite).');
  console.error('');
  console.error('  Solutions :');
  console.error('    · installer Node 24          nvm install 24 && nvm use 24');
  console.error('    · Node 22.5+ ponctuel        NODE_OPTIONS=--experimental-sqlite npm run dev');
  console.error('    · passer par Docker          docker compose up -d --build');
  console.error('');
  process.exit(1);
}
