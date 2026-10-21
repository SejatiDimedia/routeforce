export type NotificationType = 'success' | 'warning' | 'danger' | 'info';

export interface AppNotification {
    id: string;
    orderId?: string;
    title: string;
    message: string;
    type: NotificationType;
    channel: 'email' | 'whatsapp' | 'telegram' | 'system';
    isRead: boolean;
    createdAt: string;
}
