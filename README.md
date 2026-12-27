# Army Aviation Flight Tracker

A free, private, offline-ready flight log and currency tracker built for Army aviators. Log aircraft and simulator flights, track birth-month semiannual and annual minimums, monitor flight currencies, and stay on top of APART, Annual Academics, Admin dates, and OAATS checklists—right from your phone, tablet, or computer.

- **Works completely offline** once installed—ideal for flight lines, field environments, and Airplane Mode.
- **100% private on your device**—no sign-in, no account, no cloud server, and no tracking.
- **Free to use and share**—install directly from your web browser with no app store required.

**App Website:** https://army-flight-tracker.stevequestionmark.workers.dev

---

## Features at a Glance

### Dashboard
- **Semiannual Requirements:** Tracks total credited hours (including up to 12.0 hours of simulator credit per semiannual period), Night, NVG, Hood/Wx, and AH-64 front/back seat minimums based on your birth-month cycle.
- **Annual Requirements:** Independently tracks Annual Night hours and Annual Simulator hours (plus a dedicated AH-64 Semiannual Simulator card for Apache aviators).
- **Flight Currencies:** Displays color-coded status cards (`Current`, `Warning`, `Expired`) for Overall Flight, NVG, Hoist, and any custom hour- or iteration-based currencies you add.
- **Flight Hours Summary:** Switch between **All-Time** totals (by condition and aircraft series) and **Duty / Mission** breakdowns.

### Flight Log
- Log both **Aircraft** and **Simulator** flights with Date, Tail Number (optional), Duty Position, authorized Mission Symbol (`A`, `C`, `D`, `F`, `S`, `T`, `X`), condition times, iteration counters, route, and remarks.
- **Automatic Total Flight Time:** Total flight time calculates automatically from your condition entries (`Day`, `Night`, `NVG`, `Wx`, `Hood`, and `NVS` for AH-64).
- **Search & Filters:** Quickly filter by aircraft/simulator, mission, duty, record type, extension status, AH-64 seat, or date range—with a live filtered summary (`Records | Hours`).
- **Extension Flights:** Mark extension flights so they stay in your logbook, All-Time totals, and currencies without counting toward active semiannual or annual minimums.

### Academics
- **APART:** Tracks Flight Evaluations (`Standardization`, `Instruments`, `NVG`, `AMS`) and Academic Evaluations (`Oral Evaluation`, `Foundational Knowledge Exam`).
- **Annual:** Tracks Annual Academics (`CBRN Flight`, `ACT-E`, `HIRTA`, `ROC-V`, `CBAT-C`, and an expandable `CBAT-O` sub-checklist with automatic completion dating and discrepancy alerts).
- **Admin:** Tracks DD Form 2992, ALSE Inspection, and any custom expiration or due dates you create.
- **OAATS:** Includes all 12 Army Fiscal Year months (October–September) preloaded with 40 default classes, editable month-by-month, with Excel and PDF checklist import.

### Settings & Tools
- Configure your birth month, default aircraft, duty position, home airport, default mission symbol, and appearance (**System default**, **Light**, **Dark**, or **Olive & Brass**).
- Customize hour minimums, Night tracking period (`Annual` or `Semiannual`), warning thresholds, custom currencies, and custom iteration counters.
- **Share App:** Open a built-in QR code and copyable link to share the app with other aviators—even while offline.

---

## Supported Aircraft

- **Built-in Flyable Aircraft:** `UH-60A`, `UH-60L`, `UH-60M` (default), `UH-60V`, `HH-60L`, `HH-60M`, `UH-72A`, `UH-72B`, `CH-47F`, `AH-64D`, `AH-64E`, `MV-75`, and `C-12`.
- **Simulators:** Automatically pairs standard simulator variants (`2B60L`, `2B60M`, `2B72A`, `2B47F`, `2B64D`, `2B64E`, `2B38`, `2B-38/TH-67FS`) and supports custom simulator names for other airframes.
- **Custom Aircraft:** Select **Custom Aircraft...** in any aircraft dropdown to add and save any additional aircraft designation.

---

## How to Install

Open **https://army-flight-tracker.stevequestionmark.workers.dev** in your browser and install it to your home screen:

### iPhone / iPad (Safari)
1. Open the website in **Safari** (required on iPhone/iPad for Home Screen installation).
2. Tap the **Share** button (square with an upward arrow).
3. Tap **Add to Home Screen**, then tap **Add**.
4. Open the app once while connected to the internet so offline features finish saving to your device.

### Android (Chrome or Edge)
1. Open the website in **Chrome** or **Edge**.
2. Tap the menu (**⋮**) and select **Install app** (or **Add to Home screen**).
3. Launch the app once while online so offline support finishes saving.

### Desktop (Chrome or Edge)
1. Open the website in **Chrome** or **Edge**.
2. Click the **Install** icon in the address bar (or open the browser menu → **Install page as app**).

### Sharing With Another Aviator
Open **Settings → Share App** and tap **Share App** to display a scannable QR code or copy the website address.

---

## Importing Flight Logs & Checklists

Go to **Settings → Data Management & Backups** to import existing records directly on your device:

- **PDF Flight Logs:** Supports both digital PDFs and scanned/image PDFs (read automatically offline).
- **Excel Spreadsheets:** Supports `.xlsx` and `.xlsm` workbooks (read safely without running macros) and lets you pick the worksheet if multiple sheets match.
- **Smart Grouping:** Matching rows with the same **Date, Aircraft, Duty, and Mission** are combined automatically into a single flight record, while different missions or duties on the same day remain separate.
- **Review Before Saving:** Every import displays a clear verification summary before saving. For imported AH-64 records, you can assign Front Seat or Back Seat before confirming.
- **OAATS Import:** Import a custom OAATS syllabus from an Excel or PDF file under **Academics → OAATS** or **Settings**.

---

## Privacy, Data Storage & Backups

### Your Data Stays on Your Device
Everything you log is stored solely on your phone or computer. Nothing is uploaded, synced, or shared externally.

### Backing Up & Moving to a New Device
Because your records live only on your device, **uninstalling the app or clearing your browser's site data will erase your logbook**. Export a backup periodically—especially before switching phones or resetting a device:

1. **Create a Backup:** Open **Settings → Data Management & Backups** and tap **Export JSON Backup** to save a dated backup file (`ArmyFlightTracker_Backup_YYYY-MM-DD.json`) to your files or preferred storage.
2. **Restore or Transfer:** On any device, tap **Restore JSON Backup**, choose your backup file, review the summary, and confirm.
3. **Spreadsheet Export:** Tap **Export CSV** anytime to download your full flight log as a spreadsheet-ready `.csv` file.

---

## Offline Use & App Updates

- **First Launch:** Open the app once while online after installing so all offline features (including PDF reading and QR sharing) finish saving to your device. After that, the app runs completely offline.
- **Updates:** When a newer version of the app is available, a small **Update available** banner appears at the top of the screen. Tap **Refresh** whenever it is convenient—the app will never reload automatically in the middle of logging a flight.
