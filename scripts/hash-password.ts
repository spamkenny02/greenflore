import { hashPassword } from '../src/util/passwords.js';

const password = process.argv[2] ?? '';
if (!password) {
  console.error('Usage : npm run hash-password -- "mon-mot-de-passe"');
  process.exit(1);
}

console.log('# Hash scrypt à utiliser dans config/app.yaml (premier démarrage) :');
console.log(`auth:`);
console.log(`  passwordHash: "${hashPassword(password)}"`);
console.log('# Pense à vider auth.password une fois le hash en place.');
