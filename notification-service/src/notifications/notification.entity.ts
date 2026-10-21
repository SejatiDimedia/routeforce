export type NotificationType =
    | 'order_created'
    | 'order_confirmed'
    | 'order_rejected'
    | 'invoice_generated'
    | 'credit_risk_alert'
    | 'success'
    | 'warning'
    | 'danger'
    | 'info';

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
