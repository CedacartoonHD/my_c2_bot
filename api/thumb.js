// language: JavaScript, file: api/thumb.js, runtime: Vercel Node 18+
import axios from 'axios';

const PALETTES=[
  ['#1877f2','#0a4aab'],['#e6683c','#dc2743'],['#00b2ff','#006aff'],
  ['#833ab4','#fd1d1d'],['#1a1a1a','#3a3a3a'],['#00c6ff','#0072ff'],
  ['#f12711','#f5af19'],['#00f260','#0575e6'],['#fc466b','#3f5efb'],
];

function makeFallbackSvg(reelId){
  const seed=reelId.split('').reduce((a,c)=>a+c.charCodeAt(0),0);
  const[c1,c2]=PALETTES[seed%PALETTES.length];
  const angle=seed%360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%" gradientTransform="rotate(${angle} 0.5 0.5)">
      <stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
    <radialGradient id="r" cx="50%" cy="50%" r="60%">
      <stop offset="0%" stop-color="rgba(255,255,255,0.18)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.45)"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#g)"/>
  <rect width="1080" height="1920" fill="url(#r)"/>
  <circle cx="540" cy="900" r="120" fill="rgba(255,255,255,0.95)"/>
  <polygon points="500,840 500,960 620,900" fill="${c1}"/>
  <text x="540" y="1180" font-family="system-ui,-apple-system,sans-serif" font-size="46" fill="rgba(255,255,255,0.92)" text-anchor="middle" font-weight="700">Facebook Reel</text>
  <text x="540" y="1240" font-family="system-ui,-apple-system,sans-serif" font-size="28" fill="rgba(255,255,255,0.55)" text-anchor="middle">${reelId}</text>
  <text x="540" y="1300" font-family="system-ui,-apple-system,sans-serif" font-size="22" fill="rgba(255,255,255,0.4)" text-anchor="middle">Watch on Facebook</text>
</svg>`;
}

export default async function handler(req,res){
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Cache-Control','public, max-age=86400, s-maxage=86400, immutable');
  if(req.method==='OPTIONS')return res.status(200).end();

  const reelId=(req.query.id||'').toString().replace(/\D/g,'');
  const src=req.query.src;

  if(src){
    try{
      const r=await axios.get(decodeURIComponent(src),{
        responseType:'arraybuffer',timeout:8000,maxRedirects:5,
        headers:{
          'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
          'Accept':'image/avif,image/webp,image/*,*/*;q=0.8',
        },
        validateStatus:s=>s<400,
      });
      const ct=r.headers['content-type']||'image/jpeg';
      res.setHeader('Content-Type',ct);
      return res.status(200).send(Buffer.from(r.data));
    }catch(e){}
  }

  if(!reelId)return res.status(400).send('missing id');
  const svg=makeFallbackSvg(reelId);
  res.setHeader('Content-Type','image/svg+xml; charset=utf-8');
  return res.status(200).send(svg);
}
