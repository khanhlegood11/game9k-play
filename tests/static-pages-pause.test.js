'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('legacy static Pages workflow remains paused while catalog maintenance stays scheduled',()=>{
 const pages=fs.readFileSync(path.join(__dirname,'../.github/workflows/pages.yml'),'utf8');
 const triggers=pages.split(/^permissions:/m)[0];
 assert.doesNotMatch(triggers,/^\s{2}(push|schedule|pull_request):/m);
 assert.match(triggers,/^\s{2}workflow_dispatch:/m);
 assert.match(pages,/^  deploy:\n(?:\s*#.*\n)*\s{4}if: \$\{\{ false \}\}/m);
 assert.match(pages,/actions\/deploy-pages@/);
 const catalog=fs.readFileSync(path.join(__dirname,'../.github/workflows/catalog-maintenance.yml'),'utf8');
 assert.match(catalog,/^\s{2}schedule:/m);
});
