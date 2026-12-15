// Position in the help (heading index) kept across a language switch, and whether the page was just opened.
let lastIndex = -1;
let firstLoad = true;

document.addEventListener('alpine:init', () => {
    Alpine.data('helpDoc', () => ({
        open: false, // phone: contents menu
        section: '', // ID of the level 2 heading being read
        current: '', // ID of the heading being read (level 2 or 3)
        titles: {},
        headings: [],
        parents: {},
        frame: 0,
        onScroll: null,

        init() {
            this.headings = [...this.$root.querySelectorAll('article h2[id], article h3[id]')];
            const titles = {};
            this.$root.querySelectorAll('[data-toc]').forEach((el) => {
                this.parents[el.dataset.toc] = el.dataset.parent || el.dataset.toc;
                titles[el.dataset.toc] = el.textContent.trim();
            });
            this.titles = titles;

            this.onScroll = () => {
                if (this.frame) return;
                this.frame = requestAnimationFrame(() => {
                    this.frame = 0;
                    this.update();
                });
            };
            window.addEventListener('scroll', this.onScroll, { passive: true });

            this.$nextTick(() => {
                // Direct link with #section on the first load; after a language switch stay at the same place.
                const hash = decodeURIComponent(location.hash.slice(1));
                const target = firstLoad && hash ? document.getElementById(hash) : this.headings[lastIndex];
                if (target) target.scrollIntoView();
                firstLoad = false;
                this.update();
            });
        },

        destroy() {
            window.removeEventListener('scroll', this.onScroll);
            cancelAnimationFrame(this.frame);
        },

        // The heading being read is the last one that has reached the top of the window.
        update() {
            let index = -1;
            for (let i = 0; i < this.headings.length; i++) {
                if (this.headings[i].getBoundingClientRect().top > 140) break;
                index = i;
            }
            const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
            if (atEnd) index = this.headings.length - 1;
            lastIndex = index;
            this.current = index >= 0 ? this.headings[index].id : '';
            this.section = this.parents[this.current] || '';
        },
    }));
});
