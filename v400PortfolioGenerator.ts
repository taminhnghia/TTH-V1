import type { V400ProductSpecification } from './src/types.ts';
import type { V400GeneratedFile } from './v400UniversalGenerator.ts';

// This initial portfolio is deliberately synthetic: never extract or publish
// private details from the prompt, and do not imply any actual achievements.
const portfolio = {
  vi: {
    badge: 'HỒ SƠ MẪU · KHÔNG PHẢI NGƯỜI THẬT',
    name: 'Nhân vật minh họa',
    role: 'Chuyên viên phát triển kinh doanh',
    intro: 'Ví dụ bố cục giới thiệu năng lực chuyên môn, kinh nghiệm và dự án. Nội dung chỉ dùng để kiểm thử.',
    experience: 'Kinh nghiệm', skills: 'Kỹ năng', projects: 'Dự án tiêu biểu',
    items: ['Phát triển thị trường · Ví dụ mô tả công việc', 'Quản lý vận hành · Ví dụ mô tả công việc'],
    abilities: ['Nghiên cứu thị trường', 'Lập kế hoạch', 'Điều phối dự án'],
    cases: ['Dự án A · Ví dụ giới thiệu một bài toán kinh doanh', 'Dự án B · Ví dụ trình bày giải pháp vận hành'],
    projectLabel: 'Dự án', print: 'In / Lưu PDF', theme: 'Đổi giao diện', language: 'Tiếng Anh', footer: 'Dữ liệu minh họa • Chưa công bố hồ sơ cá nhân.',
  },
  en: {
    badge: 'SAMPLE PORTFOLIO · FICTIONAL PERSON',
    name: 'Example Professional',
    role: 'Business Development Specialist',
    intro: 'A sample layout for professional capabilities, experience and projects. All content is for testing only.',
    experience: 'Experience', skills: 'Skills', projects: 'Selected projects',
    items: ['Market development · Example job description', 'Operations management · Example job description'],
    abilities: ['Market research', 'Planning', 'Project coordination'],
    cases: ['Project A · Example business challenge', 'Project B · Example operations solution'],
    projectLabel: 'Project', print: 'Print / Save PDF', theme: 'Change theme', language: 'Vietnamese', footer: 'Illustrative data • No personal profile published.',
  },
};
export function buildPortfolioSeed(): Record<string, unknown> {
  return { isDemo: true, portfolio };
}
export function buildPortfolioFiles(spec: V400ProductSpecification): V400GeneratedFile[] {
  // The project label is not the sample person's name or a real CV. Encode
  // it as a JS string for the isolated preview and render as text, never HTML.
  const projectLabel = JSON.stringify(spec.productName).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hồ sơ mẫu</title><link rel="stylesheet" href="./styles.css"></head><body><header class="toolbar"><button id="lang" type="button">Tiếng Anh</button><button id="theme" type="button">Đổi giao diện</button><button id="print" type="button">In / Lưu PDF</button></header><main id="cv" class="cv" aria-live="polite"></main><script type="module" src="./app.js"></script></body></html>`;
  const css = `:root{--accent:#705927;--navy:#14253b;--bg:#edf0f4;--surface:#fff;--text:#18283e;--muted:#46576b}html.dark{--accent:#e8c77d;--bg:#091425;--surface:#14253b;--text:#f4f6f8;--muted:#c1cbd8}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 Arial,sans-serif}.toolbar{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px;max-width:900px;margin:auto;padding:16px}.toolbar button{min-height:44px;border:1px solid var(--accent);border-radius:6px;padding:8px 16px;background:var(--surface);color:var(--text);cursor:pointer;font:inherit}button:focus-visible{outline:3px solid var(--accent);outline-offset:3px}.cv{max-width:870px;margin:0 auto 32px;background:var(--surface);box-shadow:0 8px 36px #0002;overflow-wrap:anywhere}.hero{background:var(--navy);color:#fff;padding:36px 44px;border-bottom:5px solid #d6b76a}.project-label{font-size:.82rem;margin:12px 0 0;color:inherit}.badge{color:#f0d797;letter-spacing:.06em;font-size:.72rem;font-weight:bold}h1{font:700 clamp(1.8rem,5vw,3rem)/1.15 Georgia,serif;margin:12px 0 6px}h2{font:700 1.1rem/1.3 Georgia,serif;color:var(--accent);margin:0 0 12px}p{margin:0 0 10px}.body{padding:28px 44px;display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:24px}.wide{grid-column:1/-1}.items{margin:0;padding-left:20px}.items li{margin:0 0 8px}.footer{border-top:1px solid #a8adb8;padding:16px 44px;font-size:.8rem;color:var(--muted)}@media(max-width:600px){.cv{margin:0 12px 16px}.hero,.body,.footer{padding:20px}.body{grid-template-columns:1fr}.toolbar{justify-content:flex-start}.wide{grid-column:auto}}@page{size:A4;margin:13mm}@media print{html,html.dark{--accent:#705927;--bg:#fff;--surface:#fff;--text:#18283e;--muted:#46576b}body{background:#fff;font-size:10pt}.toolbar{display:none}.cv{margin:0;max-width:none;box-shadow:none}.hero{color:#18283e;background:#fff;padding:8mm 5mm;border-bottom:2px solid #705927}.badge{color:#705927}h1{font-size:24pt}.body{padding:6mm 5mm;gap:5mm;grid-template-columns:2fr 1fr}.footer{padding:4mm 5mm}.wide{grid-column:1/-1}section{break-inside:avoid}}`;
  const app = `const data = ${JSON.stringify(portfolio)};
const projectName = ${projectLabel};
let locale='vi';
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
const list=(title,items,wide=false)=>{const s=node('section','',wide?'wide':'');s.append(node('h2',title));const ul=node('ul','','items');items.forEach(v=>ul.append(node('li',v)));s.append(ul);return s;};
function render(){const d=data[locale];document.documentElement.lang=locale;document.title=projectName+' · '+d.name;const main=document.getElementById('cv');const hero=node('header','','hero');hero.append(node('p',d.badge,'badge'),node('p',d.projectLabel+': '+projectName,'project-label'),node('h1',d.name),node('p',d.role));const body=node('div','','body');const intro=node('section','','wide');intro.append(node('p',d.intro));body.append(intro,list(d.experience,d.items),list(d.skills,d.abilities),list(d.projects,d.cases,true));main.replaceChildren(hero,body,node('footer',d.footer,'footer'));document.getElementById('lang').textContent=d.language;document.getElementById('theme').textContent=d.theme;document.getElementById('print').textContent=d.print;}
document.getElementById('lang').onclick=()=>{locale=locale==='vi'?'en':'vi';render();};document.getElementById('theme').onclick=()=>document.documentElement.classList.toggle('dark');document.getElementById('print').onclick=()=>window.print();render();`;
  const server = `import http from 'node:http';import {readFile} from 'node:fs/promises';
const resources={'/':['index.html','text/html; charset=utf-8'],'/index.html':['index.html','text/html; charset=utf-8'],'/styles.css':['styles.css','text/css; charset=utf-8'],'/app.js':['app.js','application/javascript; charset=utf-8']};
export function createSandboxServer(){return http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'");if(req.method!=='GET'){res.writeHead(405);return res.end();}if(req.url==='/api/health'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ok:true,isDemo:true,readOnly:true}));}const target=resources[req.url];if(!target){res.writeHead(404);return res.end();}try{const content=await readFile(new URL('./public/'+target[0],import.meta.url));res.writeHead(200,{'Content-Type':target[1]});res.end(content);}catch{res.writeHead(500);res.end();}});}
`;
  const tests = `import test from 'node:test';import assert from 'node:assert/strict';import {createSandboxServer} from '../server.mjs';import {readFile} from 'node:fs/promises';
test('Portfolio API health and static read-only routes',async()=>{const server=createSandboxServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const url='http://127.0.0.1:'+server.address().port;const h=await fetch(url+'/api/health');assert.equal(h.status,200);assert.equal(h.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(await h.json(),{ok:true,isDemo:true,readOnly:true});assert.equal((await fetch(url+'/api/records')).status,404);assert.equal((await fetch(url+'/',{method:'POST'})).status,405);assert.match(await(await fetch(url+'/')).text(),/id="cv"/);}finally{server.close();}});
test('Portfolio uses A4 print CSS, bilingual data and no CRUD controls',async()=>{const css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');const js=await readFile(new URL('../public/app.js',import.meta.url),'utf8');assert.match(css,/@page\\{size:A4/);assert.match(css,/@media print/);assert.match(js,/window\\.print/);assert.match(js,/SAMPLE PORTFOLIO/);assert.match(js,/HỒ SƠ MẪU/);assert.doesNotMatch(js,/api\\/records|innerHTML/);});
`;
  return [
    {relativePath:'package.json',category:'config',content:JSON.stringify({name:'tth-personal-portfolio-demo',private:true,type:'module',scripts:{test:'node --test tests/app.test.mjs'}})},
    {relativePath:'public/index.html',category:'frontend',content:html},
    {relativePath:'public/styles.css',category:'frontend',content:css},
    {relativePath:'public/app.js',category:'frontend',content:app},
    {relativePath:'server.mjs',category:'backend',content:server},
    {relativePath:'tests/app.test.mjs',category:'test',content:tests},
    {relativePath:'README.md',category:'docs',content:'Synthetic personal portfolio. Read-only; no DB, credentials, or personal data. Browser Print / Save PDF uses A4 styles. Replace sample copy only with explicitly approved data.'},
  ];
}
