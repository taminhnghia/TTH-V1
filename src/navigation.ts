import type React from 'react';
import {
  LayoutDashboard,
  Sparkles,
  FolderKanban,
  Code2,
  Server,
  HardDrive,
  Activity,
  Megaphone,
  BookOpen,
  ShieldCheck,
  Factory,
  Bot,
  BookMarked,
  Workflow,
  FolderGit2,
  Layers,
  GitBranch,
  Globe,
  FlaskConical,
  ClipboardCheck,
  UserCog,
  Wand2,
  KeyRound,
  Database,
  CreditCard,
  Wallet,
  ScrollText,
  ShieldAlert,
  Rocket,
  UserCheck,
  Lock,
  Grid2x2,
  Share2,
  Blocks,
} from 'lucide-react';
import type { ModuleId } from './types.ts';

export type NavGroupId =
  | 'executive'
  | 'ai'
  | 'projects'
  | 'dev'
  | 'infra'
  | 'resources'
  | 'ops'
  | 'media'
  | 'knowledge'
  | 'admin';

export interface NavItemDef {
  id: ModuleId;
  icon: React.ComponentType<{ className?: string }>;
}

export interface NavGroupDef {
  id: NavGroupId;
  code: string;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
  descriptionEn: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultModule: ModuleId;
  items: NavItemDef[];
}

/**
 * V3.8.2.1: Exactly 10 Functional Centers (Arcade Dashboard + Accordion Navigation)
 * organizing ALL 30 existing workspace routes with zero dropped modules.
 */
