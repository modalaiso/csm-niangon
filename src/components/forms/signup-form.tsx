"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import posthog from "posthog-js";
import { useForm } from "react-hook-form";
import * as z from "zod";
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

const signupSchema = z
  .object({
    nom: z.string().min(1, "Le nom est requis"),
    prenom: z.string().min(1, "Le prénom est requis"),
    username: z
      .string()
      .min(3, "Le nom d'utilisateur doit contenir au moins 3 caractères"),
    classe: z.string().min(1, "La classe est requise"),
    matricule: z.string().optional(),
    telephone: z.string().optional(),
    consentSms: z.boolean().optional(),
    email: z.email({ error: "Email invalide" }),
    password: z
      .string()
      .min(8, "Le mot de passe doit contenir au moins 8 caractères"),
    confirmPassword: z.string(),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: "Vous devez accepter les CGU et la politique de confidentialité",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  });

type SignupFormData = z.infer<typeof signupSchema>;

interface SignupFormProps {
  onSubmit?: (data: SignupFormData) => void;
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

import { useRouter } from "next/navigation";
import { useState } from "react";
import { signup } from "@/app/actions/auth";

export function SignupForm(_props: Readonly<SignupFormProps>) {
  const [serverError, setServerError] = useState<string | null>(null);
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormData>({
    resolver: zodResolver(signupSchema),
  });

  const handleFormSubmit = async (data: SignupFormData) => {
    setServerError(null);
    try {
      const result = await signup(data);
      if (result?.error) {
        setServerError(result.error);
      } else if (result?.success) {
        posthog.identify(result.userId, {
          email: data.email,
          name: `${data.prenom} ${data.nom}`,
          role: "USER",
        });
        router.push("/");
      }
    } catch {
      setServerError("Une erreur inattendue est survenue");
    }
  };

  const selectedClass = watch("classe");

  return (
    <div className="w-full max-w-2xl space-y-8 rounded-3xl border border-border bg-background p-8 shadow-lg">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-foreground">Inscription</h2>
      </div>

      <form
        onSubmit={handleSubmit(handleFormSubmit)}
        noValidate
        className="space-y-6"
      >
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="lastName">
              Nom <span className="text-red-500">*</span>
            </Label>
            <Input
              id="lastName"
              placeholder="Votre nom"
              {...register("nom")}
              className={errors.nom ? "border-red-500" : ""}
            />
            {errors.nom && (
              <p className="text-sm text-red-500">{errors.nom.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="prenom">
              Prénoms <span className="text-red-500">*</span>
            </Label>
            <Input
              id="prenom"
              placeholder="Prénoms"
              {...register("prenom")}
              className={errors.prenom ? "border-red-500" : ""}
            />
            {errors.prenom && (
              <p className="text-sm text-red-500">{errors.prenom.message}</p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="username">
            Nom d'utilisateur <span className="text-red-500">*</span>
          </Label>
          <Input
            id="username"
            placeholder="Votre pseudo (min 3 car.)"
            {...register("username")}
            className={errors.username ? "border-red-500" : ""}
          />
          {errors.username && (
            <p className="text-sm text-red-500">{errors.username.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="classe">
            Classe <span className="text-red-500">*</span>
          </Label>
          <Select
            onValueChange={(value) => setValue("classe", value)}
            defaultValue={selectedClass}
          >
            <SelectTrigger
              className={`bg-background ${errors.classe ? "border-red-500" : ""}`}
            >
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
          {errors.classe && (
            <p className="text-sm text-red-500">{errors.classe.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="matricule">Matricule</Label>
          <Input
            id="matricule"
            placeholder="12346789A"
            {...register("matricule")}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="telephone">Numéro de téléphone</Label>
          <Input
            id="telephone"
            type="tel"
            placeholder="+225 01 23 45 67 89"
            {...register("telephone")}
          />
        </div>

        <label className="flex items-start gap-2 text-sm text-muted-foreground md:col-span-2">
          <input
            type="checkbox"
            {...register("consentSms")}
            className="mt-1 h-4 w-4 shrink-0 accent-primary"
          />
          <span>
            J'accepte de recevoir par SMS les informations scolaires choisies.
            Mon numéro devra être vérifié et je pourrai modifier mes préférences
            dans mon profil.
          </span>
        </label>

        <div className="space-y-2">
          <Label htmlFor="email">
            Email <span className="text-red-500">*</span>
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="votre@email.com"
            {...register("email")}
            className={errors.email ? "border-red-500" : ""}
          />
          {errors.email && (
            <p className="text-sm text-red-500">{errors.email.message}</p>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="password">
              Mot de passe <span className="text-red-500">*</span>
            </Label>
            <Input
              id="password"
              type="password"
              placeholder="Min 8 caractères"
              {...register("password")}
              className={errors.password ? "border-red-500" : ""}
            />
            {errors.password && (
              <p className="text-sm text-red-500">{errors.password.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirmPassword">
              Confirmer le mot de passe <span className="text-red-500">*</span>
            </Label>
            <Input
              id="confirmPassword"
              type="password"
              placeholder="Confirmer le mot de passe"
              {...register("confirmPassword")}
              className={errors.confirmPassword ? "border-red-500" : ""}
            />
            {errors.confirmPassword && (
              <p className="text-sm text-red-500">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
            <input
              type="checkbox"
              {...register("acceptTerms")}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary"
            />
            <span>
              J'accepte les{" "}
              <Link
                href="/cgu"
                target="_blank"
                className="font-medium text-primary hover:underline"
              >
                Conditions Générales d'Utilisation
              </Link>{" "}
              et la{" "}
              <Link
                href="/confidentialite"
                target="_blank"
                className="font-medium text-primary hover:underline"
              >
                politique de confidentialité
              </Link>
            </span>
          </label>
          {errors.acceptTerms && (
            <p className="text-sm text-red-500">{errors.acceptTerms.message}</p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full bg-primary hover:bg-primary/90 text-white"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Création en cours..." : "Créer un compte"}
        </Button>

        {serverError && (
          <div className="text-center text-sm text-red-500">{serverError}</div>
        )}

        <div className="text-center text-sm">
          Déjà un compte ?{" "}
          <Link
            href="/login"
            className="font-medium text-primary hover:underline"
          >
            Connectez-vous
          </Link>
        </div>
      </form>
    </div>
  );
}
