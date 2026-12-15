import "server-only";

import type {
  Prisma,
  SmsAudienceType,
  SmsNotificationCategory,
  SmsParentContact,
  User,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { describePhoneError, normalizeCotedIvoirePhone } from "@/lib/sms/phone";

export interface SmsAudienceInput {
  audienceType: SmsAudienceType;
  audienceIds: string[];
  manualPhones?: string[];
  category?: SmsNotificationCategory | null;
}

export interface ResolvedSmsRecipient {
  phoneOriginal: string;
  normalizedPhone: string;
  parentContactId: string | null;
  userId: string | null;
}

export interface RejectedSmsRecipient {
  phoneOriginal: string;
  reason: string;
  parentContactId: string | null;
}

export interface SmsRecipientResolution {
  selectedCount: number;
  recipients: ResolvedSmsRecipient[];
  rejected: RejectedSmsRecipient[];
}

type UserPhone = Pick<User, "id" | "telephone">;
type ContactPhone = Pick<SmsParentContact, "id" | "originalPhone" | "userId">;

function eligibleUserWhere(
  category: SmsNotificationCategory | null | undefined,
): Prisma.UserWhereInput {
  return {
    role: "USER",
    telephone: { not: null },
    smsEnabled: true,
    smsConsentAt: { not: null },
    telephoneVerifiedAt: { not: null },
    ...(category
      ? {
          smsPreferences: {
            some: { category, enabled: true },
          },
        }
      : {}),
  };
}

function eligibleContactWhere(
  category: SmsNotificationCategory | null | undefined,
  studentIds?: string[],
): Prisma.SmsParentContactWhereInput {
  return {
    smsEnabled: true,
    consentAt: { not: null },
    verification: "VERIFIED",
    ...(category
      ? {
          preferences: {
            some: { category, enabled: true },
          },
        }
      : {}),
    ...(studentIds
      ? {
          students: {
            some: {
              studentId: { in: studentIds },
              smsEnabled: true,
            },
          },
        }
      : {}),
  };
}

async function findUserPhones(
  where: Prisma.UserWhereInput,
): Promise<UserPhone[]> {
  return prisma.user.findMany({
    where,
    select: { id: true, telephone: true },
  });
}

async function findContactPhones(
  where: Prisma.SmsParentContactWhereInput,
): Promise<ContactPhone[]> {
  return prisma.smsParentContact.findMany({
    where,
    select: { id: true, originalPhone: true, userId: true },
  });
}

function addUserPhones(
  sources: Array<{
    phone: string;
    userId: string | null;
    parentContactId: string | null;
  }>,
  users: UserPhone[],
) {
  for (const user of users) {
    if (user.telephone) {
      sources.push({
        phone: user.telephone,
        userId: user.id,
        parentContactId: null,
      });
    }
  }
}

function addContactPhones(
  sources: Array<{
    phone: string;
    userId: string | null;
    parentContactId: string | null;
  }>,
  contacts: ContactPhone[],
) {
  for (const contact of contacts) {
    sources.push({
      phone: contact.originalPhone,
      userId: null,
      parentContactId: contact.id,
    });
  }
}

async function addContactSources(
  sources: Array<{
    phone: string;
    userId: string | null;
    parentContactId: string | null;
  }>,
  contacts: ContactPhone[],
  category: SmsNotificationCategory | null,
) {
  addContactPhones(sources, contacts);
  const linkedUserIds = contacts.flatMap((contact) =>
    contact.userId ? [contact.userId] : [],
  );
  if (linkedUserIds.length) {
    addUserPhones(
      sources,
      await findUserPhones({
        ...eligibleUserWhere(category),
        id: { in: linkedUserIds },
      }),
    );
  }
}

export async function resolveSmsRecipients(
  input: SmsAudienceInput,
): Promise<SmsRecipientResolution> {
  const sources: Array<{
    phone: string;
    userId: string | null;
    parentContactId: string | null;
  }> = [];
  const category = input.category ?? null;
  let studentIds: string[] | undefined;

  if (input.audienceType === "ALL_PARENTS") {
    await addContactSources(
      sources,
      await findContactPhones(eligibleContactWhere(category)),
      category,
    );
    addUserPhones(
      sources,
      await findUserPhones({
        ...eligibleUserWhere(category),
        classe: { contains: "parent", mode: "insensitive" },
      }),
    );
  } else if (input.audienceType === "ALL_STUDENTS") {
    const students = await prisma.smsStudent.findMany({
      select: { id: true, accountUserId: true },
    });
    studentIds = students.map(({ id }) => id);
    await addContactSources(
      sources,
      await findContactPhones(eligibleContactWhere(category, studentIds)),
      category,
    );
    addUserPhones(
      sources,
      await findUserPhones({
        ...eligibleUserWhere(category),
        NOT: { classe: { contains: "parent", mode: "insensitive" } },
      }),
    );
  } else if (input.audienceType === "CLASS") {
    const classes = await prisma.schoolClass.findMany({
      where: { id: { in: input.audienceIds } },
      select: { id: true, name: true },
    });
    const classNames = classes.map(({ name }) => name);
    const students = await prisma.smsStudent.findMany({
      where: {
        OR: [
          { schoolClassId: { in: input.audienceIds } },
          ...(classNames.length ? [{ className: { in: classNames } }] : []),
        ],
      },
      select: { id: true, accountUserId: true },
    });
    studentIds = students.map(({ id }) => id);
    await addContactSources(
      sources,
      await findContactPhones(eligibleContactWhere(category, studentIds)),
      category,
    );

    const accounts = [
      ...new Set([
        ...students.flatMap((student) =>
          student.accountUserId ? [student.accountUserId] : [],
        ),
      ]),
    ];
    const users = await findUserPhones({
      ...eligibleUserWhere(category),
      OR: [
        { schoolClassId: { in: input.audienceIds } },
        ...(classNames.length ? [{ classe: { in: classNames } }] : []),
        ...(accounts.length ? [{ id: { in: accounts } }] : []),
      ],
    });
    addUserPhones(sources, users);
  } else if (
    input.audienceType === "GROUP" ||
    input.audienceType === "STUDENT_PARENTS"
  ) {
    const students = await prisma.smsStudent.findMany({
      where: { id: { in: input.audienceIds } },
      select: { id: true, accountUserId: true },
    });
    studentIds = students.map(({ id }) => id);
    await addContactSources(
      sources,
      await findContactPhones(eligibleContactWhere(category, studentIds)),
      category,
    );
    if (input.audienceType === "GROUP") {
      const accounts = students.flatMap((student) =>
        student.accountUserId ? [student.accountUserId] : [],
      );
      if (accounts.length) {
        addUserPhones(
          sources,
          await findUserPhones({
            ...eligibleUserWhere(category),
            id: { in: accounts },
          }),
        );
      }
    }
  } else if (input.audienceType === "TARGETED_USERS") {
    addUserPhones(
      sources,
      await findUserPhones({
        ...eligibleUserWhere(category),
        id: { in: input.audienceIds },
      }),
    );
  } else if (input.audienceType === "MANUAL") {
    for (const phone of input.manualPhones ?? []) {
      sources.push({ phone, userId: null, parentContactId: null });
    }
    const contacts = await findContactPhones({
      ...eligibleContactWhere(category),
      id: { in: input.audienceIds },
    });
    await addContactSources(sources, contacts, category);
  }

  const byPhone = new Map<string, ResolvedSmsRecipient>();
  const rejected: RejectedSmsRecipient[] = [];

  for (const source of sources) {
    const normalized = normalizeCotedIvoirePhone(source.phone);
    if (!normalized.valid) {
      rejected.push({
        phoneOriginal: source.phone,
        reason: describePhoneError(normalized.reason),
        parentContactId: source.parentContactId,
      });
      continue;
    }

    if (!byPhone.has(normalized.normalizedPhone)) {
      byPhone.set(normalized.normalizedPhone, {
        phoneOriginal: source.phone,
        normalizedPhone: normalized.normalizedPhone,
        parentContactId: source.parentContactId,
        userId: source.userId,
      });
    }
  }

  return {
    selectedCount: sources.length,
    recipients: [...byPhone.values()],
    rejected,
  };
}
