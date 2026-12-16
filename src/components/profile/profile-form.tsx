"use client";

import { Loader2, LogOut, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import posthog from "posthog-js";
import { useState, useTransition } from "react";
import { logout } from "@/app/actions/auth";
import {
  deleteMyAccount,
  type MyProfile,
  updateMyProfile,
} from "@/app/actions/profile";
import {
  requestMySmsVerification,
  updateMySmsSettings,
  verifyMySmsPhone,
} from "@/app/actions/sms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  SMS_CATEGORY_LABELS,
  SMS_NOTIFICATION_CATEGORIES,
} from "@/lib/sms/constants";

interface ProfileFormProps {
  profile: MyProfile;
}

const CLASS_OPTIONS = [
  "Sixième",
  "Cinquième",
  "Quatrième",
  "Troisième",
  "Seconde",
  "Premiere",
  "Terminal",
  "Parent d'élève",
  "Autre",
];

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Veuillez vérifier les champs saisis.",
  email_taken: "Cet email est déjà utilisé par un autre compte.",
  matricule_taken: "Ce matricule appartient déjà à un autre utilisateur.",
  unknown: "Une erreur est survenue. Réessayez.",
};

function getSmsSettingsErrorMessage(error?: string) {
  if (error === "phone_required") {
    return "Saisissez un numéro avant d'activer les SMS.";
  }
  if (
    error === "wrong_country" ||
    error === "incomplete" ||
    error === "invalid_format"
  ) {
    return "Saisissez un numéro ivoirien valide au format +225.";
  }
  return "Impossible d'enregistrer les préférences SMS.";
}

function getSmsSettingsSuccessMessage(
  requiresVerification: boolean,
  receiveSms: boolean,
) {
  if (requiresVerification) {
    return "Préférences enregistrées. Vérifiez le numéro pour activer les envois.";
  }
  if (receiveSms) return "Préférences enregistrées.";
  return "Réception des SMS désactivée.";
}

function getSmsVerificationErrorMessage(error?: string) {
  if (error === "already_verified") return "Ce numéro est déjà vérifié.";
  if (error === "consent_required") {
    return "Activez d'abord votre consentement SMS.";
  }
  if (error === "phone_required") {
    return "Enregistrez d'abord un numéro valide.";
  }
  return "Le code n'a pas pu être envoyé. Vérifiez la configuration Orange.";
}

