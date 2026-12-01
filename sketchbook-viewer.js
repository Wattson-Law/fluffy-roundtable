// Links still open the original files without JavaScript. In supported browsers keep the place in the book.
const viewer = document.querySelector('#sheet-viewer');
if (viewer && typeof viewer.showModal === 'function') {
  const pic=viewer.querySelector('img'), label=viewer.querySelector('h2'), save=viewer.querySelector('[download]');
  const base=new URL('media/sketchbook/',document.baseURI);
  let opener;
  document.addEventListener('click', e=>{
    if(e.defaultPrevented || e.button!==0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const link=e.target.closest?.('#artbook a[href], .motion-links a[href]'); if(!link) return;
    const url=new URL(link.href);
    if(url.origin!==base.origin || !url.pathname.startsWith(base.pathname) || !/\.(png|gif)$/.test(url.pathname)) return;
    e.preventDefault(); opener=link;
    const title=link.getAttribute('aria-label') || link.textContent.replace(/GIF\s*↗/,'').trim();
    label.textContent=title; pic.alt=title; save.href=url.href;
    viewer.showModal(); pic.src=url.href;
  });
  viewer.querySelector('button').addEventListener('click',()=>viewer.close());
  viewer.addEventListener('close',()=>{
    pic.removeAttribute('src'); save.removeAttribute('href'); opener?.focus({preventScroll:true});
  });
}
