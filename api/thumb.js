// language: JavaScript, file: api/thumb.js, runtime: Vercel Node 18+
import axios from 'axios';

const PALETTES = {
  facebook: [['#1877f2','#0a4aab'],['#1c3f94','#0f2d6b']],
  instagram: [['#833ab4','#fd1d1d'],['#e6683c','#dc2743'],['#bc1888','#f09433']],
  youtube: [['#ff0000','#8b0000'],['#ff4444','#a00000']],
  tiktok: [['#000000','#25f4ee'],['#fe2c55','#000000']],
  other: [['#1877f2','#0a4aab'],['#1c3f94','#0f2d6b']], // ফেইল হলেও ফেসবুক ব্লু
};

// অতি ছোট ১x১ পিক্সেল বেস৬৪ (ফলব্যাকের জন্য, যদি এক্সটার্নাল ইমেজ লোড না হয়)
const FALLBACK_JPEG_BASE64 = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function makeFallbackSvg(id, platform) {
  const pal = PALETTES[platform] || PALETTES.facebook;
  const seed = String(id).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const [c1, c2] = pal[seed % pal.length];
  const angle = seed % 360;
  const label = platform.charAt(0).toUpperCase() + platform.slice(1);
  
  // ৮০০x৮০০ রেজোলিউশন, যাতে টেলিগ্রাম একে বড় করে দেখায়
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%" gradientTransform="rotate(${angle} 0.5 0.5)">
      <stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
    <radialGradient id="r" cx="50%" cy="50%" r="60%">
      <stop offset="0%" stop-color="rgba(255,255,255,0.18)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.45)"/>
    </radialGradient>
  </defs>
  <rect width="800" height="800" fill="url(#g)"/>
  <rect width="800" height="800" fill="url(#r)"/>
  <circle cx="400" cy="400" r="100" fill="rgba(255,255,255,0.95)"/>
  <polygon points="370,340 370,460 480,400" fill="${c1}"/>
  <text x="400" y="550" font-family="system-ui,-apple-system,sans-serif" font-size="36" fill="rgba(255,255,255,0.92)" text-anchor="middle" font-weight="700">${label} Reel</text>
  <text x="400" y="600" font-family="system-ui,-apple-system,sans-serif" font-size="24" fill="rgba(255,255,255,0.6)" text-anchor="middle">Tap to watch</text>
</svg>`;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, immutable');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const platform = String(req.query.platform || 'facebook');
  const token = String(req.query.token || req.query.id || '');
  const srcB64 = req.query.s;

  let src = null;
  if (srcB64) {
    try { src = Buffer.from(String(srcB64), 'base64url').toString('utf8'); } catch (e) {}
  }

  if (src) {
    try {
      const r = await axios.get(src, {
        responseType: 'arraybuffer', timeout: 8000, maxRedirects: 5,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'image/avif,image/webp,image/*,*/*;q=0.8',
          'Referer': 'https://www.facebook.com/',
        },
        validateStatus: s => s < 400,
      });
      const ct = r.headers['content-type'] || 'image/jpeg';
      if (!/^image\//.test(ct) && r.data.length < 100) throw new Error('not image');
      res.setHeader('Content-Type', ct);
      return res.status(200).send(Buffer.from(r.data));
    } catch (e) {}
  }

  // ১. প্রথমে SVG রিটার্ন করার চেষ্টা (বেশিরভাগ আধুনিক ক্রলার/ব্রাউজার এটি সাপোর্ট করে)
  // ২. যদি সেটা ফেইল করে, আমরা চাই Telegram যেন JPEG পায়, কিন্তু Vercel-এ শুধু SVG-ই জেনারেট করা সম্ভব। 
  // তাই টেলিগ্রামের জন্য একটি নির্ভরযোগ্য উপায় হলো: SVG-ই পাঠানো, কিন্তু `Content-Type` ঠিক রাখা।
  
  const svg = makeFallbackSvg(token || 'unknown', platform);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  return res.status(200).send(svg);
}
