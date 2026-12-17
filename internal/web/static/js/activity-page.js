import { ActivityLog } from './activity-log.js';
import { PlanRealtime } from './realtime.js';

document.addEventListener('alpine:init', () => {
    Alpine.data('activityPage', () => ({
        token: '',
        adminToken: '',
        plan: null,
        log: null,
        denied: false,
        showShift: true,
        realtime: null,

        async init() {
            const parts = window.location.pathname.split('/');
            this.token = parts[parts.length - 2];
            try {
                this.adminToken = localStorage.getItem(`admin_token_${this.token}`) || '';
            } catch (e) {
                this.adminToken = '';
            }
            this.log = new ActivityLog({
                token: this.token,
                adminToken: this.adminToken,
                timeZone: () => this.plan?.time_zone || 'UTC',
            });
            if (!this.adminToken) {
                this.denied = true;
                return;
            }
            try {
                const res = await fetch(`/api/plans/${this.token}`);
                if (res.ok) this.plan = await res.json();
            } catch (e) {
                console.error('activity: loading the plan failed', e);
            }
            await this.log.load();
            // A wrong or expired admin password is answered with 401
            if (this.log.error && !this.log.loaded) {
                const res = await fetch(`/api/plans/${this.token}/activity?limit=1`, { headers: { 'X-Admin-Token': this.adminToken } });
                if (res.status === 401 || res.status === 403) this.denied = true;
            }
            this.realtime = new PlanRealtime(this.token, {
                onChange: (scope) => {
                    if (scope === 'deleted') {
                        this.realtime.stop();
                        window.location.href = '/plan-deleted';
                        return;
                    }
                    return this.log.load(true);
                },
            });
            this.realtime.start();
        },

        get isAdmin() {
            return !!this.adminToken && !this.denied;
        },

        lang() {
            return window.AlpineI18n?.locale === 'en' ? 'en' : 'de';
        },

        planTitle() {
            if (!this.plan) return '';
            return this.lang() === 'de' ? (this.plan.title_de || this.plan.title_en) : (this.plan.title_en || this.plan.title_de);
        },

        backUrl() {
            return `/plans/${encodeURIComponent(this.token)}`;
        },
    }));
});
