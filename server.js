const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
app.use(cors());

const HOSTS = ['https://rus.hitmotop.com', 'https://ru.hitmotop.com', 'https://hitmotop.com'];
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1'
};
const http = axios.create({ timeout: 15000, headers: HEADERS, maxRedirects: 5 });

// Пробуем: напрямую по каждому домену, затем через публичные ретрансляторы
async function getHtml(path, log) {
  for (const h of HOSTS) {
    try {
      const r = await http.get(h + path, { headers: { ...HEADERS, Referer: h + '/' } });
      return { html: r.data, base: h };
    } catch (e) { log.push(`${h}: ${e.response?.status || e.code || e.message}`); }
  }
  const target = HOSTS[0] + path;
  const relays = [
    u => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u),
    u => 'https://corsproxy.io/?' + encodeURIComponent(u)
  ];
  for (const mk of relays) {
    try {
      const r = await http.get(mk(target));
      if (typeof r.data === 'string' && r.data.includes('tracks__item')) return { html: r.data, base: HOSTS[0] };
      log.push('relay: no tracks');
    } catch (e) { log.push(`relay: ${e.response?.status || e.code || e.message}`); }
  }
  throw new Error('blocked: ' + log.join(' | '));
}

const cache = new Map();
app.get('/', (_, res) => res.send('ok'));

app.get('/hitmos/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'q required' });

  const hit = cache.get(q);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return res.json(hit.v);

  const log = [];
  try {
    const { html, base } = await getHtml(`/search?q=${encodeURIComponent(q)}`, log);
    const abs = u => { try { return u ? new URL(u, base).href : ''; } catch { return ''; } };
    const $ = cheerio.load(html);
    const items = [];
    $('.tracks__item').each((i, el) => {
      if (items.length >= 30) return false;
      const $el = $(el);
      const title = $el.find('.tracks__title').first().text().trim();
      const artist = $el.find('.tracks__artist').first().text().trim();
      const audio = abs($el.find('a[download]').first().attr('href') || $el.attr('data-musurl'));
      const img = $el.find('.tracks__img img').first();
      let art = img.attr('src') || img.attr('data-src') || '';
      if (!art) {
        const m = ($el.find('.tracks__img').attr('style') || '').match(/url\(['"]?([^'")]+)/);
        art = m ? m[1] : '';
      }
      if (audio) items.push({ title, artist, audio, art: abs(art) });
    });
    if (items.length) cache.set(q, { t: Date.now(), v: items });
    res.json(items);
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Proxy on ${PORT}`));