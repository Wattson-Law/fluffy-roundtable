// Build-time only. A domain setting is not evidence of a successful live conversation.
export function judgeReceipt(env) {
  const result=env.REVIEW_ACCEPTANCE || '', artifact=env.REVIEW_ACCEPTED_ARTIFACT || '';
  if ((!result || result==='failure') && !artifact) return null;
  const {REVIEW_PUBLIC_HOST:host,REVIEW_SITE_URL:site,GITHUB_SHA:revision,GITHUB_RUN_ID:workflowRun}=env;
  if (result!=='success' || env.GITHUB_REF!=='refs/heads/main' || !['push','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME) ||
      !/^[a-f0-9]{64}$/.test(artifact) || !/^[a-f0-9]{40}$/.test(revision||'') || !/^[1-9]\d{0,19}$/.test(workflowRun||'') ||
      !host || host.length>253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
      ![`https://${host}`,`https://${host}/`].includes(site)) throw Error('Invalid live-review acceptance; refusing to publish an invitation link');
  return {origin:`https://${host}`,revision,artifact,workflowRun};
}

export function addJudgeEntrance(template,receipt) {
  const cta='<!-- judge-cta -->', note='<!-- judge-note -->';
  if(template.split(cta).length!==2 || template.split(note).length!==2) throw Error('Missing or duplicate judge entry slot');
  const link=receipt?`<a class="textlink" data-judge-entry href="${receipt.origin}" rel="noreferrer" referrerpolicy="no-referrer">受邀评委：进入在线伴读 ↗</a>`:'';
  const message=receipt?'评委可以用单独收到的口令进屋。公开体验里的小记不会带过去，试聊时用虚构的经历就好。':'公开体验无需口令，聊天和小记只留在这个浏览器。评委在线试聊暂未开放。';
  return template.replace(cta,link).replace(note,message);
}
