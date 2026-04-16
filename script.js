(function() {
    if (input) {
        var action = input.action;

        if (action === 'getUpdatablePlugins') {
            data.plugins = getUpdatablePlugins();
        }

        if (action === 'getPluginInfo') {
            // Return the info needed to build the client-side install URL
            var appGr = new GlideRecord('sys_store_app');
            if (appGr.get(input.sys_id)) {
                data.pluginInfo = {
                    sys_id: input.sys_id,
                    name: appGr.getValue('name'),
                    latest_version: appGr.getValue('latest_version')
                };
            }
        }

        if (action === 'checkUpdateStatus') {
            data.statusResult = checkUpdateStatus(input.sys_id, input.expected_version, input.tracker_id);
        }
    } else {
        data.plugins = getUpdatablePlugins();
    }

    function getUpdatablePlugins() {
        var plugins = [];
        data.debug = {};

        var gr = new GlideRecord('sys_store_app');
        if (!gr.isValid()) {
            data.debug.error = 'sys_store_app table not accessible';
            return plugins;
        }

        gr.addQuery('install_date', '!=', '');
        gr.addQuery('active', true);
        gr.addQuery('hide_on_ui', '!=', 'true');
        gr.orderBy('name');
        gr.query();

        var totalInstalled = 0;
        var updatableCount = 0;
        var skippedDeps = 0;

        while (gr.next()) {
            totalInstalled++;
            var currentVersion = gr.getValue('version') || '';
            var latestVersion = gr.getValue('latest_version') || '';

            if (!latestVersion || currentVersion === latestVersion) {
                continue;
            }

            var appName = gr.getDisplayValue('name') || gr.getValue('name') || '';
            var isDep = gr.getValue('is_dependency');
            if (isDep == 'true' || isDep == '1') {
                skippedDeps++;
                continue;
            }

            var vendorVal = '';
            var priceVal = '';
            try { vendorVal = '' + (gr.getValue('vendor') || ''); } catch(e) { vendorVal = ''; }
            try { priceVal = '' + (gr.getValue('price_type') || ''); } catch(e) { priceVal = ''; }

            var licenseOk = true;
            try {
                var lm = '' + (gr.getValue('license_model') || '');
                var ls = '' + (gr.getValue('license_status') || '');
                var ind = '' + (gr.getValue('indicators') || '');
                var custEnt = '' + (gr.getValue('customer_entitlement') || '');
                if (ind.indexOf('license_required') > -1 || ind.indexOf('License Required') > -1) {
                    licenseOk = false;
                }
                if (ls === 'license_required' || ls === 'not_licensed') {
                    licenseOk = false;
                }
                if (lm === 'sub_prod_license_required') {
                    licenseOk = false;
                }
                if (custEnt === 'false' || custEnt === '0') {
                    licenseOk = false;
                }
                var licensable = '' + (gr.getValue('licensable') || '');
                var licCat = '' + (gr.getValue('license_category') || '');
                var enfLic = '' + (gr.getValue('enforce_license') || '');
                if ((licensable === 'true' || licensable === '1') && (licCat === 'none' || licCat === '') && enfLic !== 'none' && enfLic !== '') {
                    licenseOk = false;
                }
            } catch(e) {}

            updatableCount++;
            plugins.push({
                sys_id: gr.getValue('sys_id'),
                plugin_id: gr.getValue('scope') || gr.getValue('sys_id'),
                name: appName,
                current_version: currentVersion || 'Unknown',
                available_version: latestVersion,
                description: gr.getValue('short_description') || gr.getValue('description') || '',
                vendor: vendorVal,
                price_type: priceVal,
                license_ok: licenseOk
            });
        }

        data.debug.total_installed = totalInstalled;
        data.debug.updatable = updatableCount;
        data.debug.skipped_dependencies = skippedDeps;

        return plugins;
    }

    // Lightweight status check — called repeatedly by client polling
    function checkUpdateStatus(sysId, expectedVersion, trackerId) {
        var result = { status: 'pending', message: '' };

        try {
            // Check 1: Has the version already updated?
            var gr = new GlideRecord('sys_store_app');
            if (!gr.get(sysId)) {
                result.status = 'failed';
                result.message = 'App record not found';
                return result;
            }

            var currentVersion = gr.getValue('version') || '';
            var appName = gr.getValue('name') || '';

            if (currentVersion === expectedVersion) {
                result.status = 'success';
                result.message = appName + ' updated to ' + expectedVersion;
                return result;
            }

            // Check 2: If we have a tracker ID, check its status
            if (trackerId) {
                var tracker = new GlideRecord('sys_execution_tracker');
                if (tracker.get(trackerId)) {
                    var state = (tracker.getValue('state') || '').toLowerCase();
                    if (state === 'error' || state === 'cancelled') {
                        result.status = 'failed';
                        result.message = tracker.getValue('message') || 'Update failed';
                        return result;
                    }
                    if (state === 'successful' || state === 'complete') {
                        gr = new GlideRecord('sys_store_app');
                        if (gr.get(sysId) && gr.getValue('version') === expectedVersion) {
                            result.status = 'success';
                            result.message = appName + ' updated to ' + expectedVersion;
                        } else {
                            result.status = 'success';
                            result.message = appName + ' install completed';
                        }
                        return result;
                    }
                }
            }

            // Check 3: Fallback — check sys_progress_worker for failures
            var pw = new GlideRecord('sys_progress_worker');
            pw.addQuery('name', 'CONTAINS', appName);
            pw.addQuery('state', 'IN', 'error,cancelled');
            pw.orderByDesc('sys_created_on');
            pw.setLimit(1);
            pw.query();
            if (pw.next()) {
                var created = new GlideDateTime(pw.getValue('sys_created_on'));
                var cutoff = new GlideDateTime();
                cutoff.addSeconds(-600);
                if (created.compareTo(cutoff) >= 0) {
                    result.status = 'failed';
                    result.message = pw.getValue('message') || 'Update failed';
                    return result;
                }
            }

            result.status = 'pending';
            result.message = 'Updating ' + appName + '...';
        } catch (e) {
            result.status = 'failed';
            result.message = 'Status check error: ' + e.message;
        }

        return result;
    }
})();
