import "server-only";

import type { PhoneNormalization } from "@/lib/sms/phone";

const TOKEN_URL = "https://api.orange.com/oauth/v3/token";
const SMS_BASE_URL = "https://api.orange.com/smsmessaging/v1";
const SMS_ADMIN_BASE_URL = "https://api.orange.com/sms/admin/v1";
const SENDER_ADDRESS = "tel:+2250000";

interface TokenResponse {
  access_token?: unknown;
  expires_in?: unknown;
}

interface OrangeErrorBody {
  code?: unknown;
  message?: unknown;
  description?: unknown;
  requestError?: {
    serviceException?: { messageId?: unknown; text?: unknown };
    policyException?: { messageId?: unknown; text?: unknown };
  };
}

export class OrangeApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly providerCode: string | null = null,
    readonly uncertain = false,
  ) {
    super(message);
    this.name = "OrangeApiError";
  }
}

let cachedToken: string | null = null;
let tokenExpiresAt = 0;
let tokenRequest: Promise<string> | null = null;

export function isOrangeSmsConfigured(): boolean {
  return Boolean(
    process.env.ORANGE_SMS_CLIENT_ID?.trim() &&
      process.env.ORANGE_SMS_CLIENT_SECRET?.trim(),
  );
}

async function responseJson(response: Response): Promise<unknown> {
  const body = await response.text();
  if (!body) return null;
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

function providerError(body: unknown, status: number): OrangeApiError {
  const error = body as OrangeErrorBody | null;
  const nested =
    error?.requestError?.serviceException ??
    error?.requestError?.policyException;
  const message =
    (typeof nested?.text === "string" && nested.text) ||
    (typeof error?.description === "string" && error.description) ||
    (typeof error?.message === "string" && error.message) ||
    `Erreur Orange HTTP ${status}`;
  const code =
    (typeof nested?.messageId === "string" && nested.messageId) ||
    (typeof error?.code === "string" && error.code) ||
    null;

  return new OrangeApiError(
    message,
    status,
    code,
    status === 408 || status >= 500,
  );
}

async function requestAccessToken(forceRefresh = false): Promise<string> {
  if (!isOrangeSmsConfigured()) {
    throw new OrangeApiError("Identifiants Orange SMS non configurés", null);
  }
  if (forceRefresh) {
    cachedToken = null;
    tokenExpiresAt = 0;
  }
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
  if (tokenRequest) return tokenRequest;

  tokenRequest = (async () => {
    const clientId = process.env.ORANGE_SMS_CLIENT_ID?.trim();
    const clientSecret = process.env.ORANGE_SMS_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new OrangeApiError("Identifiants Orange SMS non configurés", null);
    }

    let response: Response;
    try {
      const credentials = Buffer.from(
        [clientId, clientSecret].join(":"),
      ).toString("base64");
      response = await fetch(TOKEN_URL, {
        method: "POST",
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({ grant_type: "client_credentials" }),
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
    } catch {
      throw new OrangeApiError(
        "Impossible de joindre Orange pour le jeton",
        null,
      );
    }

    const body = await responseJson(response);
    if (!response.ok) throw providerError(body, response.status);

    const tokenBody = body as TokenResponse | null;
    if (
      typeof tokenBody?.access_token !== "string" ||
      (typeof tokenBody.expires_in !== "string" &&
        typeof tokenBody.expires_in !== "number")
    ) {
      throw new OrangeApiError(
        "Réponse de jeton Orange invalide",
        response.status,
      );
    }

    const expiresIn = Number(tokenBody.expires_in);
    if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
      throw new OrangeApiError(
        "Durée du jeton Orange invalide",
        response.status,
      );
    }

    cachedToken = tokenBody.access_token;
    tokenExpiresAt = Date.now() + Math.max(0, expiresIn - 60) * 1000;
    return cachedToken;
  })();

  try {
    return await tokenRequest;
  } finally {
    tokenRequest = null;
  }
}

function getSenderName(): string | null {
  const senderName = process.env.ORANGE_SMS_SENDER_NAME?.trim();
  if (!senderName) return null;
  if (!/^[A-Za-z0-9 ]{1,11}$/.test(senderName)) {
    throw new OrangeApiError(
      "Le Sender Name doit respecter le format Orange (11 caractères maximum)",
      null,
    );
  }
  return senderName;
}

export async function sendOrangeSms(
  recipient: PhoneNormalization & { valid: true },
  message: string,
): Promise<{ providerMessageId: string | null; acceptedAt: Date }> {
  const senderName = getSenderName();
  const encodedSender = encodeURIComponent(SENDER_ADDRESS);
  const url = `${SMS_BASE_URL}/outbound/${encodedSender}/requests`;
  let token = await requestAccessToken();

  for (let authAttempt = 0; authAttempt < 2; authAttempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          outboundSMSMessageRequest: {
            address: recipient.providerAddress,
            senderAddress: SENDER_ADDRESS,
            ...(senderName ? { senderName } : {}),
            outboundSMSTextMessage: { message },
          },
        }),
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      });
    } catch {
      throw new OrangeApiError(
        "Résultat d'envoi indéterminé après une erreur réseau",
        null,
        null,
        true,
      );
    }

    const body = await responseJson(response);
    if (response.status === 401 && authAttempt === 0) {
      token = await requestAccessToken(true);
      continue;
    }
    if (response.status !== 201) throw providerError(body, response.status);

    const responseBody = body as {
      outboundSMSMessageRequest?: { resourceURL?: unknown };
    } | null;
    const resourceUrl = responseBody?.outboundSMSMessageRequest?.resourceURL;
    const location = response.headers.get("location");
    const idSource =
      (typeof resourceUrl === "string" && resourceUrl) || location || "";

    return {
      providerMessageId:
        idSource.split("/").findLast((segment) => segment.length > 0) ?? null,
      acceptedAt: new Date(),
    };
  }

  throw new OrangeApiError("Authentification Orange refusée", 401);
}

