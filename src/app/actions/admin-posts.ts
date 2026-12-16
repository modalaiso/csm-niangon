"use server";

import type { PostStatus, PostType } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getPostManagerAuthContext } from "@/lib/auth/admin-guard";
import { notifyNewPost } from "@/lib/notifications";
import { MIN_POST_VIEW_SECONDS } from "@/lib/post-view-tracking";
import {
  captureServerEvent,
  captureServerException,
} from "@/lib/posthog-server";
import { prisma } from "@/lib/prisma";
import { queueSmsForPublishedPost } from "@/lib/sms/campaigns";

const MAX_IMAGES = 15;

async function queuePublishedPostSms(postId: string, actorId: string) {
  try {
    await queueSmsForPublishedPost(postId, actorId);
  } catch (error) {
    console.error(
      "Erreur lors de la mise en file SMS de la publication:",
      error,
    );
  }
}

function slugify(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

async function generateUniqueSlug(title: string): Promise<string> {
  const base = slugify(title) || "post";
  const existingSlugs = await prisma.post.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  const usedSlugs = new Set(existingSlugs.map(({ slug }) => slug));
  let slug = base;
  let counter = 1;

  while (usedSlugs.has(slug)) {
    slug = `${base}-${counter}`;
    counter += 1;
  }

  return slug;
}

export interface CreatePostInput {
  type: PostType;
  title: string;
  summary: string;
  content: string;
  images: string[];
  tags: string[];
  status: "DRAFT" | "PUBLISHED";
  expiresAt: Date | null;
}

type CreatePostSuccess = { success: true; id: string; slug: string };
type CreatePostError = {
  error: "auth_required" | "forbidden" | "invalid" | "unknown";
};
type CreatePostResult = CreatePostSuccess | CreatePostError;

export async function createPost(
  input: CreatePostInput,
): Promise<CreatePostResult> {
  const auth = await getPostManagerAuthContext();
  if (!auth.ok) {
    return { error: auth.error };
  }

  const { id: userId } = auth.user;

  const title = input.title.trim();
  const summary = input.summary.trim();

  if (title.length < 5 || summary.length < 10) {
    return { error: "invalid" };
  }

  const isAnnouncement = input.type === "ANNONCE";
  const isInfo = input.type === "INFO";
  const images = isAnnouncement ? [] : input.images.slice(0, MAX_IMAGES);
  const expiresAt =
    (isAnnouncement || isInfo) &&
    input.expiresAt &&
    input.expiresAt.getTime() > Date.now()
      ? input.expiresAt
      : null;

  try {
    const slug = await generateUniqueSlug(title);
    const uniqueTags = Array.from(
      new Set(input.tags.map((t) => t.trim()).filter(Boolean)),
    );

    const post = await prisma.post.create({
      data: {
        type: input.type,
        title,
        slug,
        content: input.content.trim() || null,
        summary,
        images,
        thumbnail: images[0] ?? null,
        mediaUrl: null,
        authorId: userId,
        status: input.status as PostStatus,
        tags: uniqueTags,
        expiresAt,
        publishedAt: input.status === "PUBLISHED" ? new Date() : null,
      },
      select: { id: true, slug: true, type: true },
    });

    if (input.status === "PUBLISHED") {
      revalidatePath("/");
      await notifyNewPost({
        id: post.id,
        type: post.type,
        title,
        authorId: userId,
      });
      await queuePublishedPostSms(post.id, userId);
    }
    revalidatePath("/admin/posts");

    await captureServerEvent({
      distinctId: userId,
      event: "post_created",
      properties: {
        post_id: post.id,
        post_type: post.type,
        status: input.status,
        image_count: images.length,
        tag_count: uniqueTags.length,
      },
    });

    return { success: true, id: post.id, slug: post.slug };
  } catch (error) {
    console.error("Erreur lors de la création du post:", error);
    await captureServerException(error, userId);
    return { error: "unknown" };
  }
}

/* ------------------------------------------------------------------ */
/*                     Gestion des posts (dashboard)                   */
/* ------------------------------------------------------------------ */

export type AdminPostStatusFilter = "ALL" | PostStatus;
export type AdminPostTypeFilter = "ALL" | PostType;

export interface AdminPostRow {
  id: string;
  title: string;
  slug: string;
  type: PostType;
  status: PostStatus;
  createdAt: Date;
  publishedAt: Date | null;
  viewsToday: number;
  viewsTotal: number;
  likesCount: number;
  commentsCount: number;
  author: { username: string; prenom: string; nom: string };
}

export interface ListAdminPostsInput {
  status?: AdminPostStatusFilter;
  type?: AdminPostTypeFilter;
  search?: string;
  page?: number;
  pageSize?: number;
}

type ListAdminPostsSuccess = {
  posts: AdminPostRow[];
  total: number;
  page: number;
  pageSize: number;
};
type ListAdminPostsError = { error: "auth_required" | "forbidden" | "unknown" };
type ListAdminPostsResult = ListAdminPostsSuccess | ListAdminPostsError;

export async function listAdminPosts(
  input: ListAdminPostsInput = {},
): Promise<ListAdminPostsResult> {
  const auth = await getPostManagerAuthContext();
  if (!auth.ok) {
    return { error: auth.error };
  }

  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, input.pageSize ?? 15));
  const search = input.search?.trim();

  const where: Record<string, unknown> = {};
  if (input.status && input.status !== "ALL") where.status = input.status;
  if (input.type && input.type !== "ALL") where.type = input.type;
  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { slug: { contains: search, mode: "insensitive" } },
    ];
  }

  try {
    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          title: true,
          slug: true,
          type: true,
          status: true,
          createdAt: true,
          publishedAt: true,
          author: { select: { username: true, prenom: true, nom: true } },
          _count: { select: { likes: true, comments: true } },
        },
      }),
      prisma.post.count({ where }),
    ]);

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const postIds = posts.map((p) => p.id);

    const [todayViews, totalViews] = await Promise.all([
      prisma.postView.groupBy({
        by: ["postId"],
        where: {
          postId: { in: postIds },
          createdAt: { gte: startOfDay },
          durationSeconds: { gte: MIN_POST_VIEW_SECONDS },
        },
        _count: { postId: true },
      }),
      prisma.postView.groupBy({
        by: ["postId"],
        where: {
          postId: { in: postIds },
          durationSeconds: { gte: MIN_POST_VIEW_SECONDS },
        },
        _count: { postId: true },
      }),
    ]);

    const todayMap = new Map(
      todayViews.map((v) => [v.postId, v._count.postId]),
    );
    const totalMap = new Map(
      totalViews.map((v) => [v.postId, v._count.postId]),
    );

    const rows: AdminPostRow[] = posts.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      type: p.type,
      status: p.status,
      createdAt: p.createdAt,
      publishedAt: p.publishedAt,
      viewsToday: todayMap.get(p.id) ?? 0,
      viewsTotal: totalMap.get(p.id) ?? 0,
      likesCount: p._count.likes,
      commentsCount: p._count.comments,
      author: p.author,
    }));

    return { posts: rows, total, page, pageSize };
  } catch (error) {
    console.error("Erreur lors du chargement des posts admin:", error);
    return { error: "unknown" };
  }
}

