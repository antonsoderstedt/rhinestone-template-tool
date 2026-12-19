/** Run against a throwaway local server with Playwright + Chrome. */
import { chromium } from 'playwright';
const baseURL = process.argv[2] || 'http://127.0.0.1:8965';
const paths = ['', 'rhinestone', 'htv', 'papercraft', 'papercraft/draw', 'papercraft/pdf', 'garment', 'settings', 'designs', 'setup', 'admin', 'fonts', 'library', 'share'];
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  let failures = 0;
  try {
    for (const language of ['en', 'sv']) {
      const page = await browser.newPage({ baseURL, locale: language === 'sv' ? 'sv-SE' : 'en-US' });
      await page.route('**/api/**', route => route.fulfill({ status: 503, body: '' }));
      await page.addInitScript(lang => localStorage.setItem('rt-language', lang), language);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message.slice(0, 100)));
      for (const path of paths) {
        errors.splice(0);
        const resp = await page.goto(path ? '/' + path + '/' : '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page.waitForFunction(lang => document.documentElement.lang === lang, language, { timeout: 5000 }).catch(() => undefined);
        await page.waitForTimeout(900);
        for (const width of [390, 1280, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          await page.waitForTimeout(220);
          const result = await page.evaluate(() => {
            const overflow = document.documentElement.scrollWidth - innerWidth;
            const offenders = overflow ? Array.from(document.querySelectorAll('body *')).filter(el =>
              el.getBoundingClientRect().right > innerWidth + 1
            ).slice(0, 4).map(el => el.tagName + '.' + String(el.className).slice(0, 60)) : [];
            const clippedNav = Array.from(document.querySelectorAll('nav a, nav button')).filter(el => {
              const rect = el.getBoundingClientRect();
              return rect.width && (rect.left < -1 || rect.right > innerWidth + 1);
            }).map(el => el.textContent.trim());
            return { lang: document.documentElement.lang, overflow, offenders, clippedNav };
          });
          const ok = resp.ok() && !result.overflow && !result.clippedNav.length && !errors.length && result.lang === language;
          if (!ok) failures++;
          console.log(JSON.stringify({ path, language, width, ok, status: resp.status(), ...result, errors }));
        }
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
  if (failures) process.exitCode = 1;
})();
