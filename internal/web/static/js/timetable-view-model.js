import {
    MINUTES_PER_DAY,
    assignOverlapLanes,
    buildDaySegments,
    clampToDay,
    createHourScale,
    formatClock,
    markHandovers,
    parseBoundaryTime,
    resolveDayContext
} from './timetable-view-layout.js';
import { parseDateTime, parseDate, formatTime, addMinutes, addDays, dateKey as toDateKey } from './datetime.js';

// Number of type colours the headers rotate through (see --type-N in timetable.css)
const TYPE_TONES = 8;

/**
 * Fill state of a shift for the fill pill: status `empty`, `partial`, `full`, `unlimited` or `placeholder` (0 places) and the
 * text "n/m" ("n/∞" without limit). The single source for all views.
 */
export function fillState(count, required) {
    if (required === 0) {
        // Placeholder: no places. Entries from before it became one stay visible as "n/0"
        return { status: 'placeholder', text: count ? `${count}/0` : '–' };
    }
    if (required === -1) {
        return { status: 'unlimited', text: `${count}/∞` };
    }
    let status = 'partial';
    if (count === 0) {
        status = 'empty';
    } else if (count >= required) {
        status = 'full';
    }
    // over: more people than places (never for unlimited shifts); shown light green in all views
    return { status, text: `${count}/${required}`, over: required > 0 && count > required };
}

// Second guard next to the server validation: only http(s) links become an href.
export function safeLinkUrl(url) {
    return /^https?:\/\//i.test(url || '') ? url : '';
}

/**
 * Second guard for plan links (server rules: validatePlanLinkURL): http(s) with a host, mailto: with one "@",
 * tel: with 3 to 32 characters of 0-9 + - . ( ), no spaces. Anything else becomes ''.
 */
export function safePlanLinkUrl(url) {
    const u = url || '';
    if (/[\s\u0000-\u001f]/.test(u) || u.length > 2048) return '';
    if (/^https?:\/\/[^/?#]+/i.test(u)) return u;
    if (/^mailto:/i.test(u)) {
        const rest = u.slice(7);
        const addr = rest.split('?')[0];
        return !rest.startsWith('//') && addr.split('@').length === 2 && addr !== '@' ? u : '';
    }
    if (/^tel:/i.test(u)) return /^(\+)?[0-9().-]{2,31}$/.test(u.slice(4)) && u.slice(4).length >= 3 ? u : '';
    return '';
}

function getLocalizedValue({ de, en }, isMultilingual, locale) {
    if (!isMultilingual) {
        return en ?? de ?? '';
    }
    if (locale === 'de') {
        return de ?? en ?? '';
    }
    return en ?? de ?? '';
}

function formatTimeRange(date, durationMinutes, locale) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
        return '';
    }

    const safeDuration = Number.isFinite(durationMinutes) ? durationMinutes : 0;
    const endDate = addMinutes(date, safeDuration);

    const formatter = new Intl.DateTimeFormat(locale === 'de' ? 'de-DE' : 'en-GB', {
        timeZone: 'UTC',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });

    return `${formatter.format(date)} – ${formatter.format(endDate)}`;
}

/** Long day label, e.g. "Saturday, December 20" (no day count). */
function formatDisplayDate(date, locale) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
        return '';
    }
    return new Intl.DateTimeFormat(locale === 'de' ? 'de-DE' : 'en-US', {
        timeZone: 'UTC',
        weekday: 'long',
        month: 'long',
        day: 'numeric'
    }).format(date);
}

/** The day entry for a key, created on first use. */
function getDay(dayMap, key, date) {
    if (!dayMap.has(key)) {
        dayMap.set(key, { dateKey: key, date, columns: new Map() });
    }
    return dayMap.get(key);
}

function newColumn(typeMeta) {
    return { typeId: typeMeta.id, typeTitle: typeMeta.title, tone: typeMeta.tone, typeHasShifts: typeMeta.shiftCount > 0, shifts: [] };
}

/** The column of a shift type within a day, created on first use. */
function getColumn(dayEntry, typeMeta) {
    if (!dayEntry.columns.has(typeMeta.id)) {
        dayEntry.columns.set(typeMeta.id, newColumn(typeMeta));
    }
    return dayEntry.columns.get(typeMeta.id);
}

/**
 * One drawn box of a shift. `id` is the shift, `cellKey` the box: a shift reaching past
 * midnight is drawn once per day it touches (see continuation boxes below).
 */
