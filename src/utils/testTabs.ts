import { ManagedTest, TestTabId, TestTabItemConfig, TestTabsConfig } from '../types';

export const DEFAULT_TEST_TABS_CONFIG: TestTabsConfig = {
  id: 'testTabs',
  fullLabel: 'Mock (Full Syllabus)',
  fullEnabled: true,
  fullOrder: 1,
  partLabel: 'Part Test',
  partEnabled: true,
  partOrder: 2,
  subjectLabel: 'Subject Wise',
  subjectEnabled: true,
  subjectOrder: 3,
  chapterLabel: 'Chapter Wise',
  chapterEnabled: true,
  chapterOrder: 4,
};

export const TAB_ID_TO_CATEGORY: Record<TestTabId, ManagedTest['category']> = {
  full: 'Full Test',
  part: 'Part Test',
  subject: 'Subject Test',
  chapter: 'Chapter Test',
};

export const CATEGORY_TO_TAB_ID: Partial<Record<ManagedTest['category'], TestTabId>> = {
  'Full Test': 'full',
  'Part Test': 'part',
  'Subject Test': 'subject',
  'Chapter Test': 'chapter',
};

export function testTabsConfigToList(config?: Partial<TestTabsConfig> | null): TestTabItemConfig[] {
  const merged: TestTabsConfig = {
    ...DEFAULT_TEST_TABS_CONFIG,
    ...(config || {}),
    id: 'testTabs',
  };
  const items: TestTabItemConfig[] = [
    { id: 'full', label: merged.fullLabel.trim() || 'Mock (Full Syllabus)', enabled: merged.fullEnabled !== false, order: merged.fullOrder || 1 },
    { id: 'part', label: merged.partLabel.trim() || 'Part Test', enabled: merged.partEnabled !== false, order: merged.partOrder || 2 },
    { id: 'subject', label: merged.subjectLabel.trim() || 'Subject Wise', enabled: merged.subjectEnabled !== false, order: merged.subjectOrder || 3 },
    { id: 'chapter', label: merged.chapterLabel.trim() || 'Chapter Wise', enabled: merged.chapterEnabled !== false, order: merged.chapterOrder || 4 },
  ];
  return items.sort((a, b) => a.order - b.order);
}

export function testTabListToConfig(items: TestTabItemConfig[]): Omit<TestTabsConfig, 'updatedAt'> {
  const byId = new Map(items.map(it => [it.id, it]));
  const clampOrder = (n: number, fallback: number) =>
    Math.max(1, Math.min(4, Math.round(Number(n) || fallback)));
  const safeLabel = (val: string | undefined, fallback: string) => {
    const trimmed = (val || '').trim().slice(0, 40);
    return trimmed.length >= 2 ? trimmed : fallback;
  };
  const full = byId.get('full');
  const part = byId.get('part');
  const subject = byId.get('subject');
  const chapter = byId.get('chapter');
  return {
    id: 'testTabs',
    fullLabel: safeLabel(full?.label, DEFAULT_TEST_TABS_CONFIG.fullLabel),
    fullEnabled: full ? Boolean(full.enabled) : true,
    fullOrder: clampOrder(full?.order ?? 1, 1),
    partLabel: safeLabel(part?.label, DEFAULT_TEST_TABS_CONFIG.partLabel),
    partEnabled: part ? Boolean(part.enabled) : true,
    partOrder: clampOrder(part?.order ?? 2, 2),
    subjectLabel: safeLabel(subject?.label, DEFAULT_TEST_TABS_CONFIG.subjectLabel),
    subjectEnabled: subject ? Boolean(subject.enabled) : true,
    subjectOrder: clampOrder(subject?.order ?? 3, 3),
    chapterLabel: safeLabel(chapter?.label, DEFAULT_TEST_TABS_CONFIG.chapterLabel),
    chapterEnabled: chapter ? Boolean(chapter.enabled) : true,
    chapterOrder: clampOrder(chapter?.order ?? 4, 4),
  };
}
