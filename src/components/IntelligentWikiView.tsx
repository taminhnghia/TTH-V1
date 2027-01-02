import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Search,
  Printer,
  Download,
  ExternalLink,
  HelpCircle,
  AlertTriangle,
  Copy,
  Check,
  X,
  ChevronRight,
  List,
} from 'lucide-react';
import { WIKI_CHAPTERS, WIKI_VERSION, type WikiChapter } from '../wikiData.ts';
import type { Lang, ModuleId } from '../types.ts';
import { tr } from '../i18n.ts';

function downloadTextBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }
}

function chapterToMarkdown(ch: WikiChapter): string {
  const lines: string[] = [
    `# ${ch.id}. ${ch.title}`,
    ``,
    `> Phiên bản cập nhật: V${ch.versionUpdated} | Chuyên mục: ${ch.category}`,
    `>`,
    `> ${ch.summary}`,
    ``,
  ];
  for (const s of ch.sections) {
    lines.push(`## ${s.heading}`, '', s.body, '');
    if (s.steps?.length) {
      for (const st of s.steps) lines.push(`- ${st}`);
      lines.push('');
    }
  }
  if (ch.samplePrompts?.length) {
    lines.push(`## Câu lệnh mẫu`, '');
    for (const p of ch.samplePrompts) lines.push(`- \`${p}\``);
    lines.push('');
  }
  if (ch.faq.length) {
    lines.push(`## FAQ`, '');
    for (const f of ch.faq) lines.push(`**${f.q}**`, f.a, '');
  }
  if (ch.troubleshooting.length) {
    lines.push(`## Xử lý lỗi`, '');
    for (const t of ch.troubleshooting) lines.push(`- **${t.issue}**: ${t.fix}`);
    lines.push('');
  }
  return lines.join('\n');
}

interface IntelligentWikiViewProps {
  lang: Lang;
  initialChapterId?: string;
  onNavigate?: (m: ModuleId) => void;
  onNotify?: (msg: string, tone?: 'info' | 'error') => void;
}

