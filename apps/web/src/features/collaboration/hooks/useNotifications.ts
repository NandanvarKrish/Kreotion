import type { NotificationItem } from '@kreotion/shared';

export function useNotifications(_workspaceId: string | null) {
  const items: NotificationItem[] = [];

  return {
    items,
    unreadCount: 0,
    isLoading: false,
    error: null as Error | null,
    refetch: async () => Promise.resolve(),
    markRead: async (_notificationId: string) => Promise.resolve(),
    markAllRead: async () => Promise.resolve(),
  };
}
