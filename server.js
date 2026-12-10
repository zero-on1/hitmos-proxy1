const express = require('express');
const cors = require('cors');
const puppeteer = require('puppeteer');

const app = express();
app.use(cors());

app.get('/hitmos/search', async (req, res) => {
  const q = req.query.q;
  if (!q) return res.status(400).json({ error: 'q required' });

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    const page = await browser.newPage();
    await page.goto(`https://rus.hitmotop.com/search?q=${encodeURIComponent(q)}`, {
      waitUntil: 'networkidle2',
      timeout: 15000
    });

    const tracks = await page.evaluate(() => {
      const items = [];
      document.querySelectorAll('.tracks__item').forEach((el, i) => {
        if (i >= 8) return;
        const title = el.querySelector('.tracks__title')?.textContent?.trim() || '';
        const artist = el.querySelector('.tracks__artist')?.textContent?.trim() || '';
        const download = el.querySelector('a[download]')?.href || '';
        const art = el.querySelector('.tracks__img img')?.src || '';
        if (download && download.includes('.mp3')) {
          items.push({ title, artist, audio: download, art });
        }
      });
      return items;
    });

    res.json(tracks);
  } catch (e) {
    res.status(500).json({ error: e.message });
  } finally {
    if (browser) await browser.close();
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Proxy on ${PORT}`));