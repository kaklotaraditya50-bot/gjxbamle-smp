const localHosts = ['localhost', '127.0.0.1', '[::1]', ''];

if (!localHosts.includes(window.location.hostname)) {
  import('https://cdn.jsdelivr.net/npm/@vercel/analytics@2.0.1/dist/index.mjs')
    .then(({ inject }) => inject())
    .catch(() => {
      /* Analytics must never affect the site. */
    });
}