function normalizeShift({
    shift,
    typeMeta,
    offsetMinutes,
    locale,
    isMultilingual,
    collaborativeMode,
    dimmed,
    highlighted
}) {
    const participants = Array.isArray(shift.participants) ? shift.participants : [];
    const declinedParticipants = Array.isArray(shift.declinedParticipants) ? shift.declinedParticipants : [];
    const required = typeof shift.required === 'number' ? shift.required : 0;
    const fullDuration = Math.max(Number(shift.duration) || 0, 0);
    const startMinutes = clampToDay(offsetMinutes);
    // Drawn only up to the end of the day; the rest becomes a continuation (see splitAtDayEnd)
    const durationMinutes = Math.min(fullDuration, MINUTES_PER_DAY - startMinutes);
    const endMinutes = startMinutes + durationMinutes;

    const { status: fillStatus, text: fillText } = fillState(participants.length, required);

    // Determine if user can register for this shift
    // In collaborative mode, users can register even if the shift is full
    const isLocked = Boolean(shift.is_locked);
    const canRegister = !isLocked && required !== 0 && (collaborativeMode || required === -1 || participants.length < required);

    return {
        id: shift.id,
        cellKey: String(shift.id), // expand/overflow state is kept per drawn box (a midnight shift has two)
        typeId: typeMeta.id,
        typeTitle: typeMeta.title,
        startMinutes,
        endMinutes: Math.max(endMinutes, startMinutes + 5),
        durationMinutes,
        lengthMinutes: fullDuration,
        startTime: shift.start_time,
        overflowMinutes: fullDuration - durationMinutes,
        isContinuation: false,
        isMain: true, // the part of a midnight shift that carries count, time and names (see below)
        displayStart: formatTime(parseDateTime(shift.start_time), locale),
        displayTime: formatTimeRange(parseDateTime(shift.start_time), fullDuration, locale),
        participants,
        declinedParticipants,
        participantsCount: participants.length,
        required,
        unlimited: required === -1,
        fillRatio: required > 0 ? Math.min(participants.length / required, 1) : 1,
        fillText,
        fillStatus,
        canRegister,
        comment: getLocalizedValue({
            de: shift.comment_de,
            en: shift.comment_en
        }, isMultilingual, locale),
        commentHtml: getLocalizedValue({
            de: shift.comment_de_html,
            en: shift.comment_en_html
        }, isMultilingual, locale),
        linkUrl: safeLinkUrl(shift.link_url),
        linkLabel: getLocalizedValue({
            de: shift.link_label_de || undefined,
            en: shift.link_label_en || undefined
        }, isMultilingual, locale) || window.AlpineI18n?.t('shift_plans.view.link_default') || '',
        tone: typeMeta.tone,
        isLocked,
        dimmed,
        highlighted
    };
}

/**
 * Splits one day into drawn segments (see buildDaySegments) and distributes the
 * shifts and columns over them. Shifts get `segmentTop`, their start in minutes
 * relative to their segment, which is what the template positions them by.
 */
function buildDaySegmentsForDay(dateKey, columns, boundaryMinutes, expandedGaps, extra) {
    const intervals = [...extra];
    columns.forEach(column => column.shifts.forEach(shift => {
        intervals.push({ start: shift.startMinutes, end: shift.endMinutes });
    }));

    const segments = buildDaySegments(intervals, { dateKey, expandedGaps }).map(segment => {
        const from = formatClock(segment.start, boundaryMinutes);
        const to = formatClock(segment.end, boundaryMinutes);
        if (segment.kind === 'gap') {
            return { ...segment, from, to, hours: Math.round((segment.end - segment.start) / 60) };
        }
        return {
            ...segment,
            slots: createHourScale(15, segment.start, segment.end, boundaryMinutes),
            slotCount: (segment.end - segment.start) / 15,
            columns: columns.map(column => {
                const shifts = column.shifts.filter(shift =>
                    shift.startMinutes >= segment.start && shift.startMinutes < segment.end);
                shifts.forEach(shift => { shift.segmentTop = shift.startMinutes - segment.start; });
                return { ...column, shifts };
            })
        };
    });
    const firstVisible = segments.find(segment => segment.kind === 'visible');
    if (firstVisible) firstVisible.isFirstVisible = true;
    return segments;
}

