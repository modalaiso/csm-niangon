import type { SmsNotificationCategory } from "@prisma/client";

export const SMS_NOTIFICATION_CATEGORIES = [
  "NEWS",
  "ANNOUNCEMENT",
  "IMPORTANT_INFO",
  "OFFICIAL_COMMUNIQUE",
  "SCHEDULE_CHANGE",
  "SCHOOL_CALENDAR",
  "URGENT",
  "RESULTS",
  "ACCOUNT_SECURITY",
] as const satisfies readonly SmsNotificationCategory[];

export const SMS_CATEGORY_LABELS: Record<SmsNotificationCategory, string> = {
  NEWS: "Actualités",
  ANNOUNCEMENT: "Annonces scolaires",
  IMPORTANT_INFO: "Informations importantes",
  OFFICIAL_COMMUNIQUE: "Communiqués officiels",
  SCHEDULE_CHANGE: "Changements d'emploi du temps",
  SCHOOL_CALENDAR: "Calendrier scolaire",
  URGENT: "Informations urgentes",
  RESULTS: "Résultats scolaires",
  ACCOUNT_SECURITY: "Sécurité du compte",
};
