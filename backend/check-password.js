const bcrypt = require('bcryptjs');

const hash = '$2b$08$.ouDuDRzDywpHxx06qzpNuyCv24NJSLdj3Iwtf/aiherFkUYfJF5K';
const candidates = [
  '231fa04864',
  '231FA04864',
  'Maruthi@21',
  'maruthi@21',
  'maruthi',
  'Maruthi',
  '12345678',
  '123456789',
];

async function check() {
  for (const c of candidates) {
    const match = await bcrypt.compare(c, hash);
    console.log(`Candidate: "${c}" -> Match: ${match}`);
  }
}

check();