type DeletePostSuccess = { success: true };
type DeletePostError = {
  error: "auth_required" | "forbidden" | "not_found" | "unknown";
};

export async function deletePost(
  postId: string,
): Promise<DeletePostSuccess | DeletePostError> {
  const auth = await getPostManagerAuthContext();
  if (!auth.ok) {
    return { error: auth.error };
  }

  try {
    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, title: true },
    });
    if (!post) return { error: "not_found" };

    await prisma.post.delete({ where: { id: postId } });

    await prisma.auditLog.create({
      data: {
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "DELETE_POST",
        targetType: "Post",
        targetId: postId,
        metadata: { title: post.title },
      },
    });

    revalidatePath("/admin/posts");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Erreur lors de la suppression du post:", error);
    return { error: "unknown" };
  }
}

type UpdateStatusSuccess = { success: true; status: PostStatus };
type UpdateStatusError = {
  error: "auth_required" | "forbidden" | "not_found" | "unknown";
};

export async function updatePostStatus(
  postId: string,
  status: PostStatus,
): Promise<UpdateStatusSuccess | UpdateStatusError> {
  const auth = await getPostManagerAuthContext();
  if (!auth.ok) {
    return { error: auth.error };
  }

  try {
    const existing = await prisma.post.findUnique({
      where: { id: postId },
      select: {
        status: true,
        publishedAt: true,
        type: true,
        title: true,
      },
    });
    if (!existing) return { error: "not_found" };

    await prisma.post.update({
      where: { id: postId },
      data: {
        status,
        publishedAt:
          status === "PUBLISHED" && !existing.publishedAt
            ? new Date()
            : existing.publishedAt,
      },
    });

    if (existing.status !== "PUBLISHED" && status === "PUBLISHED") {
      await notifyNewPost({
        id: postId,
        type: existing.type,
        title: existing.title,
        authorId: auth.user.id,
      });
      await queuePublishedPostSms(postId, auth.user.id);
    }

    await prisma.auditLog.create({
      data: {
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "UPDATE_POST_STATUS",
        targetType: "Post",
        targetId: postId,
        metadata: { from: existing.status, to: status },
      },
    });

    revalidatePath("/admin/posts");
    revalidatePath("/");
    revalidatePath(`/posts/${postId}`);
    return { success: true, status };
  } catch (error) {
    console.error("Erreur lors du changement de statut:", error);
    return { error: "unknown" };
  }
}

