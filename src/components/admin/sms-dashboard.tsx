"use client";

import type {
  SmsAudienceType,
  SmsCampaignStatus,
  SmsNotificationCategory,
  SmsParentRelation,
  SmsRecipientStatus,
  SmsVerificationStatus,
} from "@prisma/client";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  LoaderCircle,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Trash2,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import {
  cancelSmsCampaign,
  commitSmsImport,
  createSmsCampaign,
  deleteSmsParentContact,
  getSmsCampaignRecipients,
  previewSmsAudience,
  previewSmsImport,
  queueSmsCampaign,
  refreshOrangeSmsCredits,
  removeSmsParentStudentAssociation,
  requestSmsContactVerification,
  retryFailedSmsRecipients,
  saveSmsParentContact,
  updateSmsNotificationSettings,
  verifySmsContact,
} from "@/app/actions/sms";
import {
  SMS_CATEGORY_LABELS,
  SMS_NOTIFICATION_CATEGORIES,
} from "@/lib/sms/constants";
import { cn } from "@/lib/utils";

type ContactRow = {
  id: string;
  displayName: string | null;
  originalPhone: string;
  normalizedPhone: string;
  relation: SmsParentRelation;
  smsEnabled: boolean;
  consentAt: Date | null;
  verification: SmsVerificationStatus;
  verifiedAt: Date | null;
  students: Array<{
    studentId: string;
    relation: SmsParentRelation;
    smsEnabled: boolean;
    student: { displayName: string; className: string };
  }>;
  preferences: Array<{ category: SmsNotificationCategory }>;
};

type CampaignRow = {
  id: string;
  title: string;
  content: string;
  audienceType: SmsAudienceType;
  status: SmsCampaignStatus;
  selectedCount: number;
  uniqueCount: number;
  sentCount: number;
  successCount: number;
  failedCount: number;
  uncertainCount: number;
  invalidCount: number;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  createdBy: { prenom: string; nom: string };
};

type StudentOption = { id: string; displayName: string; className: string };
type ClassOption = { id: string; name: string; level: string | null };
type UserOption = { id: string; nom: string; prenom: string; classe: string };

interface SmsDashboardProps {
  campaigns: CampaignRow[];
  contacts: ContactRow[];
  students: StudentOption[];
  classes: ClassOption[];
  optedInUsers: UserOption[];
  settings: Record<SmsNotificationCategory, boolean>;
  provider: {
    configured: boolean;
    creditBalance: number | null;
    creditUpdatedAt: Date | null;
    creditExpiresAt: Date | null;
    ratePerMinute: number;
    senderNameConfigured: boolean;
  };
  monthlyLogs: Array<{ status: SmsRecipientStatus; count: number }>;
  campaignCount: number;
  contactCount: number;
}

type Tab = "overview" | "campaigns" | "contacts" | "settings";
type ImportRow = {
  studentName: string;
  className: string;
  parentName: string;
  phone: string;
  relation: SmsParentRelation;
};
type ImportPreviewRow = ImportRow & {
  rowNumber: number;
  normalizedPhone: string | null;
  errorReason: string | null;
  warning: string | null;
};

type SelectionOption = { id: string; label: string };

function getSelectionValues(
  audienceType: SmsAudienceType,
  classes: ClassOption[],
  students: StudentOption[],
  users: UserOption[],
): SelectionOption[] {
  if (audienceType === "CLASS") {
    return classes.map((item) => ({
      id: item.id,
      label: item.level ? `${item.name} — ${item.level}` : item.name,
    }));
  }
  if (audienceType === "GROUP" || audienceType === "STUDENT_PARENTS") {
    return students.map((item) => ({
      id: item.id,
      label: `${item.displayName} — ${item.className}`,
    }));
  }
  return users.map((item) => ({
    id: item.id,
    label: `${item.prenom} ${item.nom} — ${item.classe}`,
  }));
}

function getAudienceSelectionLabel(audienceType: SmsAudienceType) {
  if (audienceType === "CLASS") {
    return "Classes concernées (sélection multiple)";
  }
  if (audienceType === "TARGETED_USERS") {
    return "Utilisateurs ayant activé les SMS";
  }
  return "Élèves concernés (sélection multiple)";
}

function getContactSaveErrorMessage(error?: string) {
  if (error === "duplicate") return "Impossible d'enregistrer le contact.";
  if (error === "incomplete") {
    return "Le numéro ivoirien est incomplet ou invalide.";
  }
  if (error === "wrong_country") {
    return "Seuls les numéros +225 sont pris en charge.";
  }
  return "Vérifiez les informations du contact.";
}

function getContactVerificationLabel(verification: SmsVerificationStatus) {
  if (verification === "VERIFIED") return "Vérifié";
  if (verification === "PENDING") return "Vérification en attente";
  return "Non vérifié";
}

function getContactSaveButtonLabel(pending: boolean, editing: boolean) {
  if (pending) return "Enregistrement…";
  if (editing) return "Enregistrer";
  return "Ajouter le contact";
}

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "overview", label: "Vue générale" },
  { id: "campaigns", label: "Campagnes" },
  { id: "contacts", label: "Contacts" },
  { id: "settings", label: "Paramètres" },
];

const AUDIENCE_LABELS: Record<SmsAudienceType, string> = {
  ALL_PARENTS: "Tous les parents",
  ALL_STUDENTS: "Tous les élèves et responsables associés",
  CLASS: "Une ou plusieurs classes",
  GROUP: "Un groupe d'élèves",
  STUDENT_PARENTS: "Parents d'élèves sélectionnés",
  TARGETED_USERS: "Utilisateurs ciblés",
  MANUAL: "Numéros saisis manuellement",
};

