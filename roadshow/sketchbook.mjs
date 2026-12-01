import { copyFile, mkdir } from 'node:fs/promises';

// An explicit list of approved artwork; never publish the whole asset tree or a private source folder.
const cast = [
  ['liukanshan','刘看山',[['writing','伏案写字'],['magnifier','拿放大镜观察'],['reading','看书']]],
  ['ginger-cat','呼噜猫',[['sleeping','睡觉'],['walking','猫步'],['chasing-butterfly','追逐蝴蝶']]],
  ['owl','考据猫头鹰',[['flying','飞行'],['thinking','低头沉思'],['laughing','大笑']]],
  ['shiba','护短柴犬',[['laughing','大笑'],['chasing-ball','追逐皮球'],['resting','睡觉休息']]],
];
const motions = [['01-open','看山开屋，伙伴入场'],['03-speaker-handoff','从一位伙伴接到下一句'],['02-card-and-close','收好这桌，回到窗边']];
const folder='media/sketchbook';

export async function exhibitOriginals(template,src,out) {
  await mkdir(out(folder),{recursive:true});
  const copy=(source,file)=>copyFile(src(source),out(`${folder}/${file}`));
  const cards=[];
  for(const [i,[pet,name,poses]] of cast.entries()) {
    for(const [kind,source] of [['views',`assets/turnarounds/${pet}-turnaround-sheet.png`],['actions',`assets/action-poses/v1/previews/${pet}.png`]]) {
      await copy(source,`${pet}-${kind}.png`);
      await copy(`roadshow/sketchbook/${pet}-${kind}.webp`,`${pet}-${kind}.webp`);
    }
    for(const [pose] of poses) await copy(`assets/action-poses/v1/poses/${pet}-${pose}.png`,`${pet}-${pose}.png`);
    const image=(kind,label,h)=>`<a class="sheet-image" href="${folder}/${pet}-${kind}.png" aria-label="查看${name}${label}原图"><img loading="lazy" decoding="async" width="840" height="${h}" src="${folder}/${pet}-${kind}.webp" alt="${name}${label}"></a>`;
    cards.push(`<article class="sheet"><header><h3>${name}</h3><span>图版 0${i+1}</span></header>${image('views','正面、侧面和背面三视图',473)}<div class="sheet-caption"><span>三视图</span><a href="${folder}/${pet}-views.png" aria-label="放大${name}三视图">查看原图 ↗</a></div><details><summary>${name}的三张动作稿</summary>${image('actions','动作合页',315)}<div class="pose-links">${poses.map(([pose,caption])=>`<a href="${folder}/${pet}-${pose}.png" aria-label="查看${name}${caption}原图">${caption}</a>`).join('')}</div></details></article>`);
  }
  for(const [motion] of motions) await copy(`docs/visual-target-v6.1/media/${motion}.gif`,`${motion}.gif`);
  const replace=(html,marker,value)=>{ if(html.split(marker).length!==2)throw Error('Invalid exhibit slot: '+marker); return html.replace(marker,value); };
  const html=replace(template,'<!-- approved-character-sheets -->',cards.join('\n'));
  return replace(html,'<!-- original-motion-links -->',motions.map(([key,title])=>`<a href="${folder}/${key}.gif">${title} <small>GIF ↗</small></a>`).join(''));
}
