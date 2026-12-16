document.addEventListener('alpine:init', () => {
    Alpine.data('indexPage', () => ({
        planToken: '',

        async createNewPlan() {
            window.location.href = '/plans/new';
        },

        async joinPlan() {
            if (!this.planToken) {
                // TODO: Show error message to user
                return;
            }

            try {
                const response = await fetch(`/api/plans/${this.planToken}`);
                if (!response.ok) {
                    throw new Error('Plan not found');
                }

                window.location.href = `/plans/${this.planToken}`;
            } catch (error) {
                console.error('Error joining plan:', error);
                // TODO: Show error message to user
            }
        }
    }));

    // Hero owl (decorative, the main element of the hero): the pupils follow the mouse. Touch and
    // prefers-reduced-motion: the pupils keep the default look (straight ahead). TRAVEL matches HERO_PUPIL_TRAVEL in scripts/icons/build.py;
    // the default look sits in the generated owl-hero partial.
    Alpine.data('owlLook', () => ({
        TRAVEL: 16,
        dx: 0,
        dy: 2,
        reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,

        look(e) {
            if (this.reduced || e.pointerType !== 'mouse') return;
            const r = this.$el.getBoundingClientRect();
            const vx = e.clientX - (r.left + r.width / 2);
            const vy = e.clientY - (r.top + r.height * 0.34); // eyes sit at a third of the owl's height
            const dist = Math.hypot(vx, vy) || 1;
            const reach = Math.min(1, dist / (r.width * 0.5)) * this.TRAVEL;
            this.dx = Math.round((vx / dist) * reach);
            this.dy = Math.round((vy / dist) * reach);
        },
    }));

    // Hero slideshow: the plan views, a caption names the current one. Changes by itself while the pointer is
    // not on it; not at all under prefers-reduced-motion (then only the first slide is shown).
    Alpine.data('heroSlides', () => ({
        views: [
            { id: 'timeline', labelKey: 'shift_plans.view.view_mode_timeline' },
            { id: 'timetable', labelKey: 'shift_plans.view.view_mode_timetable' },
            { id: 'list', labelKey: 'shift_plans.view.view_mode_list' },
            { id: 'stats', labelKey: 'shift_plans.view.statistics' },
            { id: 'coordinate', labelKey: 'shift_plans.view.coordination' },
        ],
        current: 0,
        timer: null,

        init() {
            this.start();
        },

        start() {
            if (this.timer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            this.timer = setInterval(() => {
                this.current = (this.current + 1) % this.views.length;
            }, 3500);
        },

        pause() {
            clearInterval(this.timer);
            this.timer = null;
        },

        destroy() {
            this.pause();
        },
    }));
});
