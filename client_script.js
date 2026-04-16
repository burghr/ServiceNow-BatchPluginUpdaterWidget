api.controller = function($scope, $timeout, $window) {
    var c = this;

    function beforeUnloadHandler(e) {
        e.preventDefault();
        e.returnValue = '';
    }

    $scope.$watch(function() { return c.data.updating; }, function(updating) {
        if (updating) {
            $window.addEventListener('beforeunload', beforeUnloadHandler);
        } else {
            $window.removeEventListener('beforeunload', beforeUnloadHandler);
        }
    });

    $scope.$on('$destroy', function() {
        $window.removeEventListener('beforeunload', beforeUnloadHandler);
    });

    c.data.selectAll = false;
    c.data.updating = false;
    c.data.completedCount = 0;
    c.data.totalSelected = 0;
    c.data.currentPlugin = '';
    c.data.failedPlugins = [];
    c.data.successPlugins = [];
    c.data.updateComplete = false;
    c.data.progressPercent = 0;
    c.data.cancelled = false;
    c.data.currentPluginPercent = 0;
    c.data.currentPluginStatusLabel = '';

    // Search
    c.data.searchText = '';

    // Filters
    c.data.filters = { vendor: ['ServiceNow', 'Unknown'], priceType: [] };
    c.data.filterOpen = { vendor: true, priceType: true };
    c.data.licenseFilter = 'installable';

    // Pagination
    c.data.currentPage = 1;
    c.data.pageSize = 10;
    c.data.pageSizeOptions = [10, 50, 100];

    if (c.data.plugins) {
        c.data.plugins.forEach(function(plugin) {
            plugin.selected = false;
            plugin.status = '';
        });
    }

    c.toggleSelectAll = function() {
        c.data.selectAll = !c.data.selectAll;
        var pagePlugins = c.getPagedPlugins();
        if (c.data.selectAll) {
            pagePlugins.forEach(function(p) { p.selected = true; });
        } else {
            pagePlugins.forEach(function(p) { p.selected = false; });
        }
    };

    c.onPluginToggle = function() {
        var pagePlugins = c.getPagedPlugins();
        c.data.selectAll = pagePlugins.length > 0 && pagePlugins.every(function(p) {
            return p.selected;
        });
    };

    c.getFilteredCount = function() {
        return c.getFilteredPlugins().length;
    };

    c.updateAllFiltered = function() {
        var filtered = c.getFilteredPlugins();
        if (filtered.length === 0) return;
        // Select all filtered plugins
        c.data.plugins.forEach(function(p) { p.selected = false; });
        filtered.forEach(function(p) { p.selected = true; });
        c.startBatchUpdate();
    };

    // Filter functions
    c.toggleFilterGroup = function(group) {
        c.data.filterOpen[group] = !c.data.filterOpen[group];
    };

    c.toggleFilter = function(filterType, value) {
        var arr = c.data.filters[filterType];
        var idx = arr.indexOf(value);
        if (idx > -1) {
            arr.splice(idx, 1);
        } else {
            arr.push(value);
        }
        c.data.currentPage = 1;
        deselectHiddenPlugins();
    };

    c.clearFilters = function() {
        c.data.searchText = '';
        c.data.filters.vendor = [];
        c.data.filters.priceType = [];
        c.data.licenseFilter = 'all';
        c.data.currentPage = 1;
        deselectHiddenPlugins();
    };

    function cleanFieldValue(val) {
        if (!val || val.indexOf('$' + '{') > -1) return 'Unknown';
        return val;
    }

    c.getVendorOptions = function() {
        if (!c.data.plugins) return [];
        var vendors = {};
        c.data.plugins.forEach(function(p) {
            vendors[cleanFieldValue(p.vendor)] = true;
        });
        return Object.keys(vendors).sort();
    };

    c.getPriceTypeOptions = function() {
        if (!c.data.plugins) return [];
        var types = {};
        c.data.plugins.forEach(function(p) {
            types[cleanFieldValue(p.price_type)] = true;
        });
        return Object.keys(types).sort();
    };

    c.getFilteredPlugins = function() {
        if (!c.data.plugins) return [];
        var vendorFilter = c.data.filters.vendor;
        var priceFilter = c.data.filters.priceType;
        var lf = c.data.licenseFilter;
        var q = (c.data.searchText || '').toLowerCase();
        var doSearch = q.length >= 3;
        return c.data.plugins.filter(function(p) {
            if (doSearch) {
                var name = (p.name || '').toLowerCase();
                var pid = (p.plugin_id || '').toLowerCase();
                if (name.indexOf(q) === -1 && pid.indexOf(q) === -1) return false;
            }
            if (lf === 'installable' && p.license_ok === false) return false;
            if (lf === 'license_required' && p.license_ok !== false) return false;
            var vendorMatch = vendorFilter.length === 0 || vendorFilter.indexOf(cleanFieldValue(p.vendor)) > -1;
            var priceMatch = priceFilter.length === 0 || priceFilter.indexOf(cleanFieldValue(p.price_type)) > -1;
            return vendorMatch && priceMatch;
        });
    };

    c.onSearchChange = function() {
        c.data.currentPage = 1;
        deselectHiddenPlugins();
    };

    c.onLicenseFilterChange = function() {
        c.data.currentPage = 1;
        deselectHiddenPlugins();
    };

    function deselectHiddenPlugins() {
        if (!c.data.plugins) return;
        var visible = c.getFilteredPlugins();
        c.data.plugins.forEach(function(p) {
            if (p.selected && visible.indexOf(p) === -1) {
                p.selected = false;
            }
        });
        c.data.selectAll = false;
    }

    c.getSelectedCount = function() {
        if (!c.data.plugins) return 0;
        return c.data.plugins.filter(function(p) { return p.selected; }).length;
    };

    c.getTotalPages = function() {
        var filtered = c.getFilteredPlugins();
        if (filtered.length === 0) return 1;
        return Math.ceil(filtered.length / c.data.pageSize);
    };

    c.getPagedPlugins = function() {
        var filtered = c.getFilteredPlugins();
        var start = (c.data.currentPage - 1) * c.data.pageSize;
        return filtered.slice(start, start + c.data.pageSize);
    };

    function updateSelectAllState() {
        var pagePlugins = c.getPagedPlugins();
        c.data.selectAll = pagePlugins.length > 0 && pagePlugins.every(function(p) {
            return p.selected;
        });
    }

    c.setPageSize = function(size) {
        c.data.pageSize = size;
        c.data.currentPage = 1;
        updateSelectAllState();
    };

    c.nextPage = function() {
        if (c.data.currentPage < c.getTotalPages()) {
            c.data.currentPage++;
            updateSelectAllState();
        }
    };

    c.prevPage = function() {
        if (c.data.currentPage > 1) {
            c.data.currentPage--;
            updateSelectAllState();
        }
    };

    c.goToPage = function(page) {
        if (page >= 1 && page <= c.getTotalPages()) {
            c.data.currentPage = page;
            updateSelectAllState();
        }
    };

    c.getPageNumbers = function() {
        var total = c.getTotalPages();
        var current = c.data.currentPage;
        var pages = [];
        var start = Math.max(1, current - 2);
        var end = Math.min(total, start + 4);
        start = Math.max(1, end - 4);
        for (var i = start; i <= end; i++) {
            pages.push(i);
        }
        return pages;
    };

    c.refreshPlugins = function() {
        c.data.updating = false;
        c.data.updateComplete = false;
        c.data.completedCount = 0;
        c.data.failedPlugins = [];
        c.data.successPlugins = [];
        c.data.progressPercent = 0;
        c.data.cancelled = false;
        c.data.currentPluginPercent = 0;
        c.data.currentPluginStatusLabel = '';

        c.server.get({ action: 'getUpdatablePlugins' }).then(function(response) {
            c.data.plugins = response.data.plugins;
            if (c.data.plugins) {
                c.data.plugins.forEach(function(plugin) {
                    plugin.selected = false;
                    plugin.status = '';
                });
            }
            c.data.selectAll = false;
            c.data.currentPage = 1;
        });
    };

    c.startBatchUpdate = function() {
        var selectedPlugins = c.data.plugins.filter(function(p) { return p.selected; });
        if (selectedPlugins.length === 0) return;

        c.data.updating = true;
        c.data.updateComplete = false;
        c.data.completedCount = 0;
        c.data.totalSelected = selectedPlugins.length;
        c.data.failedPlugins = [];
        c.data.successPlugins = [];
        c.data.progressPercent = 0;
        c.data.cancelled = false;

        processNextPlugin(selectedPlugins, 0);
    };

    function processNextPlugin(selectedPlugins, index) {
        if (c.data.cancelled || index >= selectedPlugins.length) {
            c.data.updating = false;
            c.data.updateComplete = true;
            c.data.currentPlugin = '';
            c.data.currentPluginPercent = 0;
            c.data.currentPluginStatusLabel = '';
            return;
        }

        var plugin = selectedPlugins[index];
        plugin.status = 'updating';
        c.data.currentPlugin = plugin.name;
        c.data.currentPluginPercent = 0;
        c.data.currentPluginStatusLabel = 'Starting...';

        // Use the CICD REST API with query parameters
        var apiUrl = '/api/sn_cicd/app_repo/install?' +
            'sys_id=' + encodeURIComponent(plugin.sys_id) +
            '&scope=' + encodeURIComponent(plugin.plugin_id) +
            '&version=' + encodeURIComponent(plugin.available_version);

        console.log('[PluginUpdate] Calling CICD API: ' + apiUrl);

        var headers = { 'Accept': 'application/json' };
        if (window.g_ck) {
            headers['X-UserToken'] = window.g_ck;
        }

        fetch(apiUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: headers
        }).then(function(response) {
            console.log('[PluginUpdate] CICD API status: ' + response.status);
            return response.text().then(function(text) {
                return { status: response.status, body: text };
            });
        }).then(function(result) {
            console.log('[PluginUpdate] CICD response: ' + result.body.substring(0, 500));

            if (result.status !== 200 && result.status !== 202) {
                plugin.status = 'failed';
                c.data.failedPlugins.push({
                    name: plugin.name,
                    message: 'API returned ' + result.status + ': ' + result.body.substring(0, 200)
                });
                c.data.completedCount++;
                c.data.progressPercent = Math.round((c.data.completedCount / c.data.totalSelected) * 100);
                $timeout(function() { processNextPlugin(selectedPlugins, index + 1); }, 0);
                return;
            }

            // Parse the progress URL from the CICD response
            var progressUrl = '';
            try {
                var respObj = JSON.parse(result.body);
                if (respObj.result && respObj.result.links && respObj.result.links.progress) {
                    progressUrl = respObj.result.links.progress.url;
                }
            } catch (e) {
                console.log('[PluginUpdate] Parse error: ' + e.message);
            }

            console.log('[PluginUpdate] Progress URL: ' + progressUrl);

            // Start polling the CICD progress endpoint
            $timeout(function() {
                pollCicdProgress(plugin, progressUrl, 0, 60, selectedPlugins, index);
            }, 10000); // Wait 10s before first poll

        }).catch(function(err) {
            console.error('[PluginUpdate] Fetch error: ', err);
            plugin.status = 'failed';
            c.data.failedPlugins.push({ name: plugin.name, message: 'Request error: ' + err.message });
            c.data.completedCount++;
            c.data.progressPercent = Math.round((c.data.completedCount / c.data.totalSelected) * 100);
            $timeout(function() { processNextPlugin(selectedPlugins, index + 1); }, 0);
        });
    }

    function pollCicdProgress(plugin, progressUrl, pollCount, maxPolls, selectedPlugins, index) {
        if (c.data.cancelled) {
            plugin.status = 'failed';
            c.data.failedPlugins.push({ name: plugin.name, message: 'Cancelled' });
            c.data.completedCount++;
            c.data.progressPercent = Math.round((c.data.completedCount / c.data.totalSelected) * 100);
            c.data.updating = false;
            c.data.updateComplete = true;
            c.data.currentPlugin = '';
            c.data.currentPluginPercent = 0;
            c.data.currentPluginStatusLabel = '';
            return;
        }

        if (pollCount >= maxPolls) {
            plugin.status = 'failed';
            c.data.failedPlugins.push({ name: plugin.name, message: 'Timed out after 10 minutes' });
            c.data.completedCount++;
            c.data.progressPercent = Math.round((c.data.completedCount / c.data.totalSelected) * 100);
            processNextPlugin(selectedPlugins, index + 1);
            return;
        }

        $timeout(function() {
            // Poll the CICD progress endpoint directly
            var headers = { 'Accept': 'application/json' };
            if (window.g_ck) headers['X-UserToken'] = window.g_ck;

            fetch(progressUrl, {
                method: 'GET',
                credentials: 'same-origin',
                headers: headers
            }).then(function(response) {
                return response.json();
            }).then(function(data) {
                var result = data.result || {};
                var status = (result.status || '0').toString();
                var pct = result.percent_complete || 0;
                var statusLabel = result.status_label || '';
                var statusMsg = result.status_message || '';

                console.log('[PluginUpdate] Progress: ' + plugin.name + ' - ' + statusLabel + ' (' + pct + '%) status=' + status);

                // Update current plugin progress bar
                c.data.currentPluginPercent = parseInt(pct, 10) || 0;
                c.data.currentPluginStatusLabel = statusLabel || statusMsg || '';

                // Status codes: 0=Pending, 1=Running, 2=Successful, 3=Failed, 4=Cancelled
                if (status === '2') {
                    // Success
                    plugin.status = 'success';
                    c.data.successPlugins.push(plugin.name);
                    c.data.completedCount++;
                    c.data.progressPercent = Math.round((c.data.completedCount / c.data.totalSelected) * 100);
                    processNextPlugin(selectedPlugins, index + 1);
                } else if (status === '3' || status === '4') {
                    // Failed or Cancelled
                    plugin.status = 'failed';
                    c.data.failedPlugins.push({ name: plugin.name, message: statusMsg || statusLabel || 'Update failed' });
                    c.data.completedCount++;
                    c.data.progressPercent = Math.round((c.data.completedCount / c.data.totalSelected) * 100);
                    processNextPlugin(selectedPlugins, index + 1);
                } else {
                    // Still pending/running - poll again
                    pollCicdProgress(plugin, progressUrl, pollCount + 1, maxPolls, selectedPlugins, index);
                }
            }).catch(function() {
                // Network error - retry
                pollCicdProgress(plugin, progressUrl, pollCount + 1, maxPolls, selectedPlugins, index);
            });
        }, 10000); // Poll every 10 seconds
    }

    c.cancelUpdate = function() {
        c.data.cancelled = true;
    };
};
