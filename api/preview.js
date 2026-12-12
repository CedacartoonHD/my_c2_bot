// language: JavaScript, file: api/preview.js, runtime: Vercel Node 18+
import axios from 'axios';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const CACHE = new Map();
const TTL = 30 * 60 * 1000;

function getCached(k){const e=CACHE.get(k);if(!e)return null;if(Date.now()-e.ts>TTL){CACHE.delete(k);return null}return e.data}
function setCache(k,d){CACHE.set(k,{ts:Date.now(),data:d});if(CACHE.size>500){CACHE.delete(CACHE.keys().next().value)}}

function extractMeta(html, prop){
  const pats=[
    new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`,'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`,'i'),
    new RegExp(`<meta[^>]+name=["']${prop}["'][^>]+content=["']([^"']+)["']`,'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${prop}["']`,'i'),
  ];
  for(const p of pats){const m=html.match(p);if(m)return m[1].replace(/&amp;/g,'&').replace(/&#039;/g,"'").replace(/&quot;/g,'"')}
  return null;
}

function extractReelId(input){
  if(!input)return null;
  const s=String(input).trim();
  if(/^\d{6,}$/.test(s))return s;
  const m1=s.match(/\/reel\/(\d+)/); if(m1)return m1[1];
  const m2=s.match(/\/watch\/?\?v=(\d+)/); if(m2)return m2[1];
  const m3=s.match(/[?&]v=(\d+)/); if(m3)return m3[1];
  const m4=s.match(/\/videos\/(\d+)/); if(m4)return m4[1];
  const m5=s.match(/(\d{10,})/); if(m5)return m5[1];
  return null;
}

async function scrapeReel(reelId){
  const urls=[
    `https://www.facebook.com/reel/${reelId}`,
    `https://m.facebook.com/reel/${reelId}`,
    `https://www.facebook.com/watch/?v=${reelId}`,
  ];
  for(const url of urls){
    try{
      const r=await axios.get(url,{
        headers:{
          'User-Agent':UA,
          'Accept':'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language':'en-US,en;q=0.9',
          'Sec-Fetch-Mode':'navigate',
        },
        timeout:8000,maxRedirects:5,validateStatus:s=>s<500,
      });
      const html=typeof r.data==='string'?r.data:'';
      if(!html||html.length<500)continue;
      const image=extractMeta(html,'og:image');
      if(!image)continue;
      return{
        title:extractMeta(html,'og:title')||'Facebook Reel',
        description:extractMeta(html,'og:description')||'Watch this reel on Facebook.',
        image,
        video:extractMeta(html,'og:video')||extractMeta(html,'og:video:url')||null,
        url:`https://www.facebook.com/reel/${reelId}`,
        reelId,scraped:true,
      };
    }catch(e){}
  }
  return null;
}

function fallbackReel(reelId){
  return{
    title:'Facebook Reel',
    description:'Watch this reel on Facebook.',
    image:null,video:null,
    url:`https://www.facebook.com/reel/${reelId}`,
    reelId,scraped:false,
  };
}

export default async function handler(req,res){
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Cache-Control','public, max-age=600, s-maxage=600, stale-while-revalidate=86400');
  if(req.method==='OPTIONS')return res.status(200).end();

  const reelId=extractReelId(req.query.id||req.query.url);
  if(!reelId)return res.status(400).json({error:'invalid reel id or url'});

  const cached=getCached(reelId);
  if(cached)return res.status(200).json(cached);

  const scraped=await scrapeReel(reelId);
  const data=scraped||fallbackReel(reelId);
  setCache(reelId,data);
  return res.status(200).json(data);
}
