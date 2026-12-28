const { describe, it } = require('node:test');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function runCommand(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: process.cwd(),
    encoding: 'utf8',
    ...options,
  });
}

function hasHugoBinary() {
  const result = runCommand('hugo', ['version']);
  return result.status === 0;
}

describe('SEO policies for section-level exclusions', () => {
  it('defines reusable informers policy in config', () => {
    const configPath = path.join('config', '_default', 'config.toml');
    const config = fs.readFileSync(configPath, 'utf8');

    assert.ok(config.includes('[params.seo.sectionPolicies.informers]'));
    assert.ok(config.includes('robots = "noindex,follow"'));
    assert.ok(config.includes('sitemap_exclude = true'));
  });

  it('resolves robots meta via shared SEO policy helper in head template', () => {
    const headPath = path.join('themes', 'InterDead', 'layouts', 'partials', 'head.html');
    const head = fs.readFileSync(headPath, 'utf8');

    assert.ok(head.includes('partial "helpers/seo-policy.html" .'));
    assert.ok(head.includes('<meta name="robots" content="{{ . }}" />'));
  });

  it('filters sitemap pages using shared SEO policy helper', () => {
    const sitemapPath = path.join('themes', 'InterDead', 'layouts', 'sitemap.xml');
    const sitemap = fs.readFileSync(sitemapPath, 'utf8');

    assert.ok(sitemap.includes('partial "helpers/seo-policy.html" .'));
    assert.ok(sitemap.includes('(in $robots "noindex")'));
    assert.ok(sitemap.includes('(not $sitemapExclude)'));
  });

  it(
    'build output excludes informers from sitemap and adds noindex robots to informer page',
    { skip: !hasHugoBinary() },
    () => {
      const outputDir = path.join('tests', '.tmp', 'seo-policy-build');
      fs.rmSync(outputDir, { recursive: true, force: true });

      const build = runCommand('hugo', ['--cleanDestinationDir', '--destination', outputDir]);
      const buildOutput = `${build.stdout ?? ''}\n${build.stderr ?? ''}`.trim();
      assert.strictEqual(build.status, 0, `Hugo build failed:\n${buildOutput}`);

      const informerPagePath = path.join(outputDir, 'informers', 'niro', 'index.html');
      const sitemapPath = path.join(outputDir, 'sitemap.xml');

      assert.ok(fs.existsSync(informerPagePath), `Expected informer page at ${informerPagePath}`);
      assert.ok(fs.existsSync(sitemapPath), `Expected sitemap at ${sitemapPath}`);

      const informerPage = fs.readFileSync(informerPagePath, 'utf8').toLowerCase();
      const sitemap = fs.readFileSync(sitemapPath, 'utf8').toLowerCase();

      assert.ok(
        informerPage.includes('<meta name="robots" content="noindex,follow"'),
        'Informer page must contain noindex,follow robots meta',
      );
      assert.ok(!sitemap.includes('/informers/'), 'Sitemap must not contain any /informers/ entries');
    },
  );
});

describe('Pages hostname policies', () => {
  it('uses single-splat host rules and preserves the PDA rule', () => {
    const headersPath = path.join('themes', 'InterDead', 'static', '_headers');
    const headers = fs.readFileSync(headersPath, 'utf8');
    const rules = headers.trim().split(/\r?\n\s*\r?\n/).map((block) => {
      const [source, ...fields] = block.split(/\r?\n/);
      assert.ok((source.match(/\*/g) || []).length <= 1, source);
      return [source, fields.map((field) => field.trim())];
    });
    const policies = Object.fromEntries(rules);
    assert.deepStrictEqual(policies['https://interdead.pages.dev/*'], ['X-Robots-Tag: noindex']);
    assert.deepStrictEqual(policies['https://:version.interdead.pages.dev/*'], ['X-Robots-Tag: noindex']);
    assert.ok(!Object.keys(policies).some((source) => source.includes('zhovten.games')));
    assert.deepStrictEqual(policies['/game/pda/*'], [
      'Access-Control-Allow-Origin: *',
      'Content-Type: application/json; charset=utf-8',
      'X-Content-Type-Options: nosniff',
      "Content-Security-Policy: default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'Referrer-Policy: no-referrer',
      'Permissions-Policy: camera=(), microphone=(), geolocation=()',
      'Cross-Origin-Resource-Policy: cross-origin',
    ]);
  });

  it('keeps canonical host redirects out of the Pages path rules', () => {
    const redirects = fs.readFileSync(path.join('themes', 'InterDead', 'static', '_redirects'), 'utf8');
    for (const line of redirects.split(/\r?\n/).map((entry) => entry.trim())) {
      if (!line || line.startsWith('#')) continue;
      const [source, destination] = line.split(/\s+/);
      assert.ok(source.startsWith('/') && !source.startsWith('//'), source);
      assert.ok(!(source === '/*' && /^https:\/\/interdead\.zhovten\.games(?:\/|$)/.test(destination)));
    }
  });
});
