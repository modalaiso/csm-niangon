"use server";

import { PostStatus, PostType } from "@prisma/client";
import { getDashboardAuthContext } from "@/lib/auth/admin-guard";
import { MIN_POST_VIEW_SECONDS } from "@/lib/post-view-tracking";
import { prisma } from "@/lib/prisma";

export interface DashboardSummary {
  totalPosts: number;
  publishedPosts: number;
  draftPosts: number;
  archivedPosts: number;
  pendingComments: number;
  totalComments: number;
  activeAnnouncements: number;
  totalUsers: number;
  totalAdministrators: number;
  usersWithClass: number;
  qualifiedViews30Days: number;
  averagePostReadSeconds: number;
  recentPosts: {
    id: string;
    title: string;
    type: PostType;
    status: PostStatus;
    createdAt: Date;
    publishedAt: Date | null;
    author: { prenom: string; nom: string };
  }[];
  recentActivity: {
    id: string;
    action: string;
    targetType: string;
    createdAt: Date;
    actor: { prenom: string; nom: string };
  }[];
  topPosts: {
    id: string;
    title: string;
    type: string;
    views: number;
    averageReadSeconds: number;
  }[];
}

type DashboardSummaryResult =
  | DashboardSummary
  | { error: "auth_required" | "forbidden" | "unavailable" };

/** Résumé de la plateforme pour les cartes KPI de la vue d'ensemble */
export async function getDashboardSummary(): Promise<DashboardSummaryResult> {
  const auth = await getDashboardAuthContext();
  if (!auth.ok) {
    return { error: auth.error };
  }

  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const qualifiedViewsWhere = {
      createdAt: { gte: thirtyDaysAgo },
      durationSeconds: { gte: MIN_POST_VIEW_SECONDS },
      post: { status: PostStatus.PUBLISHED },
    };
    const [
      totalPosts,
      publishedPosts,
      draftPosts,
      archivedPosts,
      pendingComments,
      totalComments,
      activeAnnouncements,
      totalUsers,
      totalAdministrators,
      usersWithClass,
      viewStats,
      topPostGroups,
      recentPosts,
      recentActivity,
    ] = await Promise.all([
      prisma.post.count(),
      prisma.post.count({ where: { status: PostStatus.PUBLISHED } }),
      prisma.post.count({ where: { status: PostStatus.DRAFT } }),
      prisma.post.count({ where: { status: PostStatus.ARCHIVED } }),
      prisma.comment.count({ where: { isFlagged: true } }),
      prisma.comment.count(),
      prisma.post.count({
        where: {
          type: PostType.ANNONCE,
          status: PostStatus.PUBLISHED,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      }),
      prisma.user.count(),
      prisma.user.count({ where: { role: "ADMIN" } }),
      prisma.user.count({
        where: { role: "USER", schoolClassId: { not: null } },
      }),
      prisma.postView.aggregate({
        where: qualifiedViewsWhere,
        _count: { _all: true },
        _avg: { durationSeconds: true },
      }),
      prisma.postView.groupBy({
        by: ["postId"],
        where: qualifiedViewsWhere,
        _count: { postId: true },
        _avg: { durationSeconds: true },
        orderBy: { _count: { postId: "desc" } },
        take: 5,
      }),
      prisma.post.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          title: true,
          type: true,
          status: true,
          createdAt: true,
          publishedAt: true,
          author: { select: { prenom: true, nom: true } },
        },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          id: true,
          action: true,
          targetType: true,
          createdAt: true,
          actor: { select: { prenom: true, nom: true } },
        },
      }),
    ]);

    const topPostDetails = await prisma.post.findMany({
      where: { id: { in: topPostGroups.map((post) => post.postId) } },
      select: { id: true, title: true, type: true },
    });
    const postDetailsById = new Map(
      topPostDetails.map((post) => [post.id, post]),
    );
    const topPosts = topPostGroups.flatMap((group) => {
      const post = postDetailsById.get(group.postId);
      if (!post) return [];
      return [
        {
          ...post,
          views: group._count.postId,
          averageReadSeconds: Math.round(group._avg.durationSeconds ?? 0),
        },
      ];
    });

    return {
      totalPosts,
      publishedPosts,
      draftPosts,
      archivedPosts,
      pendingComments,
      totalComments,
      activeAnnouncements,
      totalUsers,
      totalAdministrators,
      usersWithClass,
      qualifiedViews30Days: viewStats._count._all,
      averagePostReadSeconds: Math.round(viewStats._avg.durationSeconds ?? 0),
      recentPosts,
      recentActivity,
      topPosts,
    };
  } catch (error) {
    console.error("Erreur lors du chargement du résumé dashboard:", error);
    return { error: "unavailable" };
  }
}
