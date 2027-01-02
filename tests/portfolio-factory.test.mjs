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

test('Static artifact check blocks wrong industry templates, not merely wrong route names', async () => {
  const { evaluateV400IdeaFidelityGate } = await import('../v400DurableFactory.ts');
  // Mock prior QA results to isolate this static regression; never claim browser verification.
  const qa = {syntaxChecksPassed:true,unitTestsPassed:true,apiTestsPassed:true,securityScanPassed:true,securityFindings:[],rlsPolicyCheckPassed:true,localizationCheckPassed:true,playwrightVerified:false};
  const retail = analyzeIdeaToSpec({idea:'Quản lý chuỗi cửa hàng đa chi nhánh và tồn kho, đơn hàng',explicitIndustryId:'retail_chain',productNameOverride:'Retail Example 360'});
  const food = analyzeIdeaToSpec({idea:'Ứng dụng nhà hàng, thực đơn món Việt, chọn món và đặt món',explicitIndustryId:'fnb',productNameOverride:'Food Example'});
  const coffee = analyzeIdeaToSpec({idea:'Ứng dụng quán cà phê, thực đơn cà phê và giỏ hàng',explicitIndustryId:'fnb',productNameOverride:'Coffee Example'});
  const portfolio = analyzeIdeaToSpec({idea:'CV Example personal portfolio print PDF'});
  const check = (spec, files) => evaluateV400IdeaFidelityGate({spec,files,qa}).criteria.find(x=>x.id==='ui_archetype');
  assert.equal(check(retail,buildUniversalAppFiles(retail)).status,'PASS');
  assert.equal(check(food,buildUniversalAppFiles(food)).status,'PASS');
  assert.equal(check(food,buildUniversalAppFiles(coffee)).status,'FAIL');
  assert.match(check(food,buildUniversalAppFiles(coffee)).evidenceVi,/foreignCoffeeSeed=true/);
  assert.equal(check(coffee,buildUniversalAppFiles(coffee)).status,'PASS');
  assert.equal(check(portfolio,buildUniversalAppFiles(portfolio)).status,'PASS');
  assert.equal(check(portfolio,buildUniversalAppFiles(retail)).status,'FAIL');
  assert.equal(check(retail,buildUniversalAppFiles(portfolio)).status,'FAIL');
  assert.equal(check(retail,[]).status,'PARTIAL');
});

test('Non-coffee F&B preview is dedicated, synthetic and honest about deferred operations', () => {
  const spec = analyzeIdeaToSpec({idea:'Ứng dụng nhà hàng khám phá thực đơn, đặt món và thanh toán',explicitIndustryId:'fnb',productNameOverride:'Food Example'});
  assert.equal(spec.layoutArchetype,'food_discovery');
  assert.equal(spec.entities.length,0);
  assert.equal(spec.traceabilityMatrix.find(x=>x.capabilityKey==='food_ordering').status,'missing');
  assert.equal(spec.traceabilityMatrix.find(x=>x.capabilityKey==='food_payment').status,'missing');
  const files=buildUniversalAppFiles(spec);
  const ui=files.filter(f=>f.category==='frontend').map(f=>f.content).join('\n');
  assert.match(ui,/Food Example/);
  assert.match(ui,/Roasted vegetable rice/);
  assert.doesNotMatch(ui,/MOC10|Arabica|coffee|api\/order/i);
  assert.equal(files.some(f=>f.category==='database'),false);
  assert.equal(analyzeIdeaToSpec({idea:'Cafe menu and checkout',explicitIndustryId:'fnb'}).layoutArchetype,'editorial_storefront');
});
