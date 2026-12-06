const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, verify } = require('node:crypto');
const { configFromEnv, appJwt, createSubmissionPR } = require('../lib/github-app-pr');
const keys = generateKeyPairSync('rsa', {modulusLength:2048});
const config = {appId:'123', installationId:'456', key:keys.privateKey.export({type:'pkcs8',format:'pem'})};
const submission = {id:'1fc7e244-83b1-4008-a81f-88ef9f62abb1',titolo:'New game',url:'https://example.com/game',img:'https://example.com/img',desc:'Description',categoria:'arcade'};
const original = '<script>var listaGiochi = [{"titolo":"Old","url":"https://example.com/old","img":"https://example.com/old.png","desc":"Old","categoria":"arcade","id":"old"}];</script>';
const answer = (obj,status=200) => new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json'}});

test('GitHub App JWT is signed and configuration is validated', () => {
  assert.throws(() => configFromEnv({}), /not configured/);
  const c = configFromEnv({GITHUB_APP_ID:'123',GITHUB_APP_INSTALLATION_ID:'456',GITHUB_APP_PRIVATE_KEY:config.key.replace(/\n/g,'\\n')});
  const jwt = appJwt(c), [header,body,signature] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(body,'base64url')).iss, '123');
  assert.ok(verify('RSA-SHA256', Buffer.from(`${header}.${body}`), keys.publicKey, Buffer.from(signature,'base64url')));
});

test('creates catalog and translation commits and a review PR, then recovers idempotently', async () => {
  const previous = global.fetch; let branch = false, pr = null, files = {}, writes = 0;
  global.fetch = async (url, options) => {
    const u = new URL(url), path = u.pathname, method = options.method;
    if (path === '/app/installations/456/access_tokens') return answer({token:'installation-token'});
    assert.equal(options.headers.Authorization, 'Bearer installation-token');
    if (path.endsWith('/git/ref/heads/studio/submission-' + submission.id)) return branch ? answer({object:{sha:'branch-sha'}}) : answer({},404);
    if (path.endsWith('/git/ref/heads/main')) return answer({object:{sha:'main-sha'}});
    if (path.endsWith('/git/commits/main-sha')) return answer({tree:{sha:'tree-sha'}});
    if (path.endsWith('/contents/index.html')) return answer({encoding:'base64',content:Buffer.from(u.searchParams.get('ref') === 'main-sha' ? original : files['index.html']).toString('base64')});
    if (path.endsWith('/contents/data/descriptions-vi.json')) return answer({encoding:'base64',content:Buffer.from('{}').toString('base64')});
    if (path.endsWith('/git/trees') && method==='POST') { const data=JSON.parse(options.body); for (const f of data.tree) files[f.path]=f.content; return answer({sha:'new-tree'}); }
    if (path.endsWith('/git/commits') && method==='POST') return answer({sha:'new-commit'});
    if (path.endsWith('/git/refs') && method==='POST') { branch=true; return answer({},201); }
    if (path.endsWith('/pulls') && method==='GET') return answer(pr ? [pr] : []);
    if (path.endsWith('/pulls') && method==='POST') { writes++; pr={html_url:'https://github.com/khanhlegood2/giochi-playcombo/pull/999',state:'open'}; return answer(pr,201); }
    throw new Error(`Unexpected ${method} ${url}`);
  };
  try {
    const url = await createSubmissionPR(submission,config);
    assert.equal(url, 'https://github.com/khanhlegood2/giochi-playcombo/pull/999');
    assert.equal(JSON.parse(files['data/descriptions-vi.json'])[submission.url].vi, 'Chưa có bản dịch tiếng Việt cho mô tả này.');
    assert.equal(await createSubmissionPR(submission,config), url);
    assert.equal(writes,1);
  } finally { global.fetch = previous; }
});
