import React from 'react';
import {
  Award,
  BookOpen,
  CalendarClock,
  FileText,
  FolderOpen,
  HelpCircle,
  Link2,
  MessageSquare,
  Sparkles,
  Video,
} from 'lucide-react';
import { CourseSectionAccent, CourseSectionIconKey, CourseSectionItemType } from '../types';

export const COURSE_SECTION_ICONS: {
  id: CourseSectionIconKey;
  label: string;
  Icon: React.ElementType;
}[] = [
  { id: 'folder', label: 'Folder', Icon: FolderOpen },
  { id: 'book', label: 'Book', Icon: BookOpen },
  { id: 'video', label: 'Video', Icon: Video },
  { id: 'file', label: 'Document', Icon: FileText },
  { id: 'calendar', label: 'Schedule', Icon: CalendarClock },
  { id: 'link', label: 'Link', Icon: Link2 },
  { id: 'message', label: 'Doubts / Chat', Icon: MessageSquare },
  { id: 'sparkles', label: 'Special', Icon: Sparkles },
  { id: 'award', label: 'Rewards / Rank', Icon: Award },
  { id: 'help', label: 'FAQ / Guide', Icon: HelpCircle },
];

export const COURSE_SECTION_ACCENTS: {
  id: CourseSectionAccent;
  label: string;
  tint: string;
  dotClass: string;
}[] = [
  { id: 'indigo', label: 'Indigo', tint: 'bg-indigo-50 text-indigo-600', dotClass: 'bg-indigo-500' },
  { id: 'emerald', label: 'Emerald', tint: 'bg-emerald-50 text-emerald-600', dotClass: 'bg-emerald-500' },
  { id: 'sky', label: 'Sky', tint: 'bg-sky-50 text-sky-600', dotClass: 'bg-sky-500' },
  { id: 'amber', label: 'Amber', tint: 'bg-amber-50 text-amber-600', dotClass: 'bg-amber-500' },
  { id: 'rose', label: 'Rose', tint: 'bg-rose-50 text-rose-600', dotClass: 'bg-rose-500' },
  { id: 'slate', label: 'Slate', tint: 'bg-slate-100 text-slate-700', dotClass: 'bg-slate-500' },
];

export const COURSE_SECTION_ITEM_TYPES: {
  id: CourseSectionItemType;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'resource', label: 'PDF / File / Sheet', shortLabel: 'PDF / File' },
  { id: 'dpp', label: 'DPP Sheet (Quiz + PDF)', shortLabel: 'DPP Sheet' },
  { id: 'video', label: 'Video / Recorded Class', shortLabel: 'Video' },
  { id: 'note', label: 'Text Note / Guide', shortLabel: 'Text Note' },
  { id: 'link', label: 'External Link', shortLabel: 'Link' },
];

export const QUICK_SECTION_PRESETS: {
  title: string;
  subtitle: string;
  iconKey: CourseSectionIconKey;
  accentColor: CourseSectionAccent;
}[] = [
  {
    title: 'DPP Sheets',
    subtitle: 'Daily practice problems with PDF sheets & solutions',
    iconKey: 'file',
    accentColor: 'emerald',
  },
  {
    title: 'Formula Sheets',
    subtitle: 'Chapter-wise quick revision formulas & short notes',
    iconKey: 'sparkles',
    accentColor: 'indigo',
  },
  {
    title: 'Class Schedule',
    subtitle: 'Weekly timetable, planner & upcoming topics',
    iconKey: 'calendar',
    accentColor: 'amber',
  },
  {
    title: 'Doubt Sessions',
    subtitle: 'Dedicated doubt clearing videos & guidance notes',
    iconKey: 'message',
    accentColor: 'rose',
  },
  {
    title: 'Community & Links',
    subtitle: 'Official Telegram, WhatsApp & study group links',
    iconKey: 'link',
    accentColor: 'sky',
  },
];

export function getCourseSectionIcon(iconKey?: CourseSectionIconKey): React.ElementType {
  return COURSE_SECTION_ICONS.find(i => i.id === iconKey)?.Icon || FolderOpen;
}

export function getCourseSectionTint(accent?: CourseSectionAccent): string {
  return COURSE_SECTION_ACCENTS.find(a => a.id === accent)?.tint || 'bg-indigo-50 text-indigo-600';
}
