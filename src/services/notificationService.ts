import { unstable_rethrow } from "next/navigation";
import { adminDb } from "@/lib/firebase/firestore";
import type { Notification, NotificationType } from "@/types/entities";

/**
 * Notification service — user notifications (`notifications` collection).
 * Server-side only; users read/mark their own via Security Rules / server code.
 */

export async function createNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
  data?: Record<string, unknown> | null;
}): Promise<Notification | null> {
  try {
    const row = {
      user_id: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link ?? null,
      data: params.data ?? null,
      read: false,
      created_at: new Date().toISOString(),
    };
    const id = await adminDb.create("notifications", row);
    return { id, ...row } as Notification;
  } catch (err) {
    unstable_rethrow(err);
    console.error("Error creating notification:", err);
    return null;
  }
}

export async function fetchUserNotifications(userId: string, unreadOnly = false, limit = 20): Promise<Notification[]> {
  try {
    const rows = await adminDb.list<Notification>("notifications", {
      limit:Math.max(1,Math.min(limit,100)),orderBy:[["created_at","desc"]],
      where: [
        ["user_id", "==", userId],
        ...(unreadOnly ? ([["read", "==", false]] as [string, "==", unknown][]) : []),
      ],
    });
    return rows.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit);
  } catch (err) {
    unstable_rethrow(err);
    console.error("Error fetching notifications:", err);
    return [];
  }
}

/** Marks one notification read — only if it belongs to `userId`. */
export async function markNotificationAsRead(notificationId: string, userId: string): Promise<boolean> {
  try {
    const n = await adminDb.get<Notification>("notifications", notificationId);
    if (!n || n.user_id !== userId) return false;
    await adminDb.update("notifications", notificationId, { read: true });
    return true;
  } catch (err) {
    unstable_rethrow(err);
    return false;
  }
}

export async function markAllNotificationsAsRead(userId: string): Promise<boolean> {
  try {
    const unread = await adminDb.list<Notification>("notifications", {select:["read"],
      where: [["user_id", "==", userId], ["read", "==", false]],
    });
    for(let i=0;i<unread.length;i+=400)await adminDb.batch(unread.slice(i,i+400).map(n=>({op:"update",col:"notifications",id:n.id,data:{read:true}})));
    return true;
  } catch (err) {
    unstable_rethrow(err);
    return false;
  }
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  try {
    return await adminDb.count("notifications", { where: [["user_id", "==", userId], ["read", "==", false]] });
  } catch (err) {
    unstable_rethrow(err);
    return 0;
  }
}
