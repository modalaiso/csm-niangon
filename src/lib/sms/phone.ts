export type PhoneNormalizationError =
  | "empty"
  | "invalid_format"
  | "wrong_country"
  | "incomplete";

export type PhoneNormalization =
  | { valid: true; normalizedPhone: string; providerAddress: string }
  | { valid: false; reason: PhoneNormalizationError };

export function normalizeCotedIvoirePhone(input: string): PhoneNormalization {
  let value = input.trim();
  if (!value) return { valid: false, reason: "empty" };

  if (/^tel:/i.test(value)) value = value.slice(4);
  if (!/^[+\d\s().-]+$/.test(value)) {
    return { valid: false, reason: "invalid_format" };
  }

  value = value.replace(/[\s().-]/g, "");
  if (value.startsWith("00")) value = `+${value.slice(2)}`;
  if (value.startsWith("225")) value = `+${value}`;
  if (!value.startsWith("+") && value.startsWith("0")) {
    value = `+225${value}`;
  }

  if (!/^\+\d+$/.test(value)) {
    return { valid: false, reason: "invalid_format" };
  }
  if (!value.startsWith("+225")) {
    return { valid: false, reason: "wrong_country" };
  }
  if (!/^\+2250\d{9}$/.test(value)) {
    return { valid: false, reason: "incomplete" };
  }

  return {
    valid: true,
    normalizedPhone: value,
    providerAddress: `tel:${value}`,
  };
}

export function describePhoneError(reason: PhoneNormalizationError): string {
  switch (reason) {
    case "empty":
      return "Numéro vide";
    case "invalid_format":
      return "Format de numéro invalide";
    case "wrong_country":
      return "Seuls les numéros de Côte d'Ivoire (+225) sont acceptés";
    case "incomplete":
      return "Numéro ivoirien incomplet ou invalide";
  }
}
