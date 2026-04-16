# Batch Plugin Update

A ServiceNow Service Portal widget for batch updating installed plugins/apps. Finds all plugins with available updates, lets you select which ones to update, and processes them sequentially with real-time progress tracking.

## Features

- **Auto-discovers updatable plugins** -- scans `sys_store_app` for installed apps with newer versions available
- **Filtering** -- filter by vendor, price type, license status, or search by name/plugin ID
- **License checking** -- flags plugins that require a license, checks multiple ServiceNow fields to prevent installing unlicensed apps
- **Batch processing** -- select multiple plugins and update them in one batch
- **Real-time progress** -- overall progress bar + per-plugin progress bar with status labels
- **Cancel support** -- stop the batch after the current plugin finishes
- **Completion summary** -- shows success/failure count with detailed error messages for failures
- **Pagination** -- 10, 50, or 100 plugins per page

## How It Works

1. Server-side script queries `sys_store_app` for active, installed plugins where `latest_version` differs from `version`
2. Skips dependency-only plugins
3. Client initiates updates via the ServiceNow CICD REST API (`/api/sn_cicd/app_repo/install`)
4. Polls the CICD progress endpoint every 10 seconds (10-minute timeout per plugin)
5. Status codes: 0=Pending, 1=Running, 2=Success, 3=Failed, 4=Cancelled

## Installation

1. Create a new widget in your ServiceNow instance (Service Portal > Widgets)
2. Copy each file into the corresponding widget field:

| File | Widget Field |
|---|---|
| `template.html` | Body HTML template |
| `client_script.js` | Client controller |
| `script.js` | Server script |
| `css.scss` | CSS/SCSS |
| `link.js` | Link function |
| `option_schema.json` | Option schema |

3. Add the widget to a Service Portal page
4. Navigate to the page -- the widget auto-loads all updatable plugins

## Requirements

- ServiceNow instance with the CICD API enabled (`sn_cicd` plugin)
- Admin or appropriate role to install/update plugins
- Service Portal

## Files

| File | Purpose |
|---|---|
| `script.js` | Server-side logic -- queries plugins, checks update status via GlideRecord |
| `client_script.js` | Client-side AngularJS controller -- handles selection, batch processing, progress polling |
| `template.html` | Widget HTML -- filters sidebar, plugin table, progress bars, completion summary |
| `css.scss` | SCSS styling |
| `link.js` | AngularJS link function |
| `option_schema.json` | Widget instance options (empty) |
| `demo_data.json` | Demo data (empty) |

## Notes

- Plugins are updated sequentially (not in parallel) to avoid overwhelming the instance
- The widget prevents accidental page navigation while an update is in progress
- Dependencies are automatically skipped -- they get updated as part of their parent plugin