const STATUS_LABELS: Record<SmsCampaignStatus, string> = {
  DRAFT: "Brouillon",
  WAITING: "En attente",
  RUNNING: "En cours",
  COMPLETED: "Terminée",
  PARTIAL: "Partielle",
  FAILED: "Échec",
  CANCELLED: "Annulée",
};

const RECIPIENT_STATUS_LABELS: Record<SmsRecipientStatus, string> = {
  QUEUED: "En attente",
  SENDING: "Envoi en cours",
  SENT: "Accepté par Orange",
  FAILED: "Échec",
  UNCERTAIN: "Résultat incertain",
  CANCELLED: "Annulé",
  INVALID: "Numéro rejeté",
};

const RELATION_LABELS: Record<SmsParentRelation, string> = {
  FATHER: "Père",
  MOTHER: "Mère",
  GUARDIAN: "Tuteur",
  OTHER: "Autre responsable",
};

const STATUS_STYLE: Record<SmsCampaignStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  WAITING: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  RUNNING: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  COMPLETED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  PARTIAL: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  FAILED: "bg-destructive/10 text-destructive",
  CANCELLED: "bg-muted text-muted-foreground",
};

function formatDate(value: Date | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Abidjan",
  }).format(new Date(value));
}

function parseRelation(value: string): SmsParentRelation {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (normalized.includes("pere") || normalized.includes("father")) {
    return "FATHER";
  }
  if (normalized.includes("mere") || normalized.includes("mother")) {
    return "MOTHER";
  }
  if (
    normalized.includes("tuteur") ||
    normalized.includes("guardian") ||
    normalized.includes("responsable")
  ) {
    return "GUARDIAN";
  }
  return "OTHER";
}

function parseDelimitedRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"' && quoted && text[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (!quoted && character === delimiter) {
      row.push(value.trim());
      value = "";
    } else if (!quoted && (character === "\n" || character === "\r")) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(value.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }
  row.push(value.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function parseCsv(text: string): ImportRow[] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
      ? ";"
      : ",";
  const rows = parseDelimitedRows(text, delimiter);
  if (rows.length < 2)
    throw new Error("Le CSV doit contenir un en-tête et au moins une ligne.");

  const normalizeHeader = (header: string) =>
    header
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const headers = rows[0].map(normalizeHeader);
  const column = (options: string[]) =>
    headers.findIndex((header) => options.includes(header));
  const studentIndex = column([
    "nomeleve",
    "eleve",
    "student",
    "studentname",
    "nomdeleve",
  ]);
  const classIndex = column(["classe", "class", "className".toLowerCase()]);
  const parentIndex = column([
    "nomparent",
    "parent",
    "responsable",
    "parentname",
  ]);
  const phoneIndex = column([
    "telephone",
    "phone",
    "numero",
    "numerodetelephone",
  ]);
  const relationIndex = column(["relation", "typerelation", "lien"]);
  if (
    [studentIndex, classIndex, parentIndex, phoneIndex].some(
      (index) => index < 0,
    )
  ) {
    throw new Error(
      "En-têtes attendus : nom_eleve, classe, nom_parent, telephone, relation.",
    );
  }

  return rows.slice(1).map((cells) => ({
    studentName: cells[studentIndex] ?? "",
    className: cells[classIndex] ?? "",
    parentName: cells[parentIndex] ?? "",
    phone: cells[phoneIndex] ?? "",
    relation: parseRelation(
      relationIndex >= 0 ? (cells[relationIndex] ?? "") : "",
    ),
  }));
}

function SelectionList({
  values,
  selected,
  onChange,
  label,
}: Readonly<{
  values: Array<{ id: string; label: string }>;
  selected: string[];
  onChange: (selected: string[]) => void;
  label: string;
}>) {
  return (
    <select
      multiple
      aria-label={label}
      value={selected}
      onChange={(event) =>
        onChange(
          Array.from(
            event.currentTarget.selectedOptions,
            (option) => option.value,
          ),
        )
      }
      className="min-h-28 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
    >
      {values.map((value) => (
        <option key={value.id} value={value.id}>
          {value.label}
        </option>
      ))}
    </select>
  );
}

function Metric({
  label,
  value,
  detail,
  icon: Icon,
}: Readonly<{
  label: string;
  value: string | number;
  detail: string;
  icon: typeof Users;
}>) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
        </div>
        <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

