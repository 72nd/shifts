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