export const NAV_GROUPS_10: NavGroupDef[] = [
  {
    id: 'executive',
    code: '01',
    labelVi: 'Trung tâm điều hành',
    labelEn: 'Executive Center',
    descriptionVi: 'Tổng quan hệ sinh thái, One Command, cổng phê duyệt GATE 01–04 và cảnh báo quan trọng.',
    descriptionEn: 'Ecosystem overview, One Command, GATE 01–04 approvals, and critical alerts.',
    icon: LayoutDashboard,
    defaultModule: 'overview',
    items: [
      { id: 'overview', icon: LayoutDashboard },
      { id: 'approvals', icon: ShieldAlert },
      { id: 'release_center', icon: Rocket },
    ],
  },
  {
    id: 'ai',
    code: '02',
    labelVi: 'Trung tâm AI',
    labelEn: 'AI Center',
    descriptionVi: 'Xưởng phần mềm AI, 18 AI Agent, Prompt Engine & Diff, Fix Engine, Dev Gateway và Cost Control.',
    descriptionEn: 'AI Software Factory, 18 AI Agents, Prompt Engine, Fix Engine, Dev Gateway, and AI Cost Control.',
    icon: Sparkles,
    defaultModule: 'factory',
    items: [
      { id: 'factory', icon: Factory },
      { id: 'ai_ops', icon: Bot },
      { id: 'workflows', icon: Workflow },
    ],
  },
  {
    id: 'projects',
    code: '03',
    labelVi: 'Trung tâm dự án',
    labelEn: 'Projects Center',
    descriptionVi: 'Danh mục 44 hồ sơ Project 360, tiến độ, kiểm toán kỹ thuật, Go Live và dự án lưu trữ.',
    descriptionEn: '44 Project 360 records, portfolio progress, technical audits, Go Live readiness, and templates.',
    icon: FolderKanban,
    defaultModule: 'portfolio',
    items: [
      { id: 'portfolio', icon: FolderGit2 },
      { id: 'projects', icon: FolderKanban },
      { id: 'readiness', icon: ClipboardCheck },
      { id: 'templates', icon: Layers },
    ],
  },
  {
    id: 'dev',
    code: '04',
    labelVi: 'Trung tâm phát triển',
    labelEn: 'Development Center',
    descriptionVi: 'GitHub, đồng bộ AIS, quản lý mã nguồn, CI/CD, kiểm thử và quản lý phiên bản.',
    descriptionEn: 'GitHub, AIS sync, source code management, CI/CD, testing, and version control.',
    icon: Code2,
    defaultModule: 'github',
    items: [
      { id: 'github', icon: GitBranch },
      { id: 'testing', icon: FlaskConical },
    ],
  },
  {
    id: 'infra',
    code: '05',
    labelVi: 'Trung tâm hạ tầng',
    labelEn: 'Infrastructure Center',
    descriptionVi: 'Vercel, Supabase, Neon PostgreSQL (LAB), Firebase, Gemini, tên miền và One-Time Setup.',
    descriptionEn: 'Vercel, Supabase, Neon LAB, Firebase, Gemini, domains, and One-Time Setup.',
    icon: Server,
    defaultModule: 'database',
    items: [
      { id: 'vercel', icon: Globe },
      { id: 'database', icon: Database },
      { id: 'payments', icon: CreditCard },
      { id: 'auto_config', icon: Sparkles },
      { id: 'wizard', icon: Wand2 },
      { id: 'service_accounts', icon: UserCog },
      { id: 'env_vars', icon: KeyRound },
    ],
  },
  {
    id: 'resources',
    code: '06',
    labelVi: 'Trung tâm tài nguyên',
    labelEn: 'Resources Center',
    descriptionVi: 'Kho tài nguyên, dọn dẹp an toàn, Deep Evidence Scan, Dry-run, phê duyệt và kiểm soát chi phí.',
    descriptionEn: 'Resource inventory, safe cleanup, Deep Evidence Scan, Dry-run, approvals, and cost control.',
    icon: Blocks,
    defaultModule: 'services',
    items: [
      { id: 'services', icon: Blocks },
      { id: 'costs', icon: Wallet },
    ],
  },
  {
    id: 'ops',
    code: '07',
    labelVi: 'Trung tâm vận hành',
    labelEn: 'Operations Center',
    descriptionVi: 'Giám sát hệ thống, kiểm tra sức khỏe, xử lý sự cố, lịch vận hành và nhật ký kiểm toán.',
    descriptionEn: 'System monitoring, health checks, incident handling, schedules, and audit logs.',
    icon: Activity,
    defaultModule: 'ops_center',
    items: [
      { id: 'ops_center', icon: Activity },
      { id: 'audit', icon: ScrollText },
    ],
  },
  {
    id: 'media',
    code: '08',
    labelVi: 'Trung tâm truyền thông',
    labelEn: 'Media & Content Center',
    descriptionVi: 'Quản lý nội dung, kênh truyền thông, lịch xuất bản và quy trình nội dung AI.',
    descriptionEn: 'Content management, social channels, publishing schedule, and AI content workflows.',
    icon: Megaphone,
    defaultModule: 'socivi',
    items: [{ id: 'socivi', icon: Share2 }],
  },
  {
    id: 'knowledge',
    code: '09',
    labelVi: 'Trung tâm tri thức',
    labelEn: 'Knowledge Center',
    descriptionVi: 'Wiki, kho tài liệu, kho Drive, SOP, hướng dẫn sử dụng và kho tri thức AI.',
    descriptionEn: 'Wiki, documentation, Drive registry, SOPs, guides, and AI knowledge base.',
    icon: BookOpen,
    defaultModule: 'knowledge_base',
    items: [
      { id: 'knowledge_base', icon: BookMarked },
      { id: 'docs', icon: BookOpen },
      { id: 'drive_registry', icon: HardDrive },
    ],
  },
  {
    id: 'admin',
    code: '10',
    labelVi: 'Trung tâm quản trị',
    labelEn: 'Administration Center',
    descriptionVi: 'Người dùng, phân quyền RBAC, bảo mật, cấu hình hệ thống và danh mục phân hệ.',
    descriptionEn: 'Users, RBAC permissions, security, system settings, and module catalog.',
    icon: ShieldCheck,
    defaultModule: 'identity',
    items: [
      { id: 'identity', icon: UserCheck },
      { id: 'security', icon: Lock },
      { id: 'modules_catalog', icon: Grid2x2 },
    ],
  },
];

// Backward-compatible export alias for any consumer referencing NAV_GROUPS_8
export const NAV_GROUPS_8 = NAV_GROUPS_10;

const ALL_MODULE_IDS = new Set<string>(
  NAV_GROUPS_10.flatMap((g) => g.items.map((i) => i.id))
);

export function findGroupByModule(moduleId: ModuleId): NavGroupDef {
  return (
    NAV_GROUPS_10.find((g) => g.items.some((i) => i.id === moduleId)) ||
    NAV_GROUPS_10[0]
  );
}

export function isValidModuleId(raw: string): raw is ModuleId {
  return ALL_MODULE_IDS.has(raw);
}
