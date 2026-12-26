import { id as shellId, en as shellEn } from './messages/shell';
import { id as dashboardId, en as dashboardEn } from './messages/dashboard';
import { id as composerId, en as composerEn } from './messages/composer';
import { id as notesId, en as notesEn } from './messages/notes';
import { id as pagesId, en as pagesEn } from './messages/pages';

export const MESSAGES = {
  id: { ...shellId, ...dashboardId, ...composerId, ...notesId, ...pagesId },
  en: { ...shellEn, ...dashboardEn, ...composerEn, ...notesEn, ...pagesEn },
} as const;

export type TranslationKey = keyof typeof MESSAGES.id;
