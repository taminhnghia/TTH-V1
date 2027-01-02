import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeIdeaToSpec } from '../v400IdeaEngine.ts';
import { buildUniversalAppFiles, buildPreviewSeedForSpec } from '../v400UniversalGenerator.ts';

test('Personal portfolio intent is narrow and uses a synthetic, data-free CV template', () => {
  const spec = analyzeIdeaToSpec({ idea: 'CV Example personal portfolio print PDF, bilingual' });
  assert.equal(spec.layoutArchetype, 'personal_portfolio');
  assert.equal(spec.entities.length, 0);
  assert.equal(spec.integrationsRecommended.length, 0);
  assert.ok(spec.requiredCapabilities.includes('portfolio_print'));
  const files = buildUniversalAppFiles(spec);
  assert.ok(files.some(f => f.relativePath === 'public/index.html'));
  assert.equal(files.some(f => f.category === 'database'), false);
  const ui = files.filter(f => f.category === 'frontend').map(f => f.content).join('\n');
  assert.match(ui, /SAMPLE PORTFOLIO/);
  assert.match(ui, /HỒ SƠ MẪU/);
  assert.match(ui, /@page\{size:A4/);
  assert.doesNotMatch(ui, /api\/records|innerHTML/);
  assert.equal(buildPreviewSeedForSpec(spec).isDemo, true);
  assert.notEqual(analyzeIdeaToSpec({ idea: 'CV recruitment job board' }).layoutArchetype, 'personal_portfolio');
  assert.notEqual(analyzeIdeaToSpec({ idea: 'personal portfolio', explicitIndustryId: 'retail_chain' }).layoutArchetype, 'personal_portfolio');
});

test('Synthetic project label is retained and hostile markup is rendered as text', async () => {
  const { runInNewContext } = await import('node:vm');
  class El {
    constructor() { this.children = []; this.textContent = ''; this.classList = { toggle() {} }; }
    append(...els) { this.children.push(...els); }
    replaceChildren(...els) { this.children = els; }
    get visibleText() { return [this.textContent, ...this.children.map(x => x.visibleText)].join(' '); }
  }
  for (const projectName of ['CV Example', '<img src=x onerror="globalThis.injected=true">']) {
    const spec = analyzeIdeaToSpec({ idea: 'Personal portfolio print PDF', productNameOverride: projectName });
    const files = buildUniversalAppFiles(spec);
    const app = files.find(f => f.relativePath === 'public/app.js').content;
    const html = files.find(f => f.relativePath === 'public/index.html').content;
    assert.doesNotMatch(html, /<img/);
    assert.doesNotMatch(app, /<img/);
    const dom = Object.fromEntries(['cv','lang','theme','print'].map(id => [id,new El()]));
    const doc = { createElement: () => new El(), getElementById: id => dom[id], documentElement: new El() };
    const context = { document: doc, window: { print() {} } };
    runInNewContext(app, context);
    assert.ok(dom.cv.visibleText.includes('Dự án: '+projectName));
    assert.ok(dom.cv.visibleText.includes('Nhân vật minh họa'));
    dom.lang.onclick();
    assert.ok(dom.cv.visibleText.includes('Project: '+projectName));
    assert.ok(dom.cv.visibleText.includes('Example Professional'));
    assert.equal(context.injected, undefined);
  }
});
