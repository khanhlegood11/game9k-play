'use strict';
// The redirect destination is fixed by the application, not taken from user input.
const paths = Object.freeze({ account: '/account/', studio: '/studio/', admin: '/admin/review/', funding: '/funding/' });
async function beginGoogleSignIn(client, origin, mode) {
  if (!client || !paths[mode]) throw new Error('Không thể bắt đầu đăng nhập Google.');
  const destination = new URL(paths[mode], origin);
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google', options: { redirectTo: destination.href }
  });
  if (error) throw error;
}
module.exports = { beginGoogleSignIn, paths };