export const IntelligentWikiView: React.FC<IntelligentWikiViewProps> = ({
  lang,
  initialChapterId,
  onNavigate,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [activeId, setActiveId] = useState<string>(initialChapterId || 'W01');
  const [copiedPrompt, setCopiedPrompt] = useState<string | null>(null);

  const categories = useMemo(
    () => ['all', ...Array.from(new Set(WIKI_CHAPTERS.map((c) => c.category)))],
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WIKI_CHAPTERS.filter((c) => {
      if (category !== 'all' && c.category !== category) return false;
      if (!q) return true;
      const hay = [
        c.id,
        c.title,
        c.summary,
        c.category,
        ...c.sections.map((s) => `${s.heading} ${s.body} ${(s.steps || []).join(' ')}`),
        ...c.faq.map((f) => `${f.q} ${f.a}`),
        ...c.troubleshooting.map((t) => `${t.issue} ${t.fix}`),
        ...(c.samplePrompts || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query, category]);

  const activeChapter = useMemo(() => {
    return (
      filtered.find((c) => c.id === activeId) ||
      WIKI_CHAPTERS.find((c) => c.id === activeId) ||
      filtered[0] ||
      WIKI_CHAPTERS[0]
    );
  }, [activeId, filtered]);

  const handleCopyPrompt = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(text);
      onNotify?.(tr(lang, 'Đã sao chép câu lệnh mẫu.', 'Copied sample prompt.'));
      setTimeout(() => setCopiedPrompt(null), 1800);
    } catch {
      onNotify?.(tr(lang, 'Không thể sao chép tự động.', 'Clipboard unavailable.'), 'error');
    }
  };

  const handleExportChapterMd = () => {
    downloadTextBlob(
      `tth-wiki-${activeChapter.id.toLowerCase()}-v${WIKI_VERSION}.md`,
      chapterToMarkdown(activeChapter),
      'text/markdown; charset=utf-8'
    );
    onNotify?.(`Đã xuất ${activeChapter.id} (.md).`);
  };

  const handleExportFullMd = () => {
    const header = [
      `# TIM TECH HUB — Intelligent Wiki (W01–W20)`,
      ``,
      `> Phiên bản: V${WIKI_VERSION} · Tổng số chuyên mục: ${WIKI_CHAPTERS.length}`,
      ``,
      `## Mục lục`,
      ``,
      ...WIKI_CHAPTERS.map((c) => `- **${c.id}**: ${c.title}`),
      ``,
      `---`,
      ``,
    ].join('\n');
    const body = WIKI_CHAPTERS.map((c) => chapterToMarkdown(c)).join('\n---\n\n');
    downloadTextBlob(
      `tth-intelligent-wiki-full-v${WIKI_VERSION}.md`,
      `${header}${body}`,
      'text/markdown; charset=utf-8'
    );
    onNotify?.(tr(lang, `Đã xuất toàn bộ ${WIKI_CHAPTERS.length} chuyên mục (.md).`, `Exported all ${WIKI_CHAPTERS.length} chapters (.md).`));
  };

  const handleExportFullJson = () => {
    downloadTextBlob(
      `tth-intelligent-wiki-v${WIKI_VERSION}.json`,
      JSON.stringify({ version: WIKI_VERSION, count: WIKI_CHAPTERS.length, chapters: WIKI_CHAPTERS }, null, 2),
      'application/json; charset=utf-8'
    );
    onNotify?.('Đã xuất toàn bộ Wiki (W01–W20) dạng JSON.');
  };

  return (
    <div className="space-y-4">
      {/* Header & actions */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:border-none print:p-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#0B1E3B] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tr(lang, `Intelligent Wiki (W01–W20) · V${WIKI_VERSION}`, `Intelligent Wiki (W01–W20) · V${WIKI_VERSION}`)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  lang,
                  'Cẩm nang sống đồng bộ đúng chức năng thật của hệ thống — tìm kiếm nhanh, mục lục, FAQ, xử lý lỗi, in & xuất tài liệu.',
                  'Truthful documentation aligned with real live features — search, TOC, FAQ, troubleshooting, print & export.'
                )}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {tr(lang, 'In / Xuất PDF', 'Print / PDF')}
          </button>
          <button
            type="button"
            onClick={handleExportChapterMd}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {tr(lang, `Xuất ${activeChapter.id} (.md)`, `Export ${activeChapter.id} (.md)`)}
          </button>
          <button
            type="button"
            onClick={handleExportFullMd}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {tr(lang, 'Xuất toàn bộ (.md)', 'Export All (.md)')}
          </button>
          <button
            type="button"
            onClick={handleExportFullJson}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] text-white px-3 py-1.5 text-xs font-medium hover:bg-[#142d56] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {tr(lang, 'Xuất cả 20 mục (.json)', 'Export all 20 (.json)')}
          </button>
        </div>
      </div>

      {/* Search & category strip */}
      <div className="flex flex-col sm:flex-row gap-2 print:hidden">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr(lang, 'Tìm trong 20 chuyên mục (ví dụ: Deep Scan, 409, Neon, 95/100)...', 'Search 20 chapters...')}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B1E3B]/20"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                category === cat
                  ? 'bg-[#0B1E3B] text-white border-[#0B1E3B]'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cat === 'all' ? tr(lang, `Tất cả (${WIKI_CHAPTERS.length})`, `All (${WIKI_CHAPTERS.length})`) : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3-column layout: Chapter list | Article | Sticky TOC */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left chapter list */}
        <aside className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 max-h-[68vh] overflow-y-auto print:hidden">
          {filtered.length === 0 ? (
            <div className="p-4 text-xs text-slate-500 text-center">
              {tr(lang, 'Không tìm thấy chuyên mục phù hợp.', 'No matching chapter found.')}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((ch) => {
                const isActive = ch.id === activeChapter.id;
                return (
                  <li key={ch.id}>
                    <button
                      type="button"
                      onClick={() => setActiveId(ch.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-start gap-2 cursor-pointer ${
                        isActive
                          ? 'bg-[#0B1E3B] text-white font-medium'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                        {ch.id}
                      </span>
                      <span className="line-clamp-2 leading-snug">{ch.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Center article */}
        <article className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 print:col-span-12 print:border-none">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-mono font-semibold text-[#0B1E3B] dark:text-blue-300 bg-[#0B1E3B]/10 dark:bg-blue-900/30 px-2 py-0.5 rounded">
                {activeChapter.id}
              </span>
              <span className="text-slate-500 dark:text-slate-400">{activeChapter.category}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-slate-500">V{activeChapter.versionUpdated}</span>
            </div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{activeChapter.title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">{activeChapter.summary}</p>
            {activeChapter.linkedModules.length > 0 && onNavigate && (
              <div className="flex flex-wrap gap-2 pt-1 print:hidden">
                {activeChapter.linkedModules.map((lm) => (
                  <button
                    key={`${lm.id}-${lm.label}`}
                    type="button"
                    onClick={() => onNavigate(lm.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#0B1E3B]/20 dark:border-blue-700/50 bg-[#0B1E3B]/5 dark:bg-blue-900/20 px-2.5 py-1 text-[11px] font-medium text-[#0B1E3B] dark:text-blue-300 hover:bg-[#0B1E3B]/10 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    {lm.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeChapter.sections.map((sec) => (
            <section key={sec.id} id={`wiki-sec-${sec.id}`} className="space-y-2 scroll-mt-4">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{sec.heading}</h4>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{sec.body}</p>
              {sec.steps && sec.steps.length > 0 && (
                <ol className="space-y-1.5 pl-4 list-decimal text-xs text-slate-700 dark:text-slate-300">
                  {sec.steps.map((st, idx) => (
                    <li key={idx} className="leading-relaxed">{st}</li>
                  ))}
                </ol>
              )}
            </section>
          ))}

          {activeChapter.samplePrompts && activeChapter.samplePrompts.length > 0 && (
            <section id="wiki-sec-prompts" className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr(lang, 'Câu lệnh mẫu sẵn dùng', 'Ready-to-use Sample Prompts')}
              </h4>
              <div className="space-y-2">
                {activeChapter.samplePrompts.map((prompt) => (
                  <div
                    key={prompt}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 flex items-start justify-between gap-3"
                  >
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">{prompt}</p>
                    <button
                      type="button"
                      onClick={() => handleCopyPrompt(prompt)}
                      className="shrink-0 inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer print:hidden"
                    >
                      {copiedPrompt === prompt ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      {copiedPrompt === prompt ? 'Đã chép' : 'Chép'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeChapter.faq.length > 0 && (
            <section id="wiki-sec-faq" className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[#0B1E3B] dark:text-blue-300" />
                FAQ
              </h4>
              <div className="space-y-2">
                {activeChapter.faq.map((f, i) => (
                  <div key={i} className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3 space-y-1">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">{f.q}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">{f.a}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeChapter.troubleshooting.length > 0 && (
            <section id="wiki-sec-trouble" className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                {tr(lang, 'Xử lý lỗi', 'Troubleshooting')}
              </h4>
              <div className="space-y-2">
                {activeChapter.troubleshooting.map((t, i) => (
                  <div key={i} className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-3 text-xs">
                    <span className="font-semibold text-amber-900 dark:text-amber-200">{t.issue}: </span>
                    <span className="text-amber-800 dark:text-amber-300">{t.fix}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </article>

        {/* Right sticky Table of Contents */}
        <aside className="lg:col-span-2 hidden lg:block print:hidden">
          <div className="sticky top-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <List className="w-3.5 h-3.5" />
              {tr(lang, 'Mục lục', 'Contents')}
            </div>
            <ul className="space-y-1 text-xs">
              {activeChapter.sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#wiki-sec-${s.id}`}
                    className="flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#0B1E3B] dark:hover:text-blue-300 py-0.5"
                  >
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                    <span className="truncate">{s.heading}</span>
                  </a>
                </li>
              ))}
              {activeChapter.samplePrompts?.length ? (
                <li>
                  <a href="#wiki-sec-prompts" className="flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#0B1E3B] py-0.5">
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                    <span>Câu lệnh mẫu</span>
                  </a>
                </li>
              ) : null}
              {activeChapter.faq.length > 0 && (
                <li>
                  <a href="#wiki-sec-faq" className="flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#0B1E3B] py-0.5">
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                    <span>FAQ</span>
                  </a>
                </li>
              )}
              {activeChapter.troubleshooting.length > 0 && (
                <li>
                  <a href="#wiki-sec-trouble" className="flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#0B1E3B] py-0.5">
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                    <span>Xử lý lỗi</span>
                  </a>
                </li>
              )}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
};

interface WikiHelpDrawerProps {
  open: boolean;
  chapter: WikiChapter;
  lang: Lang;
  onClose: () => void;
  onOpenFullWiki: (chapterId: string) => void;
}

export const WikiHelpDrawer: React.FC<WikiHelpDrawerProps> = ({
  open,
  chapter,
  lang,
  onClose,
  onOpenFullWiki,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]" onClick={onClose}>
      <div
        className="w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-[#0B1E3B] text-white">
          <div className="min-w-0">
            <div className="text-[11px] font-mono opacity-80">
              {tr(lang, `Trợ giúp theo ngữ cảnh · ${chapter.id}`, `Contextual Help · ${chapter.id}`)}
            </div>
            <div className="text-sm font-semibold truncate">{chapter.title}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trợ giúp"
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{chapter.summary}</p>
          {chapter.sections.map((s) => (
            <div key={s.id} className="space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-white">{s.heading}</div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{s.body}</p>
              {s.steps && (
                <ol className="list-decimal pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {s.steps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
              )}
            </div>
          ))}
          {chapter.faq.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="font-semibold text-slate-900 dark:text-white">FAQ</div>
              {chapter.faq.map((f, i) => (
                <div key={i} className="rounded bg-slate-50 dark:bg-slate-800/60 p-2.5 space-y-0.5">
                  <div className="font-medium text-slate-800 dark:text-slate-100">{f.q}</div>
                  <div className="text-slate-600 dark:text-slate-300">{f.a}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono text-slate-400">Wiki V{WIKI_VERSION}</span>
          <button
            type="button"
            onClick={() => {
              onOpenFullWiki(chapter.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] text-white px-3 py-1.5 text-xs font-medium hover:bg-[#142d56] cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {tr(lang, 'Mở đầy đủ trong Intelligent Wiki', 'Open in Intelligent Wiki')}
          </button>
        </div>
      </div>
    </div>
  );
};