type BulkStatusSuccess = { success: true; updated: number };
type BulkStatusError = { error: "auth_required" | "forbidden" | "unknown" };

export async function bulkUpdatePostStatus(
  postIds: string[],
  status: PostStatus,
): Promise<BulkStatusSuccess | BulkStatusError> {
  const auth = await getPostManagerAuthContext();
  if (!auth.ok) {
    return { error: auth.error };
  }
  if (postIds.length === 0) return { success: true, updated: 0 };

  try {
    const newlyPublishedPosts =
      status === "PUBLISHED"
        ? await prisma.post.findMany({
            where: { id: { in: postIds }, status: { not: "PUBLISHED" } },
            select: { id: true },
          })
        : [];
    const result = await prisma.post.updateMany({
      where: { id: { in: postIds } },
      data: {
        status,
        ...(status === "PUBLISHED" ? { publishedAt: new Date() } : {}),
      },
    });

    for (const post of newlyPublishedPosts) {
      await queuePublishedPostSms(post.id, auth.user.id);
    }

    await prisma.auditLog.create({
      data: {
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "BULK_UPDATE_POST_STATUS",
        targetType: "Post",
        targetId: postIds.join(","),
        metadata: { status, count: result.count },
      },
    });

    revalidatePath("/admin/posts");
    revalidatePath("/");
    return { success: true, updated: result.count };
  } catch (error) {
    console.error("Erreur lors de la mise à jour groupée:", error);
    return { error: "unknown" };
  }
}

type BulkDeleteSuccess = { success: true; deleted: number };
type BulkDeleteError = { error: "auth_required" | "forbidden" | "unknown" };

export async function bulkDeletePosts(
  postIds: string[],
): Promise<BulkDeleteSuccess | BulkDeleteError> {
  const auth = await getPostManagerAuthContext();
  if (!auth.ok) {
    return { error: auth.error };
  }
  if (postIds.length === 0) return { success: true, deleted: 0 };

  try {
    const result = await prisma.post.deleteMany({
      where: { id: { in: postIds } },
    });

    await prisma.auditLog.create({
      data: {
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "BULK_DELETE_POSTS",
        targetType: "Post",
        targetId: postIds.join(","),
        metadata: { count: result.count },
      },
    });

    revalidatePath("/admin/posts");
    revalidatePath("/");
    return { success: true, deleted: result.count };
  } catch (error) {
    console.error("Erreur lors de la suppression groupée:", error);
    return { error: "unknown" };
  }
}

