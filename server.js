const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
app.use(cors());

const BASE = 'https://rus.hitmotop.com';
const http = axios.create({
  timeout: 15000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml',
    'Accept-Language': 'ru-RU,ru;q=0.9'
  }
});

const abs = u => { try { return u ? new URL(u, BASE).href : ''; } catch { return ''; } };
const cache = new Map();

app.get('/', (_, res) => res.send('ok'));

app.get('/hitmos/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'q required' });

  const hit = cache.get(q);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return res.json(hit.v);

  try {
    const { data } = await http.get(`${BASE}/search?q=${encodeURIComponent(q)}`);
    const $ = cheerio.load(data);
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