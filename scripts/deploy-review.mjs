// Historical Render helper, not used by the current host deployment. Do not print the hook URL or raw response.
export function deployURL(hook, revision) {
  const u = new URL(hook);
  if (u.origin !== 'https://api.render.com' || u.username || u.password || u.hash ||
      !/^\/deploy\/srv-[a-z0-9]+$/.test(u.pathname) || !u.searchParams.get('key') ||
      !/^[a-f0-9]{40}$/.test(revision)) throw Error('Invalid deploy hook or commit');
  u.searchParams.set('ref',revision); return u;
}
export function validatedSite(s) {
  if (!/^https:\/\/[a-z0-9-]+\.onrender\.com\/?$/.test(s || '')) throw Error('Set REVIEW_SITE_URL to the service HTTPS origin');
  return new URL(s).origin;
}
if (process.argv.includes('--deploy')) {
  try {
    validatedSite(process.env.REVIEW_SITE_URL);
    if ((process.env.REVIEW_INVITE || '').length<24) throw Error('Missing invitation');
    const url=deployURL(process.env.RENDER_DEPLOY_HOOK,process.env.GITHUB_SHA);
    const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20_000)});
    if (!r.ok) throw Error('Deploy request rejected');
    console.log('Render accepted the deploy request. The site and real conversation still have to pass.');
  } catch { console.error('Deployment not started or not acknowledged. Check the service URL, hook and judge invitation in the deployment settings.'); process.exitCode=1; }
}
