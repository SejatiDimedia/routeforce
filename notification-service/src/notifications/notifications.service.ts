import { Injectable, Logger } from '@nestjs/common';
import { AppNotification, NotificationType } from './notification.entity';
import * as crypto from 'crypto';

@Injectable()
export class NotificationsService {
    private readonly logger = new Logger(NotificationsService.name);
    private notifications: AppNotification[] = [];
    private readonly maxLimit = 100;

    addNotification(params: {
        orderId?: string;
        title: string;
        message: string;
        type: NotificationType;
        channel: 'email' | 'whatsapp' | 'telegram' | 'system';
    }): AppNotification {
        const item: AppNotification = {
            id: crypto.randomUUID(),
            orderId: params.orderId,
            title: params.title,
            message: params.message,
            type: params.type,
            channel: params.channel,
            isRead: false,
            createdAt: new Date().toISOString(),
        };

        this.notifications.unshift(item);
        if (this.notifications.length > this.maxLimit) {
            this.notifications.pop();
        }

        this.logger.log(`[Store] Stored notification #${item.id.slice(0, 8)} (${item.title})`);
        return item;
    }

    getNotifications(limit: number = 20) {
        return {
            unreadCount: this.notifications.filter((n) => !n.isRead).length,
            total: this.notifications.length,
            items: this.notifications.slice(0, limit),
        };
    }

    markAsRead(id: string): boolean {
        const item = this.notifications.find((n) => n.id === id);
        if (item) {
            item.isRead = true;
            return true;
        }
        return false;
    }

    markAllAsRead(): void {
        this.notifications.forEach((n) => (n.isRead = true));
    }
}