export function ProfileForm(props: Readonly<ProfileFormProps>) {
  const router = useRouter();
  const [nom, setNom] = useState(props.profile.nom);
  const [prenom, setPrenom] = useState(props.profile.prenom);
  const [classe, setClasse] = useState(props.profile.classe);
  const [matricule, setMatricule] = useState(props.profile.matricule ?? "");
  const [email, setEmail] = useState(props.profile.email);
  const [smsTelephone, setSmsTelephone] = useState(
    props.profile.telephone ?? "",
  );
  const [receiveSms, setReceiveSms] = useState(
    Boolean(props.profile.smsConsentAt),
  );
  const [smsCategories, setSmsCategories] = useState(
    props.profile.smsPreferences,
  );
  const [smsCode, setSmsCode] = useState("");
  const [smsMessage, setSmsMessage] = useState<string | null>(null);
  const [smsError, setSmsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [isDeleting, startDeleteTransition] = useTransition();
  const [isSmsPending, startSmsTransition] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const emailChanged =
    email.trim().toLowerCase() !== props.profile.email.toLowerCase();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    startTransition(async () => {
      const result = await updateMyProfile({
        nom,
        prenom,
        classe,
        matricule,
        email,
      });
      if ("error" in result) {
        if (result.error === "auth_required") {
          router.push("/login");
          return;
        }
        setError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.unknown);
        return;
      }
      setSuccess(true);
      router.refresh();
    });
  };

  const saveSmsSettings = () => {
    setSmsError(null);
    setSmsMessage(null);
    startSmsTransition(async () => {
      const result = await updateMySmsSettings({
        telephone: smsTelephone,
        receiveSms,
        categories: smsCategories,
      });
      if ("error" in result) {
        setSmsError(getSmsSettingsErrorMessage(result.error));
        return;
      }
      setSmsMessage(
        getSmsSettingsSuccessMessage(result.requiresVerification, receiveSms),
      );
      router.refresh();
    });
  };

  const requestSmsCode = () => {
    setSmsError(null);
    setSmsMessage(null);
    startSmsTransition(async () => {
      const result = await requestMySmsVerification();
      if ("error" in result) {
        setSmsError(getSmsVerificationErrorMessage(result.error));
        return;
      }
      setSmsMessage("Code envoyé. Il expire dans 10 minutes.");
    });
  };

  const verifySmsCode = () => {
    setSmsError(null);
    setSmsMessage(null);
    startSmsTransition(async () => {
      const result = await verifyMySmsPhone(smsCode);
      if ("error" in result) {
        setSmsError(
          result.error === "verification_failed"
            ? "Code incorrect ou expiré."
            : "Impossible de vérifier le numéro.",
        );
        return;
      }
      setSmsCode("");
      setSmsMessage(
        "Numéro vérifié; les catégories sélectionnées sont activées.",
      );
      router.refresh();
    });
  };

  const handleLogout = () => {
    startTransition(async () => {
      posthog.capture("account_logged_out");
      await logout();
      posthog.reset();
      router.push("/");
      router.refresh();
    });
  };

  const handleDelete = () => {
    setDeleteError(null);
    startDeleteTransition(async () => {
      const result = await deleteMyAccount();
      if ("error" in result) {
        if (result.error === "auth_required") {
          router.push("/login");
          return;
        }
        if (result.error === "last_admin") {
          setDeleteError(
            "Impossible de supprimer ce compte : il doit rester au moins un administrateur.",
          );
          return;
        }
        setDeleteError("Impossible de supprimer le compte. Réessayez.");
        return;
      }
      posthog.reset();
      router.push("/");
    });
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="nom">Nom</Label>
            <Input
              id="nom"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              className="bg-muted/70"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prenom">Prénoms</Label>
            <Input
              id="prenom"
              value={prenom}
              onChange={(e) => setPrenom(e.target.value)}
              className="bg-muted/70"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Nom d'utilisateur</Label>
          <Input
            value={props.profile.username}
            disabled
            className="bg-muted/50"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="classe">Classe</Label>
          <Select value={classe} onValueChange={setClasse}>
            <SelectTrigger id="classe" className="bg-muted/70">
              <SelectValue placeholder="Sélectionner votre classe" />
            </SelectTrigger>
            <SelectContent>
              {CLASS_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="matricule">Matricule</Label>
          <Input
            id="matricule"
            value={matricule}
            onChange={(e) => setMatricule(e.target.value)}
            placeholder="Ex : 12346789A"
            className="bg-muted/70"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Adresse email</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="bg-muted/70"
          />
          {emailChanged && (
            <p className="text-xs text-muted-foreground">
              Un email de confirmation pourra vous être envoyé à la nouvelle
              adresse.
            </p>
          )}
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {success && !error && (
          <p className="text-sm text-primary">Profil mis à jour avec succès.</p>
        )}

        <Button type="submit" disabled={isPending} className="text-white">
          {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Enregistrer les modifications
        </Button>
      </form>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div>
          <h2 className="font-semibold text-foreground">
            Téléphone et notifications SMS
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Votre numéro de compte peut recevoir les informations scolaires,
            indépendamment des contacts rattachés aux élèves. Le numéro doit
            être vérifié et chaque catégorie reste configurable.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sms-telephone">Numéro de téléphone</Label>
          <Input
            id="sms-telephone"
            type="tel"
            value={smsTelephone}
            onChange={(event) => setSmsTelephone(event.target.value)}
            placeholder="+225 07 00 00 00 00"
            className="bg-muted/70"
          />
        </div>
        <label className="flex items-start gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={receiveSms}
            onChange={(event) => {
              const enabled = event.target.checked;
              setReceiveSms(enabled);
              if (!enabled) setSmsCategories([]);
            }}
            className="mt-1 h-4 w-4 accent-primary"
          />
          J'accepte de recevoir des SMS scolaires. Je peux retirer ce
          consentement à tout moment.
        </label>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium">
            Catégories de notifications
          </legend>
          {SMS_NOTIFICATION_CATEGORIES.map((category) => (
            <label
              key={category}
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <input
                type="checkbox"
                checked={smsCategories.includes(category)}
                disabled={!receiveSms}
                onChange={(event) =>
                  setSmsCategories((current) =>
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
        </fieldset>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
              props.profile.telephoneVerifiedAt
                ? "bg-emerald-500/10 text-emerald-700"
                : "bg-amber-500/10 text-amber-700"
            }`}
          >
            {props.profile.telephoneVerifiedAt
              ? "Numéro vérifié"
              : "Numéro non vérifié"}
          </span>
          {receiveSms && !props.profile.telephoneVerifiedAt && (
            <Button
              type="button"
              variant="outline"
              disabled={
                isSmsPending ||
                !smsTelephone.trim() ||
                smsTelephone.trim() !== (props.profile.telephone ?? "")
              }
              onClick={requestSmsCode}
            >
              Envoyer un code
            </Button>
          )}
        </div>
        {receiveSms && !props.profile.telephoneVerifiedAt && (
          <div className="flex max-w-sm gap-2">
            <Input
              value={smsCode}
              onChange={(event) =>
                setSmsCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              inputMode="numeric"
              maxLength={6}
              placeholder="Code à 6 chiffres"
            />
            <Button
              type="button"
              disabled={isSmsPending || smsCode.length !== 6}
              onClick={verifySmsCode}
            >
              Vérifier
            </Button>
          </div>
        )}
        {smsError && (
          <p role="alert" className="text-sm text-destructive">
            {smsError}
          </p>
        )}
        {smsMessage && (
          <output className="block text-sm text-primary">{smsMessage}</output>
        )}
        <Button
          type="button"
          onClick={saveSmsSettings}
          disabled={isSmsPending}
          variant="outline"
        >
          Enregistrer les préférences SMS
        </Button>
      </section>

      {/* Se déconnecter */}
      <button
        type="button"
        role="menuitem"
        onClick={handleLogout}
        disabled={isPending}
        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-destructive hover:underline disabled:opacity-60"
      >
        <LogOut className="h-4 w-4" />
        Se déconnecter
      </button>

      {/* Zone de suppression de compte */}
      <div className="rounded-3xl border border-destructive/30 bg-destructive/5 p-6">
        <h2 className="text-sm font-semibold text-destructive">
          Zone de danger
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          La suppression de votre compte est définitive : les contenus liés à ce
          compte seront supprimés. Cette action est irréversible.
        </p>

        {!showDeleteConfirm ? (
          <Button
            type="button"
            variant="destructive"
            onClick={() => setShowDeleteConfirm(true)}
            className="mt-4 gap-1.5 text-white"
          >
            <Trash2 className="h-4 w-4" />
            Supprimer mon compte
          </Button>
        ) : (
          <div className="mt-4 space-y-3">
            <Label htmlFor="confirm-delete" className="text-sm">
              Tapez <span className="font-semibold">SUPPRIMER</span> pour
              confirmer
            </Label>
            <Input
              id="confirm-delete"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="SUPPRIMER"
            />
            {deleteError && (
              <p className="text-sm text-destructive">{deleteError}</p>
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="destructive"
                disabled={confirmText !== "SUPPRIMER" || isDeleting}
                onClick={handleDelete}
                className="gap-1.5 text-white"
              >
                {isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirmer la suppression
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setConfirmText("");
                  setDeleteError(null);
                }}
              >
                Annuler
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
