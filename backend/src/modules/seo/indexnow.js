// IndexNow: tells Bing, Yandex, Naver, Seznam (and the search tools built on them, like DuckDuckGo and Copilot) the moment
// a page is added, changed or removed, instead of waiting for them to come back. Google does not use IndexNow: it reads
// the sitemap. Off until INDEXNOW_KEY is set; the key is also published as a file, /<key>.txt (frontend/public).
// Never fails the caller: a story is saved whether or not the announcement got through.
const ENDPOINT = 'https://api.indexnow.org/indexnow';

function createIndexNow({ key = '', siteUrl = '', fetchImpl = globalThis.fetch, log = console } = {}){
  const enabled = !!(key && siteUrl && fetchImpl);

  // paths: [/stories/five-habits, …]
  async function submit(paths){
    const list = [...new Set(paths)].filter(p => String(p).startsWith('/'));
    if (!enabled || !list.length) return false;
    try {
      const res = await fetchImpl(ENDPOINT, {
        method:'POST',
        headers:{ 'Content-Type':'application/json; charset=utf-8' },
        body:JSON.stringify({ host:new URL(siteUrl).host, key, keyLocation:`${siteUrl}/${key}.txt`, urlList:list.map(p => `${siteUrl}${p}`) }),
        signal:AbortSignal.timeout(3000)
      });
      if (res.status !== 200 && res.status !== 202) log.warn(`[seo] IndexNow answered ${res.status}`);
      else log.info(`[seo] IndexNow told about ${list.length} page${list.length === 1 ? '' : 's'}`);
      return res.status === 200 || res.status === 202;
    } catch(err){
      log.warn(`[seo] IndexNow could not be reached: ${err.message}`);
      return false;
    }
  }

  return { enabled, submit };
}

export { createIndexNow };