export function buildTimetableModel({
    shiftTypes = [],
    plan = {},
    locale = 'en',
    expandedGaps = {},
    extraIntervals = {}, // day key -> [{ start, end }] besides the shifts: not collapsed, and enough for a day of its own
    isTypeHidden = () => false, // hidden types leave no column or row, and no day of their own
    isDimmed = () => false,
    highlightMatches = false // a shift filter is active: matching shifts stand out, the others are dimmed
}) {
    const boundaryMinutes = parseBoundaryTime(plan.day_boundary_time || '00:00');
    const isMultilingual = Boolean(plan.is_multilingual);
    const collaborativeMode = Boolean(plan.collaborative_mode);
    const showHandovers = plan.show_handovers !== false;
    // The colour follows the position among all types, so hiding one does not repaint the others
    const visibleTypes = shiftTypes
        .map((type, index) => ({ type, tone: index % TYPE_TONES })) // tone: see timetable.css ([data-tone])
        .filter(({ type }) => !isTypeHidden(type.id));
    const normalizedTypes = visibleTypes.map(({ type, tone }) => {
        const title = getLocalizedValue({
            de: type.title_de,
            en: type.title_en
        }, isMultilingual, locale);

        return {
            id: type.id,
            title,
            tone,
            shiftCount: Array.isArray(type.shifts) ? type.shifts.length : 0
        };
    });

    const dayMap = new Map();

    visibleTypes.forEach(({ type }, index) => {
        const typeMeta = normalizedTypes[index];
        if (!typeMeta || !Array.isArray(type.shifts)) {
            return;
        }

        type.shifts.forEach(shift => {
            const startDate = parseDateTime(shift.start_time);
            if (!startDate) {
                return;
            }

            const { dateKey, offsetMinutes, normalizedDate } = resolveDayContext(startDate, boundaryMinutes);

            const dayEntry = getDay(dayMap, dateKey, normalizedDate);
            const column = getColumn(dayEntry, typeMeta);
            const normalized = normalizeShift({
                shift,
                typeMeta,
                offsetMinutes,
                locale,
                isMultilingual,
                collaborativeMode,
                dimmed: isDimmed(shift),
                highlighted: highlightMatches && !isDimmed(shift)
            });
            column.shifts.push(normalized);

            // A shift reaching past the end of its day continues at the top of the following day(s)
            let rest = normalized.overflowMinutes;
            const parts = [normalized];
            let continuationDate = normalizedDate;
            while (rest > 0) {
                continuationDate = addDays(continuationDate, 1);
                const key = toDateKey(continuationDate);
                const nextColumn = getColumn(getDay(dayMap, key, continuationDate), typeMeta);
                const visible = Math.min(rest, MINUTES_PER_DAY);
                rest -= visible;
                const continuation = {
                    ...normalized,
                    startMinutes: 0,
                    endMinutes: Math.max(visible, 5),
                    durationMinutes: visible,
                    overflowMinutes: rest,
                    isContinuation: true,
                    cellKey: `${normalized.id}@${key}`
                };
                nextColumn.shifts.push(continuation);
                parts.push(continuation);
            }
            // Count, time and names go on the longest part (the first one on a tie), so a short part before
            // midnight does not hide them
            const main = parts.reduce((best, part) => part.durationMinutes > best.durationMinutes ? part : best);
            parts.forEach(part => { part.isMain = part === main; });
        });
    });

    Object.keys(extraIntervals).forEach(key => getDay(dayMap, key, parseDate(key)));

    // Lane of every shift that continues into the next day, so its continuation can take the same lane
    const continuedLanes = new Map();

    const days = Array.from(dayMap.values())
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
        .map(dayEntry => {
            const columns = normalizedTypes.map(typeMeta => {
                const column = dayEntry.columns.get(typeMeta.id) || newColumn(typeMeta);
                column.shifts.forEach(shift => {
                    if (shift.isContinuation) shift.fixedLane = continuedLanes.get(shift.id);
                });
                if (showHandovers) markHandovers(column.shifts);
                assignOverlapLanes(column.shifts);
                column.shifts.forEach(shift => {
                    if (shift.overflowMinutes > 0) continuedLanes.set(shift.id, shift.laneIndex);
                });
                return {
                    ...column,
                    hasShifts: column.shifts.length > 0
                };
            });

            const segments = buildDaySegmentsForDay(dayEntry.dateKey, columns, boundaryMinutes, expandedGaps, extraIntervals[dayEntry.dateKey] ?? []);
            return {
                dateKey: dayEntry.dateKey,
                dateLabel: formatDisplayDate(dayEntry.date, locale),
                date: dayEntry.date,
                columns,
                hasShifts: columns.some(column => column.hasShifts),
                segments,
                // Exact height of the day (placeholder size for content-visibility)
                visibleSlots: segments.reduce((sum, segment) => sum + (segment.slotCount || 0), 0),
                gapCount: segments.filter(segment => segment.kind === 'gap').length
            };
        })
        .filter(day => day.hasShifts || day.dateKey in extraIntervals);

    // Create continuous column structure for unified table
    const allColumns = [];
    days.forEach((day, dayIndex) => {
        day.columns.forEach((column, colIndex) => {
            allColumns.push({
                ...column,
                dayKey: day.dateKey,
                dayLabel: day.dateLabel,
                dayDate: day.date,
                dayIndex,
                isFirstColumnOfDay: colIndex === 0,
                isLastColumnOfDay: colIndex === day.columns.length - 1
            });
        });
    });

    return {
        days,
        allColumns,
        normalizedTypes, // Export normalized types for header
        hasAnyShifts: allColumns.some(col => col.hasShifts),
        meta: {
            boundaryMinutes,
            slotMinutes: 15,
            totalMinutes: MINUTES_PER_DAY,
            typeCount: normalizedTypes.length,
            dayCount: days.length
        }
    };
}

