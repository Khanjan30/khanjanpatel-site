// Gives /learning its own file, title and description, so a shared link shows the right words.
import { readFileSync, writeFileSync } from 'node:fs';
const say = 'Four questions about energy, sustainability, resilience and affordability, and how far Khanjan Patel has got with each.';
const page = readFileSync('dist/index.html', 'utf8')
  .replace(/<title>.*?<\/title>/, '<title>What I’m learning | Khanjan Patel</title>')
  .replace(/(<meta name="description" content=")[^"]*/, `$1${say}`).replace(/(<meta property="og:description" content=")[^"]*/, `$1${say}`)
  .replace(/(<meta property="og:title" content=")[^"]*/, '$1What I’m learning | Khanjan Patel')
  .replace(/https:\/\/khanjanpatel\.com\/"/g, 'https://khanjanpatel.com/learning"');
writeFileSync('dist/learning.html', page);
