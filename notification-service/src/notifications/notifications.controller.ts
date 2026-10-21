import { Controller, Get, Patch, Param, Query } from '@nestjs/common';
import { NotificationsService } from './notifications.service';

@Controller()
export class NotificationsController {
    constructor(private readonly notificationsService: NotificationsService) { }

    // Healthcheck endpoint untuk docker & monitoring
    @Get('healthz')
    getHealth() {
        return {
            status: 'ok',
            service: 'notification-service',
            uptime: process.uptime(),
            timestamp: new Date().toISOString(),
        };
    }

    // Ambil list notifikasi untuk admin-dashboard
    @Get('api/v1/notifications')
    getNotifications(@Query('limit') limit?: string) {
        const parsedLimit = limit ? parseInt(limit, 10) : 20;
        return this.notificationsService.getNotifications(parsedLimit);
    }

    // Tandai satu notifikasi sudah dibaca
    @Patch('api/v1/notifications/:id/read')
    markAsRead(@Param('id') id: string) {
        const success = this.notificationsService.markAsRead(id);
        return { success, id };
    }

    // Tandai semua notifikasi sudah dibaca
    @Patch('api/v1/notifications/read-all')
    markAllAsRead() {
        this.notificationsService.markAllAsRead();
        return { success: true };
    }
}
