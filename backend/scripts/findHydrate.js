const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../src/controllers/analyticsController.ts');
const content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');

const searchStr = 'hydrateInstitutionKpiRecords';
lines.forEach((line, idx) => {
  if (line.includes(searchStr) && idx < 2910) {
    console.log(`Found candidate match on Line ${idx + 1}:`);
    for (let i = idx; i < Math.min(lines.length, idx + 180); i++) {
      console.log(`${i + 1}: ${lines[i]}`);
    }
  }
});