export function SmsDashboard(props: Readonly<SmsDashboardProps>) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creditBalance, setCreditBalance] = useState(
    props.provider.creditBalance,
  );
  const [creditExpiresAt, setCreditExpiresAt] = useState(
    props.provider.creditExpiresAt,
  );
  const [settings, setSettings] = useState(props.settings);
  const [search, setSearch] = useState("");

  const monthSent =
    props.monthlyLogs.find((item) => item.status === "SENT")?.count ?? 0;
  const terminalCount = props.monthlyLogs
    .filter((item) => ["SENT", "FAILED", "UNCERTAIN"].includes(item.status))
    .reduce((total, item) => total + item.count, 0);
  const successRate = terminalCount
    ? `${Math.round((monthSent / terminalCount) * 100)} %`
    : "—";

  const visibleContacts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    if (!query) return props.contacts;
    return props.contacts.filter((contact) =>
      [
        contact.displayName,
        contact.originalPhone,
        contact.normalizedPhone,
        ...contact.students.flatMap((link) => [
          link.student.displayName,
          link.student.className,
        ]),
      ]
        .join(" ")
        .toLocaleLowerCase("fr")
        .includes(query),
    );
  }, [props.contacts, search]);

  const refresh = () => router.refresh();
  const reportError = (message: string) => {
    setError(message);
    setFeedback(null);
  };

  const updateSettings = () => {
    setError(null);
    startTransition(async () => {
      const result = await updateSmsNotificationSettings(settings);
      if ("error" in result) {
        reportError("Impossible d'enregistrer les préférences SMS.");
        return;
      }
      setFeedback("Préférences de notifications enregistrées.");
      refresh();
    });
  };

  const refreshCredits = () => {
    setError(null);
    startTransition(async () => {
      const result = await refreshOrangeSmsCredits();
      if ("error" in result) {
        reportError(
          result.error === "provider_not_configured"
            ? "Les identifiants Orange ne sont pas encore configurés côté serveur."
            : "Orange n'a pas pu fournir le solde. Consultez les journaux serveur.",
        );
        return;
      }
      setCreditBalance(result.credits.availableUnits);
      setCreditExpiresAt(result.credits.expiresAt);
      setFeedback("Solde Orange actualisé.");
      refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-border">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setError(null);
              setFeedback(null);
            }}
            className={cn(
              "border-b-2 px-3 py-3 text-sm font-medium transition-colors",
              tab === item.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}
      {feedback && (
        <output className="block rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {feedback}
        </output>
      )}

      {tab === "overview" && (
        <section className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              label="Crédits SMS Orange"
              value={
                creditBalance === null
                  ? "—"
                  : creditBalance.toLocaleString("fr-FR")
              }
              detail={
                creditExpiresAt
                  ? `Échéance ${formatDate(creditExpiresAt)}`
                  : "Actualisez le solde depuis Orange"
              }
              icon={MessageSquareText}
            />
            <Metric
              label="SMS acceptés ce mois"
              value={monthSent.toLocaleString("fr-FR")}
              detail="Réponse HTTP 201 confirmée par Orange, pas un accusé de livraison."
              icon={Send}
            />
            <Metric
              label="Taux d'acceptation"
              value={successRate}
              detail="Calculé sur les résultats terminés connus ce mois."
              icon={CheckCircle2}
            />
            <Metric
              label="Campagnes / contacts"
              value={`${props.campaignCount} / ${props.contactCount}`}
              detail="Historique de campagnes et contacts parents enregistrés."
              icon={Users}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <section className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-semibold">Campagnes récentes</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Les destinataires sont dédupliqués par numéro normalisé et
                    par campagne.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("campaigns")}
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary"
                >
                  Historique <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <CampaignTable
                campaigns={props.campaigns.slice(0, 6)}
                onRefresh={refresh}
                onError={reportError}
                isPending={isPending}
              />
            </section>

            <aside className="space-y-4">
              <section className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">
                      Connexion Orange Developer
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Les identifiants restent côté serveur et ne sont jamais
                      affichés.
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs font-medium",
                      props.provider.configured
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/10 text-amber-700 dark:text-amber-300",
                    )}
                  >
                    {props.provider.configured
                      ? "Configuré"
                      : "En attente des variables"}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <p className="text-xs text-muted-foreground">
                    Limite connue : 5 SMS/s. L'envoi est suspendu de 22 h à 6 h
                    (heure d'Abidjan).
                  </p>
                  <button
                    type="button"
                    onClick={refreshCredits}
                    disabled={isPending || !props.provider.configured}
                    className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium disabled:opacity-50"
                  >
                    {isPending ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    Actualiser le solde
                  </button>
                </div>
                {props.provider.senderNameConfigured && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Un Sender Name personnalisé est configuré. Il doit avoir été
                    préalablement autorisé par Orange.
                  </p>
                )}
              </section>
              <section className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5">
                <div className="flex gap-3">
                  <CircleHelp className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-300" />
                  <div>
                    <h2 className="font-semibold">À propos des résultats</h2>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Le statut « accepté » signifie qu'Orange a reçu la requête
                      (201). Il ne confirme pas la réception sur le téléphone.
                      Les délais réseau sans réponse restent incertains et ne
                      sont jamais renvoyés automatiquement.
                    </p>
                  </div>
                </div>
              </section>
            </aside>
          </div>
        </section>
      )}

      {tab === "campaigns" && (
        <div className="space-y-6">
          <CampaignComposer
            classes={props.classes}
            students={props.students}
            users={props.optedInUsers}
            onCreated={refresh}
            onSuccess={(message) => setFeedback(message)}
          />
          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="mb-2 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-semibold">Historique des campagnes</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Acceptées, échouées, rejetées et résultats incertains.
                </p>
              </div>
              <button
                type="button"
                onClick={refresh}
                className="rounded-lg border border-border p-2 text-muted-foreground hover:text-foreground"
                aria-label="Actualiser l'historique"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
            <CampaignTable
              campaigns={props.campaigns}
              onRefresh={refresh}
              onError={reportError}
              isPending={isPending}
            />
          </section>
        </div>
      )}

      {tab === "contacts" && (
        <ContactsPanel
          contacts={visibleContacts}
          allContactsCount={props.contactCount}
          students={props.students}
          search={search}
          setSearch={setSearch}
          onRefresh={refresh}
          onError={reportError}
          onSuccess={(message) => setFeedback(message)}
        />
      )}

      {tab === "settings" && (
        <section className="max-w-3xl rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <Settings2 className="mt-0.5 h-5 w-5 text-primary" />
            <div>
              <h2 className="font-semibold">Déclencheurs automatiques</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Une campagne est créée à la publication des annonces, actualités
                et informations correspondantes. Les campagnes restent bloquées
                sans consentement et vérification du contact.
              </p>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {SMS_NOTIFICATION_CATEGORIES.map((category) => (
              <label
                key={category}
                className="flex min-h-12 items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={settings[category]}
                  onChange={(event) =>
                    setSettings((current) => ({
                      ...current,
                      [category]: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-primary"
                />
                <span>{SMS_CATEGORY_LABELS[category]}</span>
              </label>
            ))}
          </div>
          <p className="mt-4 flex gap-2 text-xs leading-5 text-muted-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            Les fonctions « emplois du temps », « calendrier » et « résultats »
            ne sont pas déclenchées automatiquement tant que leur publication
            dédiée n'est pas reliée à une campagne.
          </p>
          <button
            type="button"
            disabled={isPending}
            onClick={updateSettings}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {isPending && <LoaderCircle className="h-4 w-4 animate-spin" />}
            Enregistrer les paramètres
          </button>
        </section>
      )}
    </div>
  );
}

function CampaignComposer({
  classes,
  students,
  users,
  onCreated,
  onSuccess,
}: Readonly<{
  classes: ClassOption[];
  students: StudentOption[];
  users: UserOption[];
  onCreated: () => void;
  onSuccess: (message: string) => void;
}>) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [audienceType, setAudienceType] =
    useState<SmsAudienceType>("ALL_PARENTS");
  const [audienceIds, setAudienceIds] = useState<string[]>([]);
  const [manualPhones, setManualPhones] = useState("");
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [preview, setPreview] = useState<{
    selectedCount: number;
    uniqueCount: number;
    invalidCount: number;
    rejected: Array<{ phoneOriginal: string; reason: string }>;
  } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const idempotencyKey = useRef(crypto.randomUUID());

  const manualPhoneList = manualPhones
    .split(/[\n,;]+/)
    .map((phone) => phone.trim())
    .filter(Boolean);

  const formInput = {
    idempotencyKey: idempotencyKey.current,
    title,
    content,
    audienceType,
    audienceIds,
    manualPhones: audienceType === "MANUAL" ? manualPhoneList : [],
    confirmedConsent: consentConfirmed,
  };

  const runPreview = () => {
    setLocalError(null);
    setPreview(null);
    startTransition(async () => {
      const result = await previewSmsAudience(formInput);
      if ("error" in result) {
        setLocalError(
          result.error === "consent_required"
            ? "Confirmez que les numéros saisis ont accepté de recevoir ces messages."
            : "Impossible de calculer les destinataires. Vérifiez le contenu et la cible.",
        );
        return;
      }
      setPreview(result.preview);
    });
  };

  const launch = () => {
    if (!preview) return;
    const confirm = window.confirm(
      `Mettre en file ${preview.uniqueCount} numéro(s) unique(s) ? ${preview.invalidCount} numéro(s) seront rejetés. Chaque envoi consomme le crédit Orange correspondant; un timeout peut rester incertain.`,
    );
    if (!confirm) return;
    setLocalError(null);
    startTransition(async () => {
      const created = await createSmsCampaign(formInput);
      if ("error" in created) {
        setLocalError(
          created.error === "message_too_long"
            ? "L'API Orange documente une limite de 160 caractères par requête."
            : "La campagne n'a pas pu être créée.",
        );
        return;
      }
      const queued = await queueSmsCampaign(created.campaign.id);
      if ("error" in queued) {
        setLocalError(
          "La campagne a été enregistrée en brouillon, mais sa mise en file a échoué.",
        );
        onCreated();
        return;
      }
      onSuccess("Campagne mise en file d'attente.");
      setTitle("");
      setContent("");
      setManualPhones("");
      setConsentConfirmed(false);
      setAudienceIds([]);
      setPreview(null);
      idempotencyKey.current = crypto.randomUUID();
      onCreated();
    });
  };

  const selectionValues = getSelectionValues(
    audienceType,
    classes,
    students,
    users,
  );

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
          <Plus className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-semibold">Nouvelle campagne</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Le lancement crée une file persistante; il n'envoie pas les SMS dans
            cette requête.
          </p>
        </div>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium">
          <span className="block">Titre interne</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={140}
            className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal"
            placeholder="Ex. Réunion parents – Terminale"
          />
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          <span className="block">Audience</span>
          <select
            value={audienceType}
            onChange={(event) => {
              setAudienceType(event.target.value as SmsAudienceType);
              setAudienceIds([]);
              setPreview(null);
            }}
            className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal"
          >
            {Object.entries(AUDIENCE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-medium lg:col-span-2">
          <span className="block">Message</span>
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            maxLength={160}
            rows={3}
            className="w-full resize-y rounded-lg border border-border bg-background px-3 py-2.5 font-normal"
            placeholder="Message destiné aux responsables concernés"
          />
          <span className="block text-xs font-normal text-muted-foreground">
            {Array.from(content).length}/160 caractères. La référence API Orange
            documente une limite de 160; aucun calcul de segmentation non
            documenté n'est appliqué.
          </span>
        </label>
        {["CLASS", "GROUP", "STUDENT_PARENTS", "TARGETED_USERS"].includes(
          audienceType,
        ) && (
          <div className="space-y-1.5 text-sm font-medium lg:col-span-2">
            <span>{getAudienceSelectionLabel(audienceType)}</span>
            <SelectionList
              values={selectionValues}
              selected={audienceIds}
              onChange={(selected) => {
                setAudienceIds(selected);
                setPreview(null);
              }}
              label={AUDIENCE_LABELS[audienceType]}
            />
            <span className="block text-xs font-normal text-muted-foreground">
              Les numéros liés aux élèves ciblés sont regroupés et dédupliqués
              avant la mise en file.
            </span>
          </div>
        )}
        {audienceType === "MANUAL" && (
          <>
            <label className="space-y-1.5 text-sm font-medium lg:col-span-2">
              <span className="block">
                Numéros (un par ligne, séparés par des virgules ou
                points-virgules)
              </span>
              <textarea
                value={manualPhones}
                onChange={(event) => {
                  setManualPhones(event.target.value);
                  setPreview(null);
                }}
                rows={4}
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-sm font-normal"
                placeholder={"0700000000\n+225 05 00 00 00 00"}
              />
            </label>
            <label className="flex items-start gap-2 text-sm font-normal text-muted-foreground lg:col-span-2">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(event) => setConsentConfirmed(event.target.checked)}
                className="mt-1 h-4 w-4 accent-primary"
              />
              Je confirme que les personnes de cette liste ont consenti à
              recevoir ces SMS.
            </label>
          </>
        )}
      </div>
      {localError && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {localError}
        </p>
      )}
      {preview && (
        <div className="mt-5 rounded-xl border border-border bg-muted/40 p-4">
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <span>{preview.selectedCount} destinataires sélectionnés</span>
            <span className="font-semibold text-primary">
              {preview.uniqueCount} numéros uniques
            </span>
            <span
              className={
                preview.invalidCount ? "text-destructive" : "text-emerald-700"
              }
            >
              {preview.invalidCount} numéro(s) rejeté(s)
            </span>
          </div>
          {preview.rejected.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-destructive">
              {preview.rejected.slice(0, 8).map((item, index) => (
                <li key={`${item.phoneOriginal}-${index}`}>
                  {item.phoneOriginal || "(vide)"} — {item.reason}
                </li>
              ))}
              {preview.invalidCount > 8 && (
                <li>
                  Les autres numéros invalides seront consultables dans les
                  destinataires de la campagne.
                </li>
              )}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Estimation minimale : au moins un crédit par numéro unique. La
            documentation ne précise pas ici la tarification des segments longs;
            les messages de plus de 160 caractères sont refusés avant envoi.
          </p>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || !title.trim() || !content.trim()}
          onClick={runPreview}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
        >
          {pending ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          Prévisualiser les destinataires
        </button>
        {preview && (
          <button
            type="button"
            disabled={pending || !preview.uniqueCount}
            onClick={launch}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {pending ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Confirmer et mettre en file
          </button>
        )}
      </div>
    </section>
  );
}

function CampaignTable({
  campaigns,
  onRefresh,
  onError,
  isPending,
}: Readonly<{
  campaigns: CampaignRow[];
  onRefresh: () => void;
  onError: (message: string) => void;
  isPending: boolean;
}>) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [recipientPage, setRecipientPage] = useState(1);
  const [recipientData, setRecipientData] = useState<{
    recipients: Awaited<
      ReturnType<typeof getSmsCampaignRecipients>
    > extends infer R
      ? R extends { recipients: infer T }
        ? T
        : never
      : never;
    total: number;
    page: number;
    pageSize: number;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const showRecipients = (campaignId: string, page = 1) => {
    setSelectedId(campaignId);
    setRecipientPage(page);
    startTransition(async () => {
      const result = await getSmsCampaignRecipients(campaignId, page);
      if ("error" in result) {
        onError("Impossible de charger les destinataires de cette campagne.");
        setRecipientData(null);
      } else {
        setRecipientData(result);
      }
    });
  };

  const handleCancel = (id: string) => {
    if (
      !window.confirm("Annuler cette campagne et les SMS encore en attente ?")
    )
      return;
    startTransition(async () => {
      const result = await cancelSmsCampaign(id);
      if ("error" in result) onError("La campagne ne peut plus être annulée.");
      else onRefresh();
    });
  };

  const handleRetry = (id: string) => {
    if (
      !window.confirm("Relancer uniquement les erreurs Orange 429 confirmées ?")
    )
      return;
    startTransition(async () => {
      const result = await retryFailedSmsRecipients(id);
      if ("error" in result) onError("Aucun échec 429 relançable.");
      else onRefresh();
    });
  };

  const handleQueue = (id: string) => {
    if (!window.confirm("Mettre ce brouillon en file d'attente ?")) return;
    startTransition(async () => {
      const result = await queueSmsCampaign(id);
      if ("error" in result)
        onError("Le brouillon n'a pas pu être mis en file.");
      else onRefresh();
    });
  };

  if (campaigns.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-muted-foreground">
        Aucune campagne SMS pour le moment.
      </div>
    );
  }

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[780px] text-left text-sm">
        <thead className="border-y border-border text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="py-3 pr-4 font-medium">Campagne</th>
            <th className="py-3 pr-4 font-medium">Statut</th>
            <th className="py-3 pr-4 font-medium">Uniques</th>
            <th className="py-3 pr-4 font-medium">Succès / échecs</th>
            <th className="py-3 pr-4 font-medium">Créée</th>
            <th className="py-3 font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {campaigns.map((campaign) => (
            <tr key={campaign.id} className="align-top">
              <td className="py-3 pr-4">
                <p className="font-medium">{campaign.title}</p>
                <p className="mt-1 max-w-xs truncate text-xs text-muted-foreground">
                  {campaign.content}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {AUDIENCE_LABELS[campaign.audienceType]} ·{" "}
                  {campaign.selectedCount} sélectionnés
                </p>
              </td>
              <td className="py-3 pr-4">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium",
                    STATUS_STYLE[campaign.status],
                  )}
                >
                  {STATUS_LABELS[campaign.status]}
                </span>
              </td>
              <td className="py-3 pr-4 font-medium">{campaign.uniqueCount}</td>
              <td className="py-3 pr-4 text-xs leading-5">
                <span className="text-emerald-700 dark:text-emerald-300">
                  {campaign.successCount} succès
                </span>
                <br />
                <span className="text-destructive">
                  {campaign.failedCount} échecs
                </span>
                {" · "}
                <span className="text-amber-700 dark:text-amber-300">
                  {campaign.uncertainCount} incertains
                </span>
              </td>
              <td className="py-3 pr-4 whitespace-nowrap text-xs text-muted-foreground">
                {formatDate(campaign.createdAt)}
              </td>
              <td className="py-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => showRecipients(campaign.id)}
                    disabled={pending || isPending}
                    className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
                  >
                    Destinataires
                  </button>
                  {campaign.status === "DRAFT" && (
                    <button
                      type="button"
                      onClick={() => handleQueue(campaign.id)}
                      disabled={pending || isPending}
                      className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
                    >
                      Mettre en file
                    </button>
                  )}
                  {["WAITING", "DRAFT"].includes(campaign.status) && (
                    <button
                      type="button"
                      onClick={() => handleCancel(campaign.id)}
                      disabled={pending || isPending}
                      className="rounded-md border border-border px-2 py-1 text-xs text-destructive hover:bg-destructive/5"
                    >
                      Annuler
                    </button>
                  )}
                  {campaign.failedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleRetry(campaign.id)}
                      disabled={pending || isPending}
                      className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
                    >
                      Relancer 429
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {selectedId && (
        <div className="mt-5 rounded-xl border border-border bg-muted/20 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">Résultats des destinataires</h3>
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setRecipientData(null);
              }}
              aria-label="Fermer les destinataires"
              className="rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <XCircle className="h-5 w-5" />
            </button>
          </div>
          {pending && !recipientData && (
            <p className="py-5 text-sm text-muted-foreground">Chargement…</p>
          )}
          {recipientData && (
            <>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Numéro original</th>
                      <th className="py-2 pr-3 font-medium">Normalisé</th>
                      <th className="py-2 pr-3 font-medium">État</th>
                      <th className="py-2 pr-3 font-medium">Tentatives</th>
                      <th className="py-2 font-medium">Erreur</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {recipientData.recipients.map((recipient, index) => (
                      <tr key={`${recipient.phoneOriginal}-${index}`}>
                        <td className="py-2 pr-3">
                          {recipient.phoneOriginal || "(vide)"}
                        </td>
                        <td className="py-2 pr-3 font-mono">
                          {recipient.normalizedPhone ?? "—"}
                        </td>
                        <td className="py-2 pr-3">
                          {RECIPIENT_STATUS_LABELS[recipient.status]}
                        </td>
                        <td className="py-2 pr-3">{recipient.attempts}</td>
                        <td className="max-w-xs py-2 text-destructive">
                          {recipient.errorMessage ?? recipient.errorCode ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                <span>{recipientData.total} destinataires</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={recipientPage <= 1 || pending}
                    onClick={() =>
                      showRecipients(selectedId, recipientPage - 1)
                    }
                    className="rounded border border-border px-2 py-1 disabled:opacity-40"
                  >
                    Précédent
                  </button>
                  <button
                    type="button"
                    disabled={
                      recipientPage * recipientData.pageSize >=
                        recipientData.total || pending
                    }
                    onClick={() =>
                      showRecipients(selectedId, recipientPage + 1)
                    }
                    className="rounded border border-border px-2 py-1 disabled:opacity-40"
                  >
                    Suivant
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ContactsPanel({
  contacts,
  allContactsCount,
  students,
  search,
  setSearch,
  onRefresh,
  onError,
  onSuccess,
}: Readonly<{
  contacts: ContactRow[];
  allContactsCount: number;
  students: StudentOption[];
  search: string;
  setSearch: (value: string) => void;
  onRefresh: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}>) {
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<ContactRow | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relation, setRelation] = useState<SmsParentRelation>("OTHER");
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [categories, setCategories] = useState<SmsNotificationCategory[]>([]);
  const [verifyContactId, setVerifyContactId] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [importRows, setImportRows] = useState<ImportRow[] | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreviewRow[] | null>(
    null,
  );
  const [importKey, setImportKey] = useState(crypto.randomUUID());
  const [importMessage, setImportMessage] = useState<string | null>(null);

  const beginEdit = (contact: ContactRow) => {
    setEditing(contact);
    setName(contact.displayName ?? "");
    setPhone(contact.originalPhone);
    setRelation(contact.relation);
    setStudentIds(contact.students.map((link) => link.studentId));
    setConsentConfirmed(Boolean(contact.consentAt));
    setCategories(contact.preferences.map(({ category }) => category));
  };

  const clearForm = () => {
    setEditing(null);
    setName("");
    setPhone("");
    setRelation("OTHER");
    setStudentIds([]);
    setConsentConfirmed(false);
    setCategories([]);
  };

  const save = () => {
    startTransition(async () => {
      const result = await saveSmsParentContact({
        id: editing?.id,
        displayName: name,
        phone,
        relation,
        studentIds,
        categoryPreferences: categories,
        consentConfirmed,
      });
      if ("error" in result) {
        onError(getContactSaveErrorMessage(result.error));
        return;
      }
      clearForm();
      onSuccess(
        editing
          ? "Contact mis à jour. La vérification est réinitialisée si le numéro a changé."
          : "Contact ajouté. Il ne recevra aucun SMS avant consentement et vérification.",
      );
      onRefresh();
    });
  };

  const removeContact = (contact: ContactRow) => {
    if (
      !window.confirm(
        `Supprimer le contact ${contact.displayName ?? contact.originalPhone} ?`,
      )
    )
      return;
    startTransition(async () => {
      const result = await deleteSmsParentContact(contact.id);
      if ("error" in result) onError("Impossible de supprimer ce contact.");
      else {
        onSuccess("Contact supprimé.");
        onRefresh();
      }
    });
  };

  const requestVerification = (contactId: string) => {
    startTransition(async () => {
      const result = await requestSmsContactVerification(contactId);
      if ("error" in result) {
        onError(
          result.error === "consent_required"
            ? "Confirmez d'abord que le parent a consenti à recevoir des SMS."
            : "Le code n'a pas pu être envoyé; vérifiez la configuration Orange.",
        );
      } else {
        setVerifyContactId(contactId);
        onSuccess(
          "Code envoyé. Saisissez le code communiqué par le responsable.",
        );
      }
    });
  };

  const verify = () => {
    if (!verifyContactId) return;
    startTransition(async () => {
      const result = await verifySmsContact(verifyContactId, verificationCode);
      if ("error" in result) {
        onError("Code invalide ou expiré. Vérifiez le code reçu.");
        return;
      }
      setVerifyContactId(null);
      setVerificationCode("");
      onSuccess("Numéro vérifié.");
      onRefresh();
    });
  };

  const previewFile = async (file: File | undefined) => {
    setImportMessage(null);
    setImportPreview(null);
    if (!file) return;
    if (file.size > 300_000) {
      onError("Le fichier CSV dépasse 300 Ko.");
      return;
    }
    try {
      const rows = parseCsv(await file.text());
      if (rows.length > 500) {
        onError("Limite de 500 lignes par import.");
        return;
      }
      const result = await previewSmsImport(rows);
      if ("error" in result) {
        onError("Le CSV n'a pas pu être analysé.");
        return;
      }
      setImportRows(rows);
      setImportPreview(result.rows);
    } catch (error) {
      onError(error instanceof Error ? error.message : "Fichier CSV invalide.");
    }
  };

  const confirmImport = () => {
    if (!importRows || !importPreview) return;
    const accepted = importPreview.filter((row) => !row.errorReason).length;
    const rejected = importPreview.length - accepted;
    if (
      !window.confirm(
        `Importer ${accepted} ligne(s) et conserver ${rejected} ligne(s) rejetée(s) dans le journal d'import ? Aucun compte utilisateur ne sera créé.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await commitSmsImport(importRows, importKey);
      if ("error" in result) {
        onError("L'import n'a pas pu être enregistré.");
        return;
      }
      setImportMessage(
        `${result.batch.importedRows} ligne(s) importée(s), ${result.batch.rejectedRows} rejetée(s).`,
      );
      setImportRows(null);
      setImportPreview(null);
      setImportKey(crypto.randomUUID());
      onRefresh();
    });
  };

  const filteredStudents = students.map((student) => ({
    id: student.id,
    label: `${student.displayName} — ${student.className}`,
  }));

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
            <Plus className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-semibold">
              {editing ? "Modifier un contact" : "Ajouter un contact parent"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Un numéro peut être associé à plusieurs élèves ou responsables; la
              campagne ne l'enverra qu'une fois.
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium">
            <span className="block">Nom du responsable</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={160}
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal"
            />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            <span className="block">Téléphone</span>
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              type="tel"
              maxLength={80}
              placeholder="+225 07 00 00 00 00"
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal"
            />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            <span className="block">Type de contact</span>
            <select
              value={relation}
              onChange={(event) =>
                setRelation(event.target.value as SmsParentRelation)
              }
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal"
            >
              {Object.entries(RELATION_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1.5 text-sm font-medium">
            <span>Élèves associés (optionnel)</span>
            <SelectionList
              values={filteredStudents}
              selected={studentIds}
              onChange={setStudentIds}
              label="Élèves liés au contact"
            />
          </div>
        </div>
        <label className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={consentConfirmed}
            onChange={(event) => setConsentConfirmed(event.target.checked)}
            className="mt-1 h-4 w-4 accent-primary"
          />
          Consentement explicite confirmé par le responsable. Le contact devra
          également valider le code reçu avant l'activation.
        </label>
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-medium">
            Catégories de SMS autorisées
          </legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {SMS_NOTIFICATION_CATEGORIES.map((category) => (
              <label
                key={category}
                className="flex items-center gap-2 text-xs text-muted-foreground"
              >
                <input
                  type="checkbox"
                  disabled={!consentConfirmed}
                  checked={categories.includes(category)}
                  onChange={(event) =>
                    setCategories((current) =>
                      event.target.checked
                        ? [...new Set([...current, category])]
                        : current.filter((value) => value !== category),
                    )
                  }
                  className="h-4 w-4 accent-primary"
                />
                {SMS_CATEGORY_LABELS[category]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={save}
            disabled={pending || !name.trim() || !phone.trim()}
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {getContactSaveButtonLabel(pending, Boolean(editing))}
          </button>
          {editing && (
            <button
              type="button"
              onClick={clearForm}
              className="rounded-lg border border-border px-4 py-2.5 text-sm"
            >
              Annuler
            </button>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold">Import CSV</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              En-têtes requis : nom_eleve, classe, nom_parent, telephone;
              relation facultative. 500 lignes maximum.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium">
            <Upload className="h-4 w-4" />
            Choisir un CSV
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => {
                void previewFile(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </label>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Les fichiers Excel et les photos ne sont pas acceptés ici. L'import
          crée uniquement les dossiers élèves/contacts, jamais de compte de
          connexion. Les numéros importés restent désactivés et non vérifiés
          jusqu'au consentement et à la validation.
        </p>
        {importMessage && (
          <output className="mt-3 block text-sm text-emerald-700">
            {importMessage}
          </output>
        )}
        {importPreview && (
          <>
            <div className="mt-4 rounded-lg bg-muted/40 px-3 py-2 text-sm">
              {importPreview.filter((row) => !row.errorReason).length} ligne(s)
              valides · {importPreview.filter((row) => row.errorReason).length}{" "}
              rejetée(s)
            </div>
            <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-border">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="sticky top-0 bg-background text-muted-foreground">
                  <tr>
                    <th className="p-2">Ligne</th>
                    <th className="p-2">Élève / classe</th>
                    <th className="p-2">Responsable</th>
                    <th className="p-2">Téléphone normalisé</th>
                    <th className="p-2">Vérification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {importPreview.slice(0, 100).map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="p-2">{row.rowNumber}</td>
                      <td className="p-2">
                        {row.studentName} — {row.className}
                      </td>
                      <td className="p-2">
                        {row.parentName} · {RELATION_LABELS[row.relation]}
                      </td>
                      <td className="p-2 font-mono">
                        {row.normalizedPhone ?? row.phone}
                      </td>
                      <td
                        className={cn(
                          "max-w-xs p-2",
                          row.errorReason
                            ? "text-destructive"
                            : "text-muted-foreground",
                        )}
                      >
                        {row.errorReason ?? row.warning ?? "Prêt"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {importPreview.length > 100 && (
                <p className="border-t border-border p-2 text-xs text-muted-foreground">
                  Aperçu limité aux 100 premières lignes; toutes les lignes
                  seront traitées.
                </p>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={confirmImport}
                className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                Confirmer l'import
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportPreview(null);
                  setImportRows(null);
                }}
                className="rounded-lg border border-border px-4 py-2.5 text-sm"
              >
                Abandonner
              </button>
            </div>
          </>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold">Contacts enregistrés</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Affichage des {contacts.length} plus récents sur{" "}
              {allContactsCount}.
            </p>
          </div>
          <label className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nom, numéro, élève ou classe"
              className="w-full rounded-lg border border-border bg-background py-2.5 pl-9 pr-3 text-sm"
            />
          </label>
        </div>
        <div className="mt-4 space-y-3">
          {contacts.map((contact) => (
            <article
              key={contact.id}
              className="rounded-xl border border-border p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-medium">
                    {contact.displayName || "Responsable sans nom"}
                  </h3>
                  <p className="mt-1 font-mono text-sm">
                    {contact.originalPhone}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {contact.normalizedPhone} ·{" "}
                    {RELATION_LABELS[contact.relation]}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <span
                      className={cn(
                        "rounded-full px-2 py-1",
                        contact.verification === "VERIFIED"
                          ? "bg-emerald-500/10 text-emerald-700"
                          : "bg-amber-500/10 text-amber-700",
                      )}
                    >
                      {getContactVerificationLabel(contact.verification)}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-1",
                        contact.smsEnabled
                          ? "bg-blue-500/10 text-blue-700"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {contact.smsEnabled ? "SMS activés" : "SMS désactivés"}
                    </span>
                    {!contact.consentAt && (
                      <span className="rounded-full bg-destructive/10 px-2 py-1 text-destructive">
                        Consentement manquant
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => beginEdit(contact)}
                    className="rounded-md border border-border px-2.5 py-1.5 text-xs"
                  >
                    Modifier
                  </button>
                  {contact.consentAt && contact.verification !== "VERIFIED" && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => requestVerification(contact.id)}
                      className="rounded-md border border-border px-2.5 py-1.5 text-xs disabled:opacity-50"
                    >
                      Envoyer code de vérification
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeContact(contact)}
                    className="rounded-md border border-destructive/30 px-2.5 py-1.5 text-xs text-destructive"
                    aria-label={`Supprimer ${contact.displayName ?? contact.originalPhone}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {contact.students.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {contact.students.map((link) => (
                    <span
                      key={link.studentId}
                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs"
                    >
                      {link.student.displayName} · {link.student.className}
                      <button
                        type="button"
                        aria-label={`Dissocier ${link.student.displayName}`}
                        onClick={() => {
                          startTransition(async () => {
                            const result =
                              await removeSmsParentStudentAssociation(
                                contact.id,
                                link.studentId,
                              );
                            if ("error" in result)
                              onError("Impossible de dissocier l'élève.");
                            else onRefresh();
                          });
                        }}
                        className="ml-1 rounded-full text-muted-foreground hover:text-destructive"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {verifyContactId === contact.id && (
                <div className="mt-3 flex max-w-sm gap-2">
                  <input
                    value={verificationCode}
                    onChange={(event) =>
                      setVerificationCode(event.target.value)
                    }
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Code à 6 chiffres"
                    className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={verify}
                    disabled={pending || verificationCode.length !== 6}
                    className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    Vérifier
                  </button>
                </div>
              )}
            </article>
          ))}
          {!contacts.length && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Aucun contact trouvé.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
