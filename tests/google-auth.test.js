const { test } = require('node:test');
const assert = require('node:assert/strict');
const { beginGoogleSignIn } = require('../lib/google-auth');

test('Google sign-in uses the Google provider and a fixed same-origin destination for each page', async () => {
  for (const [mode, path] of Object.entries({account:'/account/', studio:'/studio/', funding:'/funding/', admin:'/admin/review/'})) {
    let options;
    await beginGoogleSignIn({auth:{signInWithOAuth: async value => {options = value; return {error:null};}}}, 'https://preview.example', mode);
    assert.deepEqual(options, {provider:'google', options:{redirectTo:`https://preview.example${path}`}});
  }
});
test('Google sign-in rejects unsupported modes and propagates provider failures', async () => {
  const client = {auth:{signInWithOAuth: async () => ({error:new Error('provider disabled')})}};
  await assert.rejects(beginGoogleSignIn(client, 'https://preview.example', 'https://evil.example'), /Không thể/);
  await assert.rejects(beginGoogleSignIn(client, 'https://preview.example', 'account'), /provider disabled/);
});
