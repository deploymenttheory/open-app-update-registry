import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import canonicalize from 'canonicalize';

const pin = (doc: unknown) => createHash('sha256').update(canonicalize(doc)!).digest('hex');
const build = 'v0/builds/42/';
const product = 'google/chrome.json';
const release = 'google/chrome/stable/140.0.1000.50.json';
const jsonPaths = ['v0/index.json', build + 'freshness.json', build + product, build + release];

function enriched(root: string) {
  const get = (key: string) => JSON.parse(readFileSync(join(root, key), 'utf8'));
  const put = (key: string, value: unknown) => {
    mkdirSync(dirname(join(root, key)), {recursive: true});
    writeFileSync(join(root, key), JSON.stringify(value, null, 2) + '\n');
  };
  const index = get('v0/index.json');
  const p = get(build + product);
  p.product.aliases = ['Copper Finch'];
  put(build + product, p);
  index.views[0].sha256 = pin(p);

  const other = get(build + product);
  Object.assign(other.product, {id:'example/notes', name:'Example Notes', vendor:{name:'Example'}, categories:['editor']});
  delete other.product.aliases;
  const channel = other.channels[0];
  channel.id = 'beta';
  channel.track = 'beta';
  const path = 'example/notes/beta/140.0.1000.50.json';
  const r = get(build + release);
  r.product = 'example/notes';
  r.channel = 'beta';
  r.artifacts = r.artifacts.filter((a: {platform:string}) => a.platform === 'windows');
  channel.latest = channel.latest.filter((entry: {platform:string}) => entry.platform === 'windows');
  channel.latest[0].release = path;
  Object.assign(channel.versions[0], { platforms:['windows'], release:path, sha256:pin(r) });
  put(build + path, r);
  put(build + 'example/notes.json', other);
  index.views.push({path:'example/notes.json',sha256:pin(other)});
  put('v0/index.json',index);
}

// Mount the exact output tree, including any accidental files, under a local project prefix.
async function serve(dist: string, base: string) {
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://localhost');
    const key = url.pathname.slice(base.length) || 'index.html';
    const type = key.endsWith('.json') ? 'application/json' : key.endsWith('.js') ?
      'text/javascript' : key.endsWith('.css') ? 'text/css' : 'text/html';
    if (url.pathname.startsWith(base) && !key.includes('..')) {
      try {
        const bytes = readFileSync(join(dist, key));
        res.writeHead(200, {'Content-Type':type}).end(bytes);
        return;
      } catch { /* Missing static resource. */ }
    }
    res.writeHead(404).end();
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No local port');
  return { server, url: 'http://127.0.0.1:' + address.port + base };
}

for (const base of ['/', '/open-app-update-registry/']) {
  test.describe(base, () => {
    let dir: string, root: string, site: Awaited<ReturnType<typeof serve>>;
    test.beforeAll(async () => {
      dir = mkdtempSync(join(tmpdir(), 'catalogue-'));
      root = join(dir, 'snapshot');
      cpSync(resolve('../contract/preview'), root, {recursive:true});
      enriched(root);
      writeFileSync(join(root, build, 'private.log'), 'private');
      const dist = join(dir,'dist');
      execFileSync(process.execPath, [resolve('node_modules/.bin/astro'), 'build', '--base', base, '--outDir', dist], {
        env:{...process.env, REGISTRY_SNAPSHOT:root, ASTRO_TELEMETRY_DISABLED:'1'},
      });
      site = await serve(dist,base);
    });
    test.afterAll(() => {
      site?.server.close();
      if (dir) rmSync(dir,{recursive:true,force:true});
    });

    test('staticHTTP serves exact linked bytes only', async ({request}) => {
      for (const path of jsonPaths) {
        const response = await request.get(site.url+path);
        expect(response.status(),path).toBe(200);
        expect(response.headers()['content-type']).toContain('application/json');
        expect(await response.body()).toEqual(readFileSync(join(root,path)));
      }
      for (const path of ['missing.json',build+'private.log']) {
        expect((await request.get(site.url+path)).status()).toBe(404);
      }
    });

    test('catalogueFilters intersects independent selections', async ({page}) => {
      await page.goto(site.url);
      const rows = page.locator('[data-target]:visible');
      await expect(rows).toHaveCount(3);
      const search = page.getByRole('searchbox');
      const reset = page.getByRole('button',{name:'Reset'});
      for (const value of ['Copper Finch', 'Chrome', 'google/chrome', 'stable']) {
        await search.fill(value);
        await expect(rows).toHaveCount(2);
        await expect(rows.first()).toContainText('Google Chrome');
        await reset.click();
        await expect(rows).toHaveCount(3);
      }
      const selections = {Platform:'macos',Channel:'stable',Category:'browser',Vendor:'Google LLC'};
      for (const [name,value] of Object.entries(selections)) {
        await page.getByLabel(name,{exact:true}).selectOption(value);
        await expect(rows).toHaveCount(name==='Platform'?1:2);
        await expect(page.getByText('Example Notes').filter({ visible: true })).toHaveCount(0);
        await reset.click();
        await expect(rows).toHaveCount(3);
      }
      for (const [name,value] of Object.entries(selections)) {
        await page.getByLabel(name,{exact:true}).selectOption(value);
      }
      await expect(rows).toHaveCount(1);
      await search.fill('absent');
      await expect(rows).toHaveCount(0);
      await expect(page.getByText('No matching artifacts.')).toBeVisible();
      await expect(page.locator('aside code:visible')).toHaveCount(0);
      await reset.click();
      await expect(rows).toHaveCount(3);
      await page.setViewportSize({width:390,height:820});
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
      await rows.last().click();
      await expect(page.locator('aside h2:visible')).toHaveText('Example Notes');
      await page.getByRole('button',{name:'Snapshot',exact:true}).click();
      await expect(page.getByRole('link',{name:'View Index JSON'})).toHaveAttribute('href', base+'v0/index.json');
    });
  });
}
