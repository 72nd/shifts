
Shifts is a collaborative shift planning tool designed for maximum accessibility. Experience shows that organising larger groups works best when all participants can edit the data independently. Examples of this principle include Etherpad or web-based spreadsheet tools.

**For Users** Do you just want an explanation of how to sign up for shifts? Then jump directly to [For Users](#for-users).

## Introduction

### Background and Goals

The programme was developed because previous shift planning tools did not meet the requirements of larger and more complexly organised collective events.

- For people who want to take on a shift, the tool should be _as easy to use as possible_. The lower the barriers to entry, the more likely it is that interested parties will actually sign up for one or more shifts. Shifts only requires a name from helpers – no email address, no login.
- Collaborative and collective organisational processes should be fully representable. The application _deliberately makes as few specifications as possible_ about how shift planning and allocation are concretely designed.
- The application should also be intuitive and comfortable to use on smartphones.
- Managing _many shifts_ should be possible without compromising the clarity and compactness of the display.
- Organisers (admins) should be optimally supported through extensive filter, export, and reporting functions. Creating and editing shifts should be efficient and quick.
- A transition to paper-based management is possible at any time. At many events, it has proven useful to switch to paper-based shift management during the event. Shifts provides the shift plan not only as a printable plan but also as a poster version for this purpose.


### Features

- People sign up for a shift with a name, nickname, or pseudonym. An email address or login is not required. Names that have been used once are automatically suggested when signing up for further shifts.
- Each person can remove themselves or other people at any time. This considerably facilitates the flexible management of shifts.
- Shifts are grouped into shift types (e.g., Bar, Kitchen). Each shift type can be provided with a description text that explains the respective task. Markdown is supported for this purpose.
- Shifts
    - Have a defined start time and duration.
    - The number of required helpers can be specified. In addition, it is possible to create shifts with unlimited participant numbers. This can be helpful for "All Hands on Deck" situations such as breakdown.
    - With 0 helpers a shift is a placeholder: it is shown greyed out in the plan, for example for a delivery or a changeover. Nobody can sign up or be assigned, and it counts neither in the statistics nor in the occupancy filters.
    - Like shift types, individual shifts can also be provided with a description text (optionally in Markdown). This allows, for example, the acts or bands appearing during this time to be communicated.
- Filters: The shift plan can be extensively filtered. Specific shift types can be selectively shown and hidden, or filtered according to the occupancy status of the shifts. Filtering by the names of individual helpers is also possible.
- Internationalisation: The application is currently available in German and English.
- Day boundary: Many events last well into the night. Frequently, the early morning hours are organisationally still assigned to the previous day. Shifts makes it possible to define the day boundary individually for each shift plan.
- Admin access: When creating a shift plan, an admin password is automatically assigned. With this, the following functions can be used:
    - Creating, editing, and duplicating shifts and shift types.
    - Changing the sorting of shift types.
    - Adjusting description text, title, day boundary, and further settings of the shift plan.
    - Export: The data of the shift plan can be exported in various formats, whereby the current filter configuration can optionally be taken into account. Further information on the export formats can be found below.
- Coordination: A page for admins that helps with hard decisions: who gets a popular shift (experience, fairness, conflicts), and how a group with a work assignment is distributed fairly. Includes ranked suggestions with reasons, an auto-distribution with preview and undo, person fields, attendance and working time rules. In the Lab tab, you try out assignments and save them as named variants. Coordination can be switched on or off for each plan; new plans start with it off.
- Program: manage or import talks, acts and other program items and see which of them still need a shift ("Program" tab of the coordination, also with coordination switched off). The list views, the timeline and the window of a shift show it to everyone.
- Collaborative planning mode: An optimised mode for shift planning in teams and crews. Further information on this can be found further below.
- Export: After entering the admin password, various export formats are available: files (JSON, CSV, text list of open shifts) and print-ready PDFs (poster, open shifts notice, shift list, personal plan, person list, area × day matrix, occupancy heatmap, timeline overview). The PDFs are built in the browser, in German or English. Further information can be found below.


### Collaborative Planning Mode

At events, two fundamentally different types of shifts can be distinguished. Many shift types can be taken on by almost all participants without major coordination. These typically require little preparation or coordination. A classic example of this is washing up. In contrast, there are shifts that are taken on by organised teams or crews. These often require preparation and coordination. Shifts wants to do justice to both groups and therefore offers an optional collaborative planning mode for crews. This can be activated in the shift plan settings.

The collaborative planning mode differs from the normal mode, in which the aim is to fill all shifts as quickly as possible according to the first-come-first-served principle. The collaborative mode, by contrast, is based on a two-stage process:

1. All people can initially express interest in a shift. Shifts can be deliberately "overbooked" in this mode. In this way, the needs and wishes of all crew members are made transparent.
2. Based on the expressed interests, the team can now decide which shifts are concretely filled how. People who are chosen are marked as assigned, the others as not selected (they are not deleted, see "Coordination"). Finalised shifts can be fixed or locked by the admin. After that, they are no longer changeable for regular users. Fixed shifts are highlighted in colour.

This makes it clear to all participants at all times which shifts are definitively assigned. Since people can no longer remove themselves from fixed shifts independently, they are motivated to contact their crew coordination for necessary changes. Whether a plan is collaborative is shown in the info window: tap or click the (i) next to the plan title.


## For Users

All you need is the link to the shift plan, which you get from the organisers. You don't need an account; a name is enough to sign up.

**Info and links:** An (i) next to the plan title appears when the organisers have added something. It opens the info window with the full title, the dates, the event links (for example a site map or the volunteer chat), the description, the note on collaborative planning and the number of people watching. If there are links, the (i) has a coloured frame. Links open in a new tab, the shift plan stays open. On large screens the links are also shown right next to the dates.

**More (⋮):** On phones, language, light/dark, help and the organiser sign-in are in the "More" menu at the top right.

### Signing Up for and Leaving Shifts

**Signing up:** In the list and the chronological view, tap "Join" on the shift. In the timetable and the timeline, tap the shift and then "Join" in the window. Enter your name (at most 20 characters) and confirm with "Join". A nickname is fine. Next time your last used name is filled in; behind a login proxy it is always your login name. A name can appear only once in a shift. If the plan asks for more details, the step "Your details" follows the name; required fields are marked with *.

If the shift has become full in the meantime, the dialog warns you. Choose another shift then. In collaborative planning mode you can also sign up for full shifts: that is a wish, and the assignment follows later.

**Leaving:** In the shift (in the timetable and the timeline: in the shift's window), click the ✕ next to the name and confirm. Since there is no login, anyone can remove any name. So only remove yourself.

**Locked shifts:** A shift with a lock is fixed. You can neither sign up nor leave there. Contact the organisers for changes.

**Comment:** In the list views, shifts with a comment can be expanded with the arrow. In the timetable and the timeline the whole comment is in the shift's window.

**Link:** Some shifts have a link, for example to instructions or a map. Such a shift shows a button that opens the page in a new tab. It reads "Open link" or the label the organisers chose.

**Your shifts:** Shifts you are signed up for have a thick edge in the brand colour on the left in all four views, and your name is bold. Since there is no login, the name you last entered in this browser counts (capitalisation does not matter). So if you sign up someone else, their shifts are marked afterwards. If the instance runs behind a login proxy, your login name always counts.

**My plan:** As soon as somebody is signed up in the plan, the bar above the shifts has the button "My shifts as PDF". It opens a small window: you choose your name (preset with the name that also decides which shifts are marked as yours), see your shifts and hours, and download them as an A5 sheet to take with you. On a phone there is also "Share PDF": the phone's menu lets you save, print or send the sheet.

### Views

Use the view icons in the toolbar above the plan to change between four views; the active one also shows its name.

- **Grouped list:** Shifts are grouped by shift type, then by day.
- **Timeline:** All days sit on one continuous time axis, with one row per shift type. A bar is a shift, its length is the duration, "2/3" means filled of required places, also on short bars (there the count is stacked as a fraction). The fill state reads without colour too: a dashed border means still empty, a strip along the bottom edge shows by its length the share of places taken, a "+" next to the count means overbooked. A lock and a warning icon mark locked shifts and collisions. Your shifts carry a person icon in addition to the edge on the left. On desktop, scale the time axis with "−" and "+" above the timeline (also Ctrl/Cmd + mouse wheel, keys + and −); the percentage in the middle resets it to 100% (key 0). "Compact" makes the rows lower. On a smartphone the arrow button to the right of the days switches between the detail view and an overview: the overview fits more hours on the screen, and the narrower bars show their start time instead of the time range. The wider a bar is, the more it shows: names and the time appear on wide bars. A red line marks the current time. Use the days at the top to jump to a day; the current one is highlighted. Empty hours are collapsed to a thin band (click to expand). Tap a bar: a small window opens right next to it, showing all names and letting you sign up or leave. Admins edit, duplicate, lock and delete the shift there. Click elsewhere or press Esc to close it. On a smartphone it appears at the bottom of the screen. Shift cards in the timetable work the same way: they show time, staffing and names, everything else is in the window.
- **Chronological:** All shifts of all types are listed one below the other by start time, with a heading for each day. The shift type is shown in every row. Signing up, leaving and the admin actions work as in the grouped list.
- **Program:** If program items are entered (such as talks or acts), both list views show on each shift with program the number of its program items next to a ticket. Tapping the number (or the arrow) shows the list, tapping an item its details. The timeline shows the program items in the caption line of their shift types as thin dimension lines with the title, also for shift types and at times without shifts. Overlapping items share one line with "+n". Tapping the line opens date, time, duration, shift types, description and links, for several items a list first. The "Program" switch (the ticket button on a smartphone) hides the lines on this device. In the timetable the program is hidden at first. The "Program" switch (the ticket button on a smartphone) shows it as vertical lines at the left edge of the columns; days and times with program only then appear too. On desktop a click on a line opens the details, on a smartphone you find them in the window of the shift. Each view remembers its own setting. The window of a shift, in the timeline and the timetable, lists what runs during the shift, also while the lines are hidden; tapping a row shows the details, the arrow leads back to the shift. Admins edit and delete the program item there. In the window of a line they also see when no shift covers it, and can add one.
- **Handovers:** If two shifts of one type share only a short time (at most 20 minutes and less than half of the shorter one), the timetable and the timeline show them one after the other instead of side by side. The "⇄ 15′" mark on the seam names the shared time; the earlier shift only appears to end there. Signing up for both raises no overlap warning. There are no handovers between different types: there every overlap counts. This can be switched off in the plan settings.
- **Timetable:** All shifts drawn to scale in a grid. While the event is on, it opens at the current time; the timeline then starts one hour before it.

### Timetable view

In the timetable, empty stretches of a day (four hours or more without a shift) are collapsed to a dashed band such as "5 h without shifts (01:00–06:00)". Click the band to show the empty time, and click it again to hide it. Time is drawn to scale everywhere else. Active filters count: if you filter to one area, more stretches are empty and collapse.

The days at the top jump to a day; the current one is highlighted, and the day label stays at the left edge while you scroll. A red line marks the current time. Each shift type has its own colour edge on the header. On a smartphone two columns fit across and snap into place when you swipe; "Compact" shortens the time grid so more fits on the screen (on desktop the switch at the top right, on a smartphone the arrow button right of the days, which then shows about three columns), and your browser remembers the choice. Admins: the menu (three dots) in a column header adds a shift of that type or edits the type, and with the switch "Add shifts by click" (top right, desktop only, off by default) a click into an empty spot of a column creates a shift of that type at that time.

### Filtering

Above the plan you narrow down the shifts. The filters apply in all views and can be combined. If you select nothing in a filter, it does not restrict:

- **Shift types:** one or more types.
- **Days:** one or more days.
- **Status:** one or more of Completely Empty, Critical (< 50%), Not Fully Staffed, Fully Staffed and Overbooked (>100%). A shift is shown if it has any of the selected states.
- **Search:** shows only shifts in which the name appears. Part of a name is enough.

Open the filters with the "Filter" button in the toolbar: on larger screens a panel appears, on a smartphone a sheet from the bottom edge. Active filters appear as chips below the toolbar; "Reset all" removes them. A number on the "Filter" button shows how many filters are active.

### Live updates

Changes made by other people appear automatically in the open shift plan, without you having to reload the page. This applies to sign-ups and removals, new, changed and deleted shifts and shift types, changes to the plan settings, locking shifts and deleting the plan. Changes usually show up in less than a second.

- **Connection warning:** Nothing is shown while the connection is up. If it drops, a warning appears, and until the connection is back, changes by other people show up only after you reload the page. The page tries to reconnect by itself.
- **Viewer counter:** The plan header also shows how many people are currently watching the plan, for example "3 people are watching". It counts the open tabs of this plan. People are neither identified nor shown.
- **Changed shifts:** Shifts that have just changed are briefly highlighted, so you can spot the change quickly.
- **Open dialogs:** If you are about to sign up for or remove yourself from a shift and that shift has meanwhile become full or been deleted, the dialog warns you. It stays open, so you decide how to proceed.
- **Statistics:** The statistics page updates live as well.

The operators of the instance can switch live updates off. In that case, you only see changes after reloading the page.

## For Admins

Organisers manage the plan with the admin password, which is assigned when the plan is created. While you are not signed in, the toolbar shows a lock (on phones: "Sign in as organiser" in the "More" menu ⋮); click it to open the admin login. The browser remembers the login until you sign out with "Logout". Then "New shift" appears in the toolbar and the "Manage" menu holds the management functions: new shift types, sorting, settings, export, coordination (if switched on), statistics and logout. Admins can also change sign-ups in locked shifts.

**A person's details:** With coordination switched on, admins click a name to see what is stored about that person (attendance, target hours, preference, person fields), plus how many hours are fixed and how many are signed up in total (open wishes count only towards the total). A small table shows how many shifts are fixed, open that day and open in total, for the type of the clicked shift and for all types. "Edit person" opens the person in the coordination; your browser's back button returns to the plan. In timeline and timetable, open the shift first; the arrow leads back, and the cross next to the name removes the sign-up.

**Activity log (only behind a login proxy):** If the instance runs behind a login proxy, admins can see who signed up, removed or assigned a person, who locked a shift, who changed its time and who applied the coordination. Open it per shift with the clock button in the shift's window (in the list and the chronological view: "Activity log" in the ⋮ menu of the shift), or for the whole plan with "Activity log" in the "Manage" menu. There you can search for a name, filter by kind of change and hide everything people did for themselves. In the timetable and the list, hover a name with the mouse to see who signed that person up. Only admins see this. The user names are personal data and are deleted after the period the operators configured.

### Creating a New Plan

You create the plan with "Create a new shift plan" at the bottom of the page. You need:

- a title and optionally a description (Markdown is supported). For a bilingual plan you fill in both in German and English.
- a start and an end date.
- the time zone of the event. It is preset to the instance's time zone. Once the plan has been created, the time zone cannot be changed.

The page then shows the plan's address and the admin password. **Save both right away** ("Print" prints the page). Without the address and the password you can no longer reach the plan. Give the address to everyone who should sign up, and the password only to organisers. Anyone who knows the address can view the plan and sign up.

### Creating and Editing Shift Types and Shifts

All times are local times of the event and are shown the same on every device.

**Creating a shift type:** Choose "New shift type" in the "Manage" menu. Only the title is required. Description (Markdown) and location are optional and appear in the header of the type. In bilingual plans you fill in everything in German and English. "Sort shift types" in the same menu sets the order. In the header of each type you edit or delete it, or add a new shift. If you delete a type, its shifts and their sign-ups disappear as well.

**Creating a shift:** Click "New shift" in the toolbar or in the type. You set:

- Shift type, start time and length. For the length, enter either the end time or the duration in minutes; the other field follows. An end time before or equal to the start time is on the next day (shown as "+1 day" next to the end time). If you then move the start, the value you entered last stays. Set shifts longer than 24 hours by their duration. The field "Day (relative to start)" sets the date of the start time; 1 is the first day of the plan.
- Required participants, or "Unlimited participants" for shifts without an upper limit.
- A comment (optional, Markdown), for example for acts or notes.
- A link (optional): an address that starts with http:// or https://, and a label. The label needs a link, and in bilingual plans you fill in the label in German and English or leave both fields empty.

Many shifts are quicker to create as text, see [Creating Several Shifts at Once](#creating-several-shifts-at-once). To adjust several existing shifts, use [Change Shifts](#change-shifts).

**Editing, duplicating, deleting:** These actions are available on every shift: in the list and the chronological view as "Edit" and in the shift's menu. When duplicating, the dialog takes over the shift's values and moves the start time on by the duration. Deleting a shift also removes its sign-ups.

**Changing times in the timeline:** On desktop (with a mouse or pen), click "Edit times" above the days of the timeline. Then move a shift by dragging its bar. Drag one of its two ends to change the start or the end. Times snap in steps of 15 minutes, and also to the edges of other shifts in the same row and to program items; hold Alt for steps of 5 minutes without this snapping to edges. Esc cancels a drag. A click without dragging opens the shift's window as usual.

**New shift:** While editing is on, drag across a free spot of a row to set the period; a click gives one hour. The window for a new shift opens with shift type, start and duration filled in. The shift is created as soon as you save in that window; "Cancel" above the timeline does not take it back.

The new times are only a draft at first, which you alone see in the timeline. "Save" applies them all at once and ends editing; if people are signed up, Shifts shows the changes first, and they stay signed up. "Cancel" discards the draft. Ctrl/Cmd + Z undoes the last step. If someone else changes or deletes one of these shifts in the meantime, your change to it is dropped and Shifts names it.

With the keyboard: the left and right arrow keys move the focused bar by 15 minutes, with Shift they change the end. It is saved shortly after the last key press; Esc drops what is not saved yet.

In collaborative planning mode you can also lock and unlock shifts. Locking and unlocking is in the shift's menu.

### Creating Several Shifts at Once

In the dialog for a new shift the button "Create several shifts" opens a text field: you write one line per rule, and a preview shows at once which shifts come out of it. A line is built like this, only days and times are required:

```
days  times  participants  @shifttype | comment

1-3 10-14, 14-18 2 @Bar | Back door
```

The example creates a shift from 10 to 14 and one from 14 to 18 on each of the first three days, for two people at the bar.

| You write | Result |
|---|---|
| `1`, `1-3`, `1,3` | days, counted from the plan start |
| `23.5.`, `23.5.-25.5.`, `2026-05-23` | dates |
| `10-14`, `10:30-12`, `10 to 14` | from, to |
| `22:00-02:00` | across midnight |
| `10:30+3:25`, `14+4h`, `9+90m`, `9+1h30` | start plus duration |
| `10:00 +4h x3` | three shifts one after the other: 10:00, 14:00 and 18:00 |
| `10:00 +4h x3 overlap 15m` | the same with 15 minutes handover: 10:00, 13:45 and 17:30 |
| `16:00 +2h until 21:00` | shifts up to 21:00, the last one only one hour |
| `10-12, 14-16` | several times with commas |
| `10-14 3` | three participants |
| `10-14 -1` | unlimited participants |
| `10-14 0` | placeholder without sign-ups |
| `10-14 @Bar @Entrance` | one shift for each of the two shift types |

**Days without spaces:** The days are the first word of the line, so `1,3` and not `1, 3`.

**Night shifts:** With day numbers a time before the day boundary belongs to the night after that day. With a day boundary of 04:00, `1 02:00-04:00` is the night from the first to the second day. A date is always the calendar date.

**Participants and shift type** are chosen in the fields above the text. A number or `@name` in a line changes them for this line. Write the name without spaces (`@InfoDesk`), case does not matter, and in bilingual plans both languages work. Shifts suggests types while you type (Tab or tap).

**Defaults and notes:** A line in square brackets applies to all following lines, `[]` removes it. Lines starting with `#` are ignored. Everything after `|` is the comment of the shift.

```
# Bar, always two people
[2 @Bar]
1-3 16:00 +3h x3 overlap 15m
# Teardown, everybody helps
[]
3 14-18 -1 | Meet at the stage
```

Errors are underlined in the text and explained below. As long as a line is wrong, nothing is created. Shifts that exist already are marked "exists", you can still create them. The text stays in this browser until the shifts are created. Up to 100 shifts at once.

### Change Shifts

With "Change shifts" you adjust several shifts in different ways and save everything at once. You find it in the "Manage" menu. The plan view then switches to the chronological list, and every shift gets its own change field. Write there what should change about *this* shift. What you do not write stays, and an empty field changes nothing. Below the field you see the result at once, or why it does not work.

| You write | Result |
|---|---|
| `+30m`, `-1h`, `+1h30`, `+1d` | move the shift |
| `end +15m`, `start -30m` | move only the end or the start |
| `start 9:30`, `end 14` | set the start or end to a time |
| `10-14`, `10 to 14`, `22:00-02:00` | new time from, to |
| `4h`, `90m`, `3h30` | new duration |
| `3` | three participants |
| `-1` | unlimited participants |
| `0` | placeholder without sign-ups, only if nobody is signed up |
| `+1p`, `-1p` | one person more or less |
| `@Bar` | change the shift type |
| `\| Entrance gate 3` | replace the comment |
| `\|+ Entrance gate 3` | add a paragraph to the comment |
| `\|` | remove the comment |

You can combine several parts, for example `+30m 3 @Bar | Back door`. The comment goes last. In bilingual plans the text applies to both languages. Times and numbers need a unit as soon as they have a sign: `+1p` for people, `+1h` for one hour. `+1p` and `-1p` only change shifts with a fixed number of at least 1.

**Choosing shifts:** The normal filters of the plan (shift type, day, status, name) and the day tabs apply. Changes to shifts that a filter currently hides are kept, and the bar at the bottom counts them. "Changed only" shows just the rows with a change before you save. While the event is on, the list opens at the first shift that is not over yet.

**Keyboard:** Enter or the down arrow moves to the field of the next shift, the up arrow back. Tab accepts a suggested shift type. Ctrl/Cmd + Enter saves. Esc empties the field, a second Esc ends changing (it asks first if there are changes).

**Quick buttons:** While a field is selected, buttons such as `+15m`, `+30m`, `-15m`, `+1h`, `+1p`, `-1p` and `|+` insert that part into the field. On phones this saves switching the keyboard.

**Deleting:** The trash button of a row marks the shift for deletion. It is only deleted when you save, together with its sign-ups.

**Saving:** As long as a change does not work, you cannot save; the rows are marked. If signed-up people are affected or shifts are deleted, Shifts first shows a summary with the warnings, for example about overbooking or double booking. People stay signed up, except in deleted shifts. At most 100 shifts per save. The changes are applied all together or not at all; deletions follow in a second step.

**Undo:** After saving, the mode stays open. "Undo" restores the old values until you type the next change. Shifts that someone else has changed in the meantime are left as they are and named. Deleted shifts cannot be restored. "Done" takes you back to the previous view.

Unsaved input stays in this browser, even if you reload the page. If someone else changes a shift whose field has text, the row says so, and your change applies to the new state.

### Settings

Open the settings with "Manage" → "Settings". The dialog has three tabs: **Plan**, **Links** and **Options**. "Save" applies the changes of all tabs at once. If a field has an error, the dialog jumps to the first tab with an error and marks it with a warning sign.

**Tab "Plan"**

- **Title and description** of the plan.
- **Start and end date.** A shift must begin on a day within this period.
- **Day boundary:** shifts before this time belong to the previous day. With 04:00, a shift at 02:00 counts for the previous day. The default is 00:00.

**Tab "Links"**

Links for the info window: up to eight, each with a label (in German and English in bilingual plans) and an address starting with http://, https://, mailto: or tel:. "Add link" appends a row; the arrows change the order, the cross removes a row. Nothing is saved before you press "Save". Participants only see the label.

**Tab "Options"**

- **Bilingual shift plan:** titles, descriptions, locations and comments then exist in German and English. When you switch it on, fill in the German fields afterwards (also the German link labels).
- **Collaborative planning:** switches on collaborative planning mode (see above).
- **Hide not selected sign-ups from participants:** participants then only see who is assigned or signed up.
- **Show the event day next to dates:** the plan views put the day of the event in front of each date, e.g. "Day 3 · Saturday, December 20". Day 1 is the plan's start date.
- **Show handovers one after the other:** timetable and timeline show short handovers one after the other (see "Handovers"). Switched off, the two shifts stand side by side. The setting only changes the display: a handover still does not count as an overlap.
- **Use coordination:** switches on coordination (see "Coordination").
- **Delete shift plan:** at the bottom, see below.

The time zone cannot be changed.

**Deleting the plan:** "Delete shift plan" permanently removes the plan with all shifts and sign-ups. You confirm with the admin password. Export a backup (JSON) first.

### Statistics

You open the statistics via "Manage" → "Statistics". They open in the same tab; "Back to shift plan" takes you back. The view calculates all figures itself in the browser from the plan data.

The statistics have four tabs:

- **Overview**: key figures (share filled with filled of all spots, open spots, people, planned of all required hours, done hours), staffing per day and per area as bars, and a heatmap across the day that shows how many spots are filled at each hour; where spots are missing, the cell shows the highest number missing at the same time (e.g. "−2"). Overbooked hours are orange with a double border and show the highest number of extra sign-ups (e.g. "+1"). "Rows: Days | Areas" switches the rows: with "Areas" each row is an area and one day is shown, which you change with ‹ ›. Clicking a bar sets the filter to that day or area; clicking a heatmap cell opens the shift plan at that point. For a list of all open spots, use the status filter "Not Fully Staffed" in the shift plan.
- **People**: a table of all participants with shifts, hours, days, areas, night hours and their busiest day. Columns can be sorted, the table can be searched and narrowed to people with warnings or with only one shift. Expanding a row shows all of the person's shifts and a "Show in plan" link. Warnings are given for:
    - Overlap: two shifts of the same person overlap. A handover (see timetable and timeline) does not count.
    - Rest: less than 8 hours between the end of one shift and the start of the next.
    - Load: more than 10 hours on one day.

    If the plan has a minimum break or a maximum per day (in the "Setup" tab of the coordination), those values replace 8 and 10 hours. Hours count only assignments, not open wishes in popular shifts; not selected sign-ups are not counted at all.

    Names that differ only in capitalisation, spaces or accents count as the same person. Similar names that differ in punctuation or accents get a hint that they may be the same person. Admins can download the table as a CSV file.
- **History**: the sign-up curve over time, with the required spots as a line. If enough sign-ups came in during the last 7 days, the curve also shows when the plan would be full at this pace. Below it is the distribution of hours across people.
- **Recap**: the figures for a thank-you, a speech or a social media post: people, hours, shifts and sign-ups, converted into days around the clock and working days, plus highlights such as most shifts, early bird, night hours, the dream team (most shifts together), the first sign-up, the shift filled fastest and last-minute sign-ups. "Copy as text" copies everything, names included, as text for you to adjust.

The area and day filters apply to all tabs. They are kept in the page address, so you can share a filtered view or reload it.

Unlimited shifts do not count into demand, open spots or the share filled. The hours of their participants still count. Overfilled shifts are counted at most as 100 % filled.

### Coordination

You open the coordination page via "Manage" → "Coordination" (admins only). It helps with two kinds of hard decisions: popular shifts with more interested people than places, and a known group that has to work a minimum number of hours. The page has five tabs: "Distribute", "People", "Program", "Lab" and "Setup". All figures are calculated in the browser.

**Switching it on and off.** Coordination can be switched on or off for each plan. You find the switch "Use coordination" in the plan settings. New plans start with it switched off. When it is on, the "Coordination" entry appears in the "Manage" menu. When it is off, the link and sections disappear, and sign-up no longer asks for person fields or attendance. Switching it off deletes nothing: details, sign-up status, popularity and load factors stay stored. If you open the coordination page while coordination is off, a notice offers the button "Switch on coordination". The "Program" tab also works without coordination; you then reach it via "Manage" → "Program". Plans that already hold coordination data are switched on after the update.

**Sign-up status.** Every sign-up has a status: *signed up*, *assigned* or *not selected*. In a shift that is popular (more interested people than places, see "Popular and very popular" below, or popularity set manually) and not locked, a sign-up is an open wish. In all other shifts it counts as an assignment right away, unless it belongs to a double wish (see below). People who are not selected stay on record, because they count for fairness. They are hidden from the plan view by default; the filter "Show not selected" shows them. Only admins can remove them, and the person cannot sign up for that shift again (they are asked to contact the coordination team). In the plan settings you can decide whether participants see not selected sign-ups at all; by default they do not.

**Popular and very popular.** A shift is popular when more people are interested than there are places. If the interest is at least twice the number of places, it counts as very popular. Popular shifts show a ★, very popular shifts a ★★. Set the popularity per area in the "Setup" tab or in the single shift: "Automatic" (popular once overbooked), "Popular", "Very popular" or "Not popular". Fairness counts the popular shifts a person has received: ★ counts 1, ★★ counts 2. Declined wishes are counted plainly.

**Double wishes.** If you sign up for two shifts that overlap in time (more than just a handover), you have an open wish in both and appear as a candidate in both. This also applies when the shifts are not popular, and only to sign-ups that the people made themselves. If the person is assigned to one of these shifts, they appear in the other under "Not available" with the reason "at the same time in …", and can be moved there with "Move". Their wish there stays open. A declined sign-up does not count as a declined wish if the person is assigned to an overlapping shift. If both shifts are locked, or coordination has assigned both sign-ups, the overlap stays and is shown as a warning. The plan view and the statistics treat double wishes as before.

**Distribute.** Choose a shift on the left, in the list or in one of the timeline views (see below). The middle column ranks the candidates and gives a reason for every position. The ranking follows these rules, in this order:

Assigned people and candidates show their fixed and total signed-up hours on the right, such as "4 / 8 h"; point at them to see the target hours. Next to them are numbers of shifts: the upper line for the type of the chosen shift, the lower one for all types, each fixed, open that day and open in total.

1. If the shift needs experienced people and the need is not met yet, people with the required level come first.
2. If a person is needed as an experienced person in a parallel shift (see "Needed in" below), they come further down.
3. People who would break a rule (break between shifts, maximum hours per day, more than 125 % of their target hours) come further down.
4. For popular shifts, people who received fewer popular shifts so far come first (★ counts 1, ★★ counts 2); then those with more declined wishes or more assignments without a request.
5. People who were not interested in the shift (source "All people") come in order of how rarely they were assigned without a request. After that comes the lowest relative load: hours times load factor, compared to the target.
6. People who prefer long days and have a directly adjoining shift come first.
7. The rest is decided by a lot (see "Ties and the lot" below).

**Ties and the lot.** If more people are tied for the last free places, the candidate list shows a block "Tie: 5 people for 2 places" with the button "Draw lots". The people in this block are listed alphabetically without a rank, because without a lot a tie has no order. Only the lot decides who gets a place; the winners appear in the suggestion with the reason "by lot". The lot applies until you reload the page and is not saved. "Draw again" in the block draws again. Until a lot is drawn, "Apply suggestion" takes only the clear places, and a note next to the button says how many places are open by tie. A tie that lies entirely within the suggested places or entirely outside them shows no block. Assigning people manually shrinks the tie.

People who cannot take the shift appear under "Not available" with the reason: they are in another shift at the same time (with the action "Move"), they are not present, or they were already declined. "Apply suggestion" assigns the first free places, "Decline the rest" declines everyone who remains (optionally locking the shift). With the source "All people" you can also assign people who did not sign up.

**At the same time.** Above the candidates, the bar "At the same time" shows all shifts that overlap the selected one. Each chip shows the time, the type and the coverage. If one of these shifts has an open experience need, the chip also shows "Experienced x/y". Clicking a chip selects that shift. Without overlapping shifts the bar is hidden.

**Needed-in hint.** An experienced person is essential in a parallel shift if that shift could no longer meet its experience need without them. The candidate then shows "⚠ Needed in {shift}". The hint is only a warning: you can still assign the person. The experience need of the selected shift comes first. The auto-distribution fills shifts with missing experienced people first and uses people with this hint only if nobody else is free. The preview lists such cases under "Notes".

**Auto-distribution** fills the shifts of the current filter step by step and always shows a preview first. It never changes existing assignments or declines, never moves people and treats all rules as hard: a shift stays short rather than break a rule. Open places are listed with the reason. Ties are decided by a freshly drawn lot; the dialog says so, and the preview counts the assignments made by lot. After applying, "Undo" takes the change back as long as the page stays open.

**Views.** The list is the default view. On the desktop (from about 1024 pixels wide), two timeline views are added with the switch "List | Timeline | People". On a smartphone the list stays. Both views show one day at a time; change the day with ‹ ›. Also on desktop screens, drag the handles between the panels to resize them (or use the arrow keys). Your browser remembers the sizes; a double-click or Enter on a handle resets its size.

- **Timeline:** Each row is an area, each bar a shift with its coverage. ⚠ marks an open experience need, ★ popularity, 🔒 a lock, and "+" an overbooking. Overlapping shifts of the same area sit in separate lanes. Clicking a bar selects the shift.
- **People:** Each row is a person. Solid bars are their assignments, dashed bars open wishes, grey areas times outside their attendance. The column of the selected shift is highlighted. With "Only free during the selected shift" you see only people who are free at that time; their "+" assigns them to the shift directly. Clicking a name highlights the person. This view is not the "People" tab; it is a view inside the "Distribute" tab. If two assignments of one person overlap, both are marked with ⚠; overlapping bars are placed in separate lanes. The search field "Search person" in the filter bar filters this view and the person column. Enter highlights the person if there is exactly one match, Esc clears the field. The jump icon in the candidate, assigned and person columns (from 1024 px wide) takes you straight to that person in the People view.

**People.** A table of everyone with hours and target, the difference between the two, warnings, attendance and the person fields. Columns that would be empty everywhere (load, average load factor, ★, ✗) are left out. A click on a column heading sorts by it, a second click reverses the order; on a smartphone you choose the order above the list. The search field and the quick filters "Warnings", "Below target" and "Details missing" narrow the list down. A greyed target is the default of the plan. A missing required detail shows as "missing" in its column. The experience level can be set directly in the row with a select (on a smartphone in the person's dialog). You can add and import people.

**Editing a person.** A click on a row opens the person's dialog, where you rename them (also merging two spellings) and edit their details. The arrows at the top step to the previous or next person in the current order and filter of the list; changes are saved on the way.

**Changing several people at once.** Tick the box in front of each row; Shift-click ticks a whole range, the box in the column heading everyone shown. The selection stays when you search or filter, and the page says how many of the selected people are hidden. You can then set the experience level, the target hours (empty = default of the plan) or one of the person fields for all of them, and take it back with "Undo" in the notice that appears for a few seconds. "Delete person data" removes attendance, target and details after a confirmation; names and shift entries stay, and this cannot be undone.

**Lab.** In the "Lab" tab you try out assignments without changing the plan. The tab is usable from 1024 pixels wide; on smaller screens it shows only a notice. It shows the day of the selected shift, otherwise the first day; change the day with ‹ ›.

- **Grid:** Each row is a shift type, each box a shift with all its names. Assignments are solid chips, wishes dashed. ★ shows popularity, ⚠ a double booking. Move a person by dragging them to another shift, or with the keyboard: Enter on a chip picks the person up, Enter on "Here" drops them, Esc cancels. On a wish, ✓ turns it into an assignment; ✕ removes the person or declines the wish. Del on the chip works like ✕.
- **Side panel:** It shows each person's hours and load, live and with the lab, plus their details per day. Use the search field and the sort options to find people quickly. "Add person" creates a new person, but they are only saved once you assign them; without an assignment they are lost on reload.
- **Changes and undo:** The "Changes" list shows every step, and you can revert single steps there. ↶ or Ctrl/Cmd+Z undoes the last step while the focus is in the lab.
- **Variants:** "Save" stores the state as a named variant on the server; without a loaded variant, the lab asks for a name. In the "…" menu you can rename a variant, delete it, or save the state as a new variant. You can keep up to 50 variants per plan. Switch between them in the "Variant" selector. A variant is a list of changes, not a snapshot: it is applied to the current state, so new sign-ups by other people are already included. Unsaved changes are lost on reload; the browser warns when you leave the page.
- **Apply:** "Apply" opens a summary of assignments, declines and removals. If this creates double bookings, the dialog names the people but does not block. Only then does the plan change, and the notice offers "Undo" as long as the page stays open. Locked shifts stay editable in the lab, but the lab does not unlock anything.

**Importing people.** "Import people" reads a CSV file (also from Excel) or pasted text; a list with one name per line is enough. With several columns the first row is the header. Columns are matched by their heading, you can change that per column, and "Download template" gives you the matching header row. Choice fields expect the name of the option, yes/no fields `yes` or `no`, times `23.05.2026 10:00` or `2026-05-23 10:00`. For existing people, filled cells replace the value, also details the person entered themselves; empty cells change nothing. The preview shows what will happen. As long as a row has an error, nothing is imported. At most 500 people at once, names at most 20 characters. Create fields and options under "Setup" first.

**Program.** Enter what happens at the event, such as talks or acts, and see which of them still need a shift. A program item has a title, a start, a duration and any number of shift types, plus an optional description and up to two links with their own labels (empty means "Open link", with two links "Link 1" and "Link 2"). It belongs to a shift if the shift's type is linked and their times overlap. Where the program appears in the shift plan is described under "Views".

The list is grouped by day. You can search by title, filter by shift type and use "No shift" to show everything that is still open: "no shift", a "Gap" that no shift covers, or "no shift type". "Add shift" opens the shift dialog with the type, start and length of the gap (on phones it is in the dialog of the item).

"Add program item" opens a dialog; with "Add and next" you enter several in a row. A click on a row opens the item, the arrows step through the list, and changes are saved on the way. With the checkboxes (also for a whole day) you move several items by some minutes, set, add or remove their shift types, or delete them. "Undo" takes that back.

**Importing the program.** "Import program" reads a CSV file or pasted text. For a table you assign the columns (ID, day, start, end or duration, title, shift types, up to two links with labels, description); "Download template" gives you the header row. Without a table, each line is one item, for example `1 14:00-14:45 Keynote @Stage` or `23.5. 15:00+90m Panel @Stage @Tech`; a line such as `[@Stage]` applies to the following ones. Shift types have to exist in the plan already. The preview shows what is new, what changes and where a shift is missing. When you import again, items are recognised by their ID, otherwise by title and start. Items that are missing in the list are only deleted if you tick the box; if the list has IDs, this only affects items with an ID. At most 500 program items at once.

**Setup.** Here you define the rules of the plan. The sections appear in this order: person fields, experience, areas, attendance, working time.

- **Person fields** (choice, number, yes/no, text) that participants or the coordination fill in. For coordination fields you choose whether participants see the value: "Coordination, visible to participants" or "Coordination only". Visible values appear under "My shifts as PDF" and when signing up; they cannot be changed there. Fields are saved immediately.
- **Experience:** Choose the choice field that counts as experience. The order of its options is the level, the lowest first (for example "New < Experienced < Pro"). The level applies globally to each person, not per area: a person who is a pro at technology is not automatically a pro at the bar. Set it once per person, in the "People" tab or in the person's dialog. In the shift plan, admins see the level as a small circle in front of each name (lists and shift popover): an empty ring is the lowest level, a full circle the highest.
- **Areas:** A table of all shift types with the values that apply to their shifts:

  | Column | Meaning |
  |---|---|
  | Load factor | How much one hour in this area counts (default 1). |
  | Popularity | "Automatic" (popular once overbooked; very popular from twice as many interested people as places), "Popular", "Very popular" or "Not popular". |
  | Experience need | How many people must be assigned at least from a given level, one field per level. Each person counts only once: "1 from Experienced" and "1 from Pro" asks for two people, one of them a pro. The column appears only when an experience field is chosen. |

  Each row saves as soon as you leave the field. The values apply to all shifts of the area; set single shifts differently in the shift dialog. For the experience need, empty fields there take the value of the shift type, 0 switches a level off.
- **Attendance and working time:** Ask for attendance (from/until) and set the working time rules: target hours per person, minimum break and maximum hours per day. "Save" stores these.

Privacy: details that participants enter themselves can be read by anyone who knows the person's name, because there is no login. This also applies to fields that are "visible to participants". "Coordination only" fields are visible to admins only.


## Export

The "Export" entry in the "Manage" menu creates files and print-ready PDFs. You need the admin password. On the left you choose the format, grouped by purpose; on the right are its description and settings (language, QR code etc.). The last used format and its settings stay preselected in your browser. If filters are active in the plan view you can switch on "Export only filtered shifts" to apply them. The PDFs are built directly in your browser and can be created in German or English (default: the language of the page). They are designed for black-and-white printing: colour only reinforces, nothing relies on colour alone. Every page has a footer with the document type and event title, the page number and the time of the export.

### JSON

All data of the shift plan as a JSON file, for further processing or as a backup.

### CSV

All shifts as a table with shift type, times and participants, for spreadsheets.

### Chat Text (open shifts, TXT)

An overview of the shifts that still have free places as text, handy for sharing in a chat.

### Poster (PDF)

One A4 landscape sheet per shift type and day, ordered by shift type. The people already signed up are pre-printed, and write lines are left for further names. Locked places are hatched. Hang the sheets up as a matrix: shift types as columns, days as rows; the position is printed small on every sheet. This lets you switch to paper during the event. Optionally a QR code to the plan is printed (default: off; anyone who sees the poster can open the plan).

[![Example poster: table with time slots as rows and columns for names, some places hatched](/images/export-poster-en.png)](/images/export-poster-en.png)

### Notice (open shifts, PDF)

One A4 portrait page for a pin board or a chat: all shifts with free places grouped by day, with the people already signed up and a QR code to the plan (default: on). Full, locked and unlimited shifts are left out.

[![Example call for open shifts: shifts with free places grouped by day, with a QR code](/images/export-open-en.png)](/images/export-open-en.png)

### Shift List (PDF)

All shifts in chronological order as a table with time, area, staffing, names and comment. "Grouping" decides whether shifts are grouped by time (day by day) or by shift type (then by day).

[![Example shift list: table with time, area, staffing, names and comment](/images/export-shift-list-en.png)](/images/export-shift-list-en.png)

### Personal Plan (PDF)

One or more A5 pages per person with their own shifts: a time strip per day and a list with place and comment below. Open wishes are dashed. No other names appear on it. Choose a single person or "All persons" (one page each), optionally with a QR code to the plan. Next to each shift it lists what of the program runs during it (start, end, title and duration).

[![Example personal plan: a timeline per day and below it a list of the own shifts](/images/export-personal-plan-en.png)](/images/export-personal-plan-en.png)

Participants without the admin password can load their own plan: the button "My shifts as PDF" in the bar above the shifts opens a window where you choose your name and download the plan. The plan is fetched by nickname only; there is no further protection.

### Coordination: Person List (PDF)

One row per person with experience, target and actual hours, load, attendance, person fields, warnings and wishes. It is the "second screen" for the coordination and contains names, so do not hand it out. You choose the paper (A4 or A3 landscape; A3 has room for more person fields), the sorting (by name or load) and whether person fields are printed. The list always covers everybody; filters do not apply.

[![Example person list: one row per person with target and actual hours and warnings](/images/export-person-list-en.png)](/images/export-person-list-en.png)

### Coordination: Area × Day Matrix (PDF)

An overview of where it gets tight: shift types as rows, days as columns. Each cell shows filled and required places with a bar, number of shifts, open places, missing experienced people and popular shifts (star). A "Requirements" column lists popularity and minimum experience per type, but only where they differ from the standard; the load factor is shown below the type name. A "Total" row and column add up per day and per type. No names; only available when the coordination is switched on. For many days choose A3, or let the days be spread evenly over several blocks below each other (the "Total" column appears in every block). The dialog remembers the paper (A4 or A3) separately for each format. Filters do not apply.

[![Example matrix: shift types as rows, days as columns, each cell showing filled and required places with a bar](/images/export-matrix-en.png)](/images/export-matrix-en.png)

### Coordination: Occupancy Heatmap (PDF)

When is how much covered where? One overview per day: shift types as rows, times as columns (hourly, or half or quarter hours when shifts start then). Each cell shows signed up and needed places of all shifts of the type running at that time: nobody (red frame), partial (blue steps with a gauge at the left edge), full (dark), overbooked (orange with double frame, the number stays "signed up/needed"), unlimited (∞) and locked shifts (padlock). If one shift in a cell is overbooked while another is not full, the cell shows as partly covered, the number counts only places taken, and a small orange square at the bottom right marks the overbooking. Placeholders (0 places) are not counted; where only a placeholder runs, the cell is grey and has no number. Shifts after midnight belong to the previous day until the plan's day boundary. No names; only available when the coordination is switched on; paper A4 or A3 landscape. Filters do not apply.

[![Example heatmap: shift types as rows, times of day as columns, cells with staffing and demand](/images/export-heatmap-en.png)](/images/export-heatmap-en.png)

### Timeline Overview (PDF)

The day as a timeline: one block per day with shift types as rows and the time running horizontally. Each shift is a bar with its time and staffing (e.g. "2/3"), the fill shows the share of places taken; nobody signed up (thick red frame), overbooked (double frame and +), unlimited (dashed, ∞) and locked shifts (padlock) are marked. Overlapping shifts of one type are stacked. Very short bars show only the number or no text at all. Optionally the signed-up names are printed in the bars. The time axis is either separate per day (default) or the same for all days (earliest start to latest end of the whole plan), so days can be compared. This format does not need the coordination and replaces the former timetable; paper A4 or A3 landscape. Filters do not apply. If program items are entered, they stand with start time and title above the bars of their shift type, also where no shift exists yet; items without a shift type are left out.

[![Example timeline: shifts as bars on the time axis, one row per shift type](/images/export-timeline-en.png)](/images/export-timeline-en.png)

## API for Developers

All functions of the frontend are also available as an API. The reference (in English) can be found at [api-docs](/api-docs).