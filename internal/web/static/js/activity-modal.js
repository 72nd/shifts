import { Modal } from './modal.js';
import { ActivityLog } from './activity-log.js';
import { formatDate, formatTime, parseDateTime } from './datetime.js';

/** Dialog with the activity log of one shift (admin, auth proxy). */
export class ActivityModal extends Modal {
    constructor(planToken, adminToken, timeZone) {
        super('shift_activity_modal');
        this.log = new ActivityLog({ token: planToken, adminToken, timeZone });
        this.title = '';
        this.when = '';
    }

    /** Shows the log of a shift; adminToken may have changed since the dialog was created. */
    openWith(shift, type, adminToken) {
        const lang = this.log.lang();
        this.log.adminToken = adminToken;
        this.log.reset(shift.id);
        const de = type?.title_de, en = type?.title_en;
        this.title = lang === 'en' ? (en || de || '') : (de || en || '');
        const start = parseDateTime(shift.start_time);
        this.when = `${formatDate(start, lang, { weekday: 'short', day: '2-digit', month: '2-digit' })} ${formatTime(start, lang)}`;
        this.open();
        this.log.load();
    }

    /** Live update while the dialog is open. */
    refresh() {
        const dialog = document.getElementById(this.modalId);
        if (dialog?.open) this.log.load(true);
    }
}
