import { parseDateTime, parseDate, serializeDate, dateKey, logicalDay } from './datetime.js';
import { parseBoundaryTime } from './timetable-view-layout.js';

// URL value of ?status= mapped to a status filter value; unknown values are ignored
const URL_STATUS_VALUES = { open: 'not_full' };

export class FilterManager {
    constructor(dayBoundary = '00:00') {
        this.setDayBoundary(dayBoundary);
        // View setting, not a filter: show declined participations (only offered if there are any)
        this.showDeclined = false;
        this.reset();
    }

    // Apply filters from URL params (type, day, status, q). Called once on load; invalid values are ignored.
    applyUrlFilters(params) {
        const typeIds = (params.get('type') || '')
            .split(',')
            .map(part => part.trim())
            .filter(part => /^\d+$/.test(part))
            .map(Number)
            .filter(id => id > 0);
        this.selectedTypes = [...new Set(typeIds)];

        // day and status take comma-separated lists; a single value works as before
        const days = (params.get('day') || '').split(',').map(part => part.trim()).filter(day => {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
            const date = parseDate(day);
            // Reject impossible dates such as 2026-02-30 (they would roll over)
            return Boolean(date) && serializeDate(date) === day;
        });
        this.selectedDays = [...new Set(days)];

        const statuses = (params.get('status') || '').split(',')
            .map(part => URL_STATUS_VALUES[part.trim()])
            .filter(Boolean);
        this.selectedStatuses = [...new Set(statuses)];

        const query = (params.get('q') || '').trim();
        if (query) this.searchQuery = query.slice(0, 100);
    }

    // Set the plan's daily boundary ("HH:MM") used for the day filter
    setDayBoundary(boundary) {
        this.dayBoundaryMinutes = parseBoundaryTime(boundary || '00:00');
    }

    // Logical day key ("YYYY-MM-DD") of a shift, same as the list grouping; '' if invalid
    getShiftDayKey(shift) {
        const start = parseDateTime(shift.start_time);
        return start ? dateKey(logicalDay(start, this.dayBoundaryMinutes)) : '';
    }

    reset() {
        this.selectedTypes = [];
        this.selectedDays = [];
        this.selectedStatuses = [];
        this.searchQuery = '';
    }

    // Check if any filters are active
    hasActiveFilters() {
        return this.selectedTypes.length > 0 || this.hasShiftFilters();
    }

    // Filters that pick single shifts. Timetable and timeline highlight their matches; the type filter only hides
    hasShiftFilters() {
        return this.selectedDays.length > 0 ||
            this.selectedStatuses.length > 0 ||
            this.searchQuery.trim() !== '';
    }

    // Get count of active filters
    getActiveFilterCount() {
        let count = 0;
        if (this.selectedTypes.length > 0) count++;
        if (this.selectedDays.length > 0) count++;
        if (this.selectedStatuses.length > 0) count++;
        if (this.searchQuery.trim()) count++;
        return count;
    }

    // Toggle a type selection
    toggleType(typeId) {
        const index = this.selectedTypes.indexOf(typeId);
        if (index === -1) {
            this.selectedTypes.push(typeId);
        } else {
            this.selectedTypes.splice(index, 1);
        }
    }

    // Toggle a day ("YYYY-MM-DD") or a status value; several can be selected, none means no restriction
    toggleDay(day) {
        this.toggleIn(this.selectedDays, day);
    }

    toggleStatus(status) {
        this.toggleIn(this.selectedStatuses, status);
    }

    toggleIn(list, value) {
        const index = list.indexOf(value);
        if (index === -1) {
            list.push(value);
        } else {
            list.splice(index, 1);
        }
    }

    // Toggle all types
    toggleAllTypes(allTypeIds) {
        if (this.selectedTypes.length === allTypeIds.length) {
            this.selectedTypes = [];
        } else {
            this.selectedTypes = [...allTypeIds];
        }
    }

    // Clear all filters
    clearFilters() {
        this.reset();
    }

    // Whether the type filter leaves this type out
    isTypeHidden(typeId) {
        return this.selectedTypes.length > 0 && !this.selectedTypes.includes(typeId);
    }

    // Apply filters to shift types
    filterShiftTypes(shiftTypes) {
        if (!shiftTypes) return [];

        // First filter by selected types (if any)
        const filteredTypes = shiftTypes.filter(type => !this.isTypeHidden(type.id));

        // Then apply other filters to the shifts of each type, also to the day groups the grouped list renders
        return filteredTypes.map(type => ({
            ...type,
            shifts: this.filterShifts(type.shifts),
            shiftsByDate: (type.shiftsByDate || [])
                .map(group => ({ ...group, shifts: this.filterShifts(group.shifts) }))
                .filter(group => group.shifts.length > 0)
        }));
    }

    // Apply filters to shifts
    filterShifts(shifts) {
        if (!shifts) return [];

        return shifts.filter(shift => this.matchesFilters(shift));
    }

    // Whether a shift passes the day, status and name filters (the type filter hides whole types, see isTypeHidden)
    matchesFilters(shift) {
        // Day filter (any of the selected days)
        if (this.selectedDays.length > 0 && !this.selectedDays.includes(this.getShiftDayKey(shift))) {
            return false;
        }

        // Status filter (any of the selected statuses)
        if (this.selectedStatuses.length > 0 && !this.selectedStatuses.some(status => this.matchesStatus(status, shift))) {
            return false;
        }

        // Name search
        if (this.searchQuery.trim()) {
            const query = this.searchQuery.trim().toLowerCase();
            if (!shift.participants?.some(p => p.name.toLowerCase().includes(query))) {
                return false;
            }
        }

        return true;
    }

    // Whether a shift has the given status filter value
    matchesStatus(status, shift) {
        const participantCount = shift.participants?.length || 0;
        // Placeholders have no occupancy status
        if (shift.required === 0) return false;
        const percentage = (participantCount / shift.required) * 100;
        switch (status) {
            case 'empty':
                return participantCount === 0;
            case 'critical':
                return percentage < 50 && participantCount !== shift.required;
            case 'not_full':
                return participantCount < shift.required;
            case 'full':
                return participantCount === shift.required;
            case 'overbooked':
                // More participants than required slots; unlimited shifts (required === -1) never are
                return shift.required > 0 && participantCount > shift.required;
            default:
                return true;
        }
    }

    // Get available days from shift types
    getAvailableDays(shiftTypes) {
        const days = new Set();
        shiftTypes.forEach(type => {
            type.shifts.forEach(shift => {
                const key = this.getShiftDayKey(shift);
                if (key) days.add(key);
            });
        });
        return [...days].sort();
    }

    // Get selected type names with translations
    getSelectedTypeNames(shiftTypes, isMultilingual, currentLocale) {
        return shiftTypes
            .filter(type => this.selectedTypes.includes(type.id))
            .map(type => ({
                id: type.id,
                name: isMultilingual
                    ? (currentLocale === 'de' ? type.title_de : type.title_en)
                    : type.title_en
            }));
    }
} 