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
