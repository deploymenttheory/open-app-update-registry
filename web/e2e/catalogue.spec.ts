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
  p.product.summary = '<img src="bad" onerror="alert(1)">org.example.inert';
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
        const bytes = readFileSync(join(dist, key.endsWith('/') ? key + 'index.html' : key));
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

    if (base !== '/') for (const width of [1260, 390]) {
      test('productJourney at ' + width, async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read','clipboard-write']);
        await page.setViewportSize({width, height: 840});
        const checkPage = async () => {
          await expect(page.getByText('Unsigned preview', {exact:true})).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
          expect(await page.locator('img[src="bad"]').count()).toBe(0);
        };
        await page.goto(site.url);
        await checkPage();
        const link = page.getByRole('link', {name:'Google Chrome',exact:true}).first();
        await expect(link).toBeVisible({timeout:2000});
        await link.click();
        await checkPage();
        await expect(page.getByText('org.example.inert', {exact:false})).toBeVisible();
        await expect(page.getByText('Bundle IDs',{exact:true})).toBeVisible({timeout:1500});
        for (const label of ['Bundle IDs', 'Package IDs']) {
          const identifier = page.locator('dt', {hasText:label}).locator('+ dd');
          await expect(identifier).toBeVisible();
          await expect(identifier).toHaveText('com.google.Chrome');
        }
        await page.getByRole('link', {name:'140.0.1000.50',exact:true}).click();
        await checkPage();
        const raw = page.getByRole('link',{name:'ReleaseView JSON'});
        await expect(raw).toHaveAttribute('href',base + build + release);
        const view = await (await page.request.get(new URL((await raw.getAttribute('href'))!,site.url).href)).json();
        const expected = JSON.parse(readFileSync(join(root,build+release),'utf8'));
        expect(pin(view)).toBe(pin(expected));
        for (const [i, file] of expected.artifacts.entries()) {
          await page.locator('[data-artifact]').nth(i).click();
          await page.getByRole('button',{name:'Copy SHA-256'}).click();
          expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(file.digests.sha256);
          await checkPage();
          if (i === 1) {
            await expect(page.locator('aside')).toContainText('No checks recorded');
            await expect(page.locator('aside .pass:visible')).toHaveCount(0);
          } else {
            await expect(page.locator('aside')).toContainText('2026-12-14T03:10:02Z');
          }
        }
        await page.getByRole('link',{name:'API',exact:true}).click();
        await checkPage();
        for (const [name,path] of [['Index', 'v0/index.json'],['ProductView',build+product],['ReleaseView',build+release],['Freshness',build+'freshness.json']]) {
          const example = page.getByRole('link',{name:name+' JSON',exact:true});
          await expect(example).toHaveAttribute('href',base+path);
          const response = await page.request.get(new URL((await example.getAttribute('href'))!,site.url).href);
          expect(await response.body()).toEqual(readFileSync(join(root,path)));
        }
      });
    }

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

test('releaseStates handles missing history, unavailable labels and private files', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'states-'));
  const root = join(dir,'snapshot');
  const dist = join(dir,'dist');
  const source = resolve('../contract/preview');
  const read = (key: string) => JSON.parse(readFileSync(join(source,key),'utf8'));
  const save = (key: string, data: unknown) => {
    mkdirSync(dirname(join(root,key)),{recursive:true});
    writeFileSync(join(root,key),JSON.stringify(data));
  };
  const { manual_product, gated } = JSON.parse(readFileSync('../docs/v0/cases.json','utf8')).valid;
  const index = read('v0/index.json');
  index.views = [];
  save(build+'freshness.json', {});
  index.freshness.sha256 = pin({});
  const base = '/open-app-update-registry/';
  for (const state of ['empty','private','unavailable']) {
    const view = read(build+product);
    const id = 'example/'+state;
    const channel = view.channels[0];
    view.product.id = id;
    view.product.name = state;
    if (state === 'empty') {
      channel.latest = [];
      channel.versions = [];
    } else {
      const portal = state === 'private';
      const version = portal ? '1.0' : 'v1';
      const path = id + '/stable/' + (portal ? '1.0' : '~djE') + '.json';
      const r = portal ? {...gated, kind:'ReleaseView', generated_at:index.generated_at, notices:[]} : read(build+release);
      const file = portal ? gated.artifacts[0] : r.artifacts[1];
      if (portal) {
        const {channels, schema, kind, ...facts} = manual_product;
        view.product = facts;
      } else {
        delete r.version_key;
        channel.version_scheme = 'opaque';
        file.sources = [{source:'feed', version, current:true, ref:'feed', seen_at:r.first_seen}];
      }
      const flags = portal ? ['contributed_digest'] : ['rolling_url','unavailable'];
      Object.assign(file, {checks:{},last_checked_at:{},flags});
      Object.assign(r, {product:id, version, artifacts:[file]});
      save(build+path,r);
      channel.latest = [{platform:file.platform,arch:file.arch,artifact:file.id,version,revision:1,release:path,
        sha256:file.digests.sha256,checks:{},flags,basis:portal?'computed':'vendor_stated',
        ...(portal ? {obtain:'vendor_portal'} : {url:file.url})}];
      channel.versions = [{version,release:path,sha256:pin(r),first_seen:r.first_seen,platforms:[file.platform],flags}];
    }
    save(build+id+'.json',view);
    index.views.push({path:id+'.json',sha256:pin(view)});
  }
  save('v0/index.json',index);
  execFileSync(process.execPath, [resolve('node_modules/.bin/astro'),'build','--base',base,'--outDir',dist], {
    env:{...process.env,REGISTRY_SNAPSHOT:root,ASTRO_TELEMETRY_DISABLED:'1'},
  });
  const site = await serve(dist,base);
  try {
    await page.goto(site.url+'products/example/empty/');
    await expect(page.getByText('No releases recorded.')).toBeVisible();
    await page.goto(site.url+'products/example/unavailable/');
    await page.getByRole('link',{name:'v1',exact:true}).click();
    await expect(page).toHaveURL(site.url+'products/example/unavailable/stable/~djE/');
    await expect(page.getByText('File unavailable', {exact:true})).toBeVisible();
    await page.goto(site.url+'products/example/private/stable/1.0/');
    await expect(page.getByText('Obtain through the vendor portal.')).toBeVisible();
    await expect(page.locator('aside')).toContainText('No checks recorded');
    await expect(page.locator('aside .pass, a[download], a[href^="http"]')).toHaveCount(0);
    await expect(page.locator('aside code')).toHaveText('d'.repeat(64));
  } finally {
    site.server.close();
    rmSync(dir,{recursive:true,force:true});
  }
});