export interface AdminPostEditData {
  id: string;
  type: PostType;
  title: string;
  summary: string;
  content: string;
  images: string[];
  tags: string[];
  status: PostStatus;
  expiresAt: Date | null;
}

type GetPostForEditResult =
  | { post: AdminPostEditData }
  | { error: "auth_required" | "forbidden" | "not_found" | "unknown" };

export async function getPostForEdit(
  postId: string,
): Promise<GetPostForEditResult> {
  const auth = await getPostManagerAuthContext();
  if (!auth.ok) {
    return { error: auth.error };
  }

  try {
    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: {
        id: true,
        type: true,
        title: true,
        summary: true,
        content: true,
        images: true,
        tags: true,
        status: true,
        expiresAt: true,
      },
    });
    if (!post) return { error: "not_found" };

    return {
      post: {
        id: post.id,
        type: post.type,
        title: post.title,
        summary: post.summary,
        content: post.content ?? "",
        images: post.images,
        tags: post.tags,
        status: post.status,
        expiresAt: post.expiresAt,
      },
    };
  } catch (error) {
    console.error("Erreur lors du chargement du post pour édition:", error);
    return { error: "unknown" };
  }
}

export interface UpdatePostInput {
  type: PostType;
  title: string;
  summary: string;
  content: string;
  images: string[];
  tags: string[];
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  expiresAt: Date | null;
}

type UpdatePostSuccess = { success: true; id: string };
type UpdatePostError = {
  error: "auth_required" | "forbidden" | "invalid" | "not_found" | "unknown";
};

export async function updatePost(
  postId: string,
  input: UpdatePostInput,
): Promise<UpdatePostSuccess | UpdatePostError> {
  const auth = await getPostManagerAuthContext();
  if (!auth.ok) {
    return { error: auth.error };
  }

  const title = input.title.trim();
  const summary = input.summary.trim();
  if (title.length < 5 || summary.length < 10) {
    return { error: "invalid" };
  }

  try {
    const existing = await prisma.post.findUnique({
      where: { id: postId },
      select: { status: true, publishedAt: true },
    });
    if (!existing) return { error: "not_found" };

    const isAnnouncement = input.type === "ANNONCE";
    const isInfo = input.type === "INFO";
    const images = isAnnouncement ? [] : input.images.slice(0, MAX_IMAGES);
    const expiresAt =
      (isAnnouncement || isInfo) &&
      input.expiresAt &&
      input.expiresAt.getTime() > Date.now()
        ? input.expiresAt
        : null;
    const uniqueTags = Array.from(
      new Set(input.tags.map((t) => t.trim()).filter(Boolean)),
    );

    await prisma.post.update({
      where: { id: postId },
      data: {
        type: input.type,
        title,
        content: input.content.trim() || null,
        summary,
        images,
        thumbnail: images[0] ?? null,
        status: input.status as PostStatus,
        tags: uniqueTags,
        expiresAt,
        publishedAt:
          input.status === "PUBLISHED" && !existing.publishedAt
            ? new Date()
            : existing.publishedAt,
      },
    });

    if (!existing.publishedAt && input.status === "PUBLISHED") {
      await notifyNewPost({
        id: postId,
        type: input.type,
        title,
        authorId: auth.user.id,
      });
      await queuePublishedPostSms(postId, auth.user.id);
    }

    await prisma.auditLog.create({
      data: {
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "UPDATE_POST",
        targetType: "Post",
        targetId: postId,
        metadata: { from: existing.status, to: input.status },
      },
    });

    revalidatePath("/admin/posts");
    revalidatePath("/");
    revalidatePath(`/posts/${postId}`);

    await captureServerEvent({
      distinctId: auth.user.id,
      event: "post_updated",
      properties: {
        post_id: postId,
        post_type: input.type,
        previous_status: existing.status,
        status: input.status,
        image_count: images.length,
        tag_count: uniqueTags.length,
      },
    });

    return { success: true, id: postId };
  } catch (error) {
    console.error("Erreur lors de la modification du post:", error);
    await captureServerException(error, auth.user.id);
    return { error: "unknown" };
  }
}