export interface OrangeCredits {
  availableUnits: number;
  expiresAt: Date | null;
  refreshedAt: Date;
}

interface ContractBalance {
  availableUnits?: unknown;
  expirationDate?: unknown;
  expires?: unknown;
  status?: unknown;
  country?: unknown;
  serviceContracts?: ContractBalance[];
  contracts?: ContractBalance[];
}

function getContractExpiry(contract: ContractBalance): Date | null {
  const value = contract.expirationDate ?? contract.expires;
  if (typeof value !== "string" && typeof value !== "number") return null;

  const expiresAt = new Date(value);
  return Number.isFinite(expiresAt.getTime()) ? expiresAt : null;
}

function collectContracts(body: unknown): ContractBalance[] {
  if (Array.isArray(body)) return body as ContractBalance[];
  const record = body as {
    contracts?: ContractBalance[];
    purchaseOrders?: ContractBalance[];
    partnerContracts?: ContractBalance[];
  } | null;
  if (Array.isArray(record?.contracts)) return record.contracts;
  const groups = record?.purchaseOrders ?? record?.partnerContracts;
  if (Array.isArray(groups)) {
    return groups.flatMap(
      (group) => group.contracts ?? group.serviceContracts ?? [],
    );
  }
  return [];
}

export async function getOrangeSmsCredits(): Promise<OrangeCredits> {
  const token = await requestAccessToken();
  let response: Response;
  try {
    response = await fetch(`${SMS_ADMIN_BASE_URL}/contracts?country=CIV`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch {
    throw new OrangeApiError("Impossible de lire le solde Orange SMS", null);
  }

  const body = await responseJson(response);
  if (!response.ok) throw providerError(body, response.status);

  const now = new Date();
  const contracts = collectContracts(body)
    .filter(
      (contract) =>
        contract.country === undefined || contract.country === "CIV",
    )
    .filter(
      (contract) =>
        contract.status === undefined || contract.status === "ACTIVE",
    )
    .map((contract) => ({
      availableUnits: Number(contract.availableUnits),
      expiresAt: getContractExpiry(contract),
    }))
    .filter(
      (contract): contract is { availableUnits: number; expiresAt: Date } =>
        Number.isFinite(contract.availableUnits) &&
        contract.availableUnits >= 0 &&
        contract.expiresAt instanceof Date &&
        contract.expiresAt > now,
    );

  if (contracts.length === 0) {
    throw new OrangeApiError(
      "Orange n'a retourné aucun contrat SMS actif exploitable",
      response.status,
    );
  }

  return {
    availableUnits: contracts.reduce(
      (total, contract) => total + contract.availableUnits,
      0,
    ),
    expiresAt:
      contracts
        .map((contract) => contract.expiresAt)
        .filter((date) => Number.isFinite(date.getTime()))
        .sort((a, b) => a.getTime() - b.getTime())[0] ?? null,
    refreshedAt: now,
  };
}
