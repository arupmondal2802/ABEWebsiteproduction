import { escapeHtml } from '../lib/utils.js';
import { setButtonLoadingState } from '../dom-helpers.js';
import * as api from '../api.js';

let trafficData = null;
let selectedDays = '30';
let selectedChannel = 'all';
let isLoading = false;
let loadError = '';

const CHANNEL_BADGE_CLASS = {
    organic_search: 'organic-search',
    organic_social: 'organic-social',
    direct: 'direct',
    referral: 'referral',
    paid: 'paid',
};

const formatDateTime = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return escapeHtml(String(value));
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const formatShortDay = (isoDate) => {
    if (!isoDate) return '';
    const d = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
};

const formatNumber = (num) => {
    const n = Number(num) || 0;
    return n.toLocaleString('en-IN');
};

const renderKpiCards = (summary) => `
    <div class="admin-traffic-kpis">
        <div class="admin-orders-kpi admin-traffic-kpi-highlight">
            <span class="admin-orders-kpi-label">Organic Search Visitors</span>
            <strong class="admin-orders-kpi-value">${formatNumber(summary.organicSearchVisitors)}</strong>
            <span class="admin-traffic-kpi-sub">${formatNumber(summary.organicNewVisitors)} new · ${formatNumber(summary.organicSearchViews)} views</span>
        </div>
        <div class="admin-orders-kpi">
            <span class="admin-orders-kpi-label">Organic Visitor Share</span>
            <strong class="admin-orders-kpi-value">${Number(summary.organicSharePct) || 0}%</strong>
            <span class="admin-traffic-kpi-sub">${Number(summary.organicTotalSharePct) || 0}% incl. organic social</span>
        </div>
        <div class="admin-orders-kpi">
            <span class="admin-orders-kpi-label">Total Page Visitors</span>
            <strong class="admin-orders-kpi-value">${formatNumber(summary.totalVisitors)}</strong>
            <span class="admin-traffic-kpi-sub">${formatNumber(summary.newVisitors)} new · ${formatNumber(summary.returningVisitors)} returning</span>
        </div>
        <div class="admin-orders-kpi">
            <span class="admin-orders-kpi-label">Total Page Views</span>
            <strong class="admin-orders-kpi-value">${formatNumber(summary.totalViews)}</strong>
            <span class="admin-traffic-kpi-sub">${formatNumber(summary.totalSessions)} total sessions</span>
        </div>
        <div class="admin-orders-kpi">
            <span class="admin-orders-kpi-label">Pages / Organic Session</span>
            <strong class="admin-orders-kpi-value">${summary.avgPagesPerOrganicSession || 0}</strong>
            <span class="admin-traffic-kpi-sub">Site avg: ${summary.avgPagesPerSession || 0} pages/visit</span>
        </div>
        <div class="admin-orders-kpi">
            <span class="admin-orders-kpi-label">Organic Bounce &amp; Funnel</span>
            <strong class="admin-orders-kpi-value">${Number(summary.organicBounceRatePct) || 0}%</strong>
            <span class="admin-traffic-kpi-sub">${formatNumber(summary.organicCheckoutStarts)} cart · ${formatNumber(summary.organicOrderConfirmations)} orders</span>
        </div>
    </div>
`;

const renderDailyTrendChart = (dailyTrend = []) => {
    if (!Array.isArray(dailyTrend) || dailyTrend.length === 0) {
        return '<p class="admin-empty">No daily visit trend data in this date range yet.</p>';
    }

    const maxVisitors = Math.max(
        1,
        ...dailyTrend.map((d) => Math.max(Number(d.totalVisitors) || 0, Number(d.organicSearchVisitors) || 0))
    );
    const labelInterval = dailyTrend.length > 14 ? Math.ceil(dailyTrend.length / 7) : 1;

    return `
        <div class="admin-traffic-trend-legend">
            <span><i class="admin-traffic-dot total"></i> Total Visitors</span>
            <span><i class="admin-traffic-dot organic"></i> Organic Search Visitors</span>
        </div>
        <div class="admin-traffic-chart" role="img" aria-label="Daily total and organic visitors trend">
            ${dailyTrend.map((day, index) => {
                const totalHeight = Math.round(((Number(day.totalVisitors) || 0) / maxVisitors) * 100);
                const organicHeight = Math.round(((Number(day.organicSearchVisitors) || 0) / maxVisitors) * 100);
                const showLabel = index % labelInterval === 0 || index === dailyTrend.length - 1;
                const tooltip = `${formatShortDay(day.date)}: ${day.totalVisitors} total visitors (${day.totalViews} views), ${day.organicSearchVisitors} organic visitors (${day.organicSearchViews} views)`;
                return `
                    <div class="admin-traffic-bar-col" title="${escapeHtml(tooltip)}">
                        <div class="admin-traffic-bar-pair">
                            <span class="admin-traffic-bar total" style="height:${Math.max(day.totalVisitors > 0 ? 6 : 2, totalHeight)}%"></span>
                            <span class="admin-traffic-bar organic" style="height:${Math.max(day.organicSearchVisitors > 0 ? 6 : 0, organicHeight)}%"></span>
                        </div>
                        <span class="admin-traffic-bar-label">${showLabel ? escapeHtml(formatShortDay(day.date)) : ''}</span>
                    </div>
                `;
            }).join('')}
        </div>
    `;
};

const renderSourcesTable = (sources = []) => {
    if (!Array.isArray(sources) || sources.length === 0) {
        return '<p class="admin-empty">No traffic source visits recorded for this filter.</p>';
    }
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Source / Engine</th>
                        <th>Channel</th>
                        <th>Visitors</th>
                        <th>Sessions</th>
                        <th>Views</th>
                        <th>Share</th>
                    </tr>
                </thead>
                <tbody>
                    ${sources.map((s) => `
                        <tr>
                            <td><strong>${escapeHtml(s.source)}</strong></td>
                            <td>
                                <span class="admin-traffic-badge ${CHANNEL_BADGE_CLASS[s.channel] || 'direct'}">
                                    ${escapeHtml(s.channelLabel || s.channel)}
                                </span>
                            </td>
                            <td class="admin-traffic-num">${formatNumber(s.visitors)}</td>
                            <td class="admin-traffic-num">${formatNumber(s.sessions)}</td>
                            <td class="admin-traffic-num">${formatNumber(s.views)}</td>
                            <td class="admin-traffic-num">${Number(s.sharePct) || 0}%</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
};

const renderTopPagesTable = (topPages = []) => {
    if (!Array.isArray(topPages) || topPages.length === 0) {
        return '<p class="admin-empty">No page visits recorded yet.</p>';
    }
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Page Path</th>
                        <th>Organic Visitors</th>
                        <th>Organic Views</th>
                        <th>Total Visitors</th>
                        <th>Total Views</th>
                        <th>Landings</th>
                    </tr>
                </thead>
                <tbody>
                    ${topPages.map((p) => `
                        <tr>
                            <td>
                                <div class="admin-traffic-page-path">${escapeHtml(p.path)}</div>
                                ${p.pageName ? `<div class="admin-traffic-page-name">${escapeHtml(p.pageName)}</div>` : ''}
                            </td>
                            <td class="admin-traffic-num"><strong>${formatNumber(p.organicVisitors)}</strong></td>
                            <td class="admin-traffic-num">${formatNumber(p.organicViews)}</td>
                            <td class="admin-traffic-num">${formatNumber(p.visitors)}</td>
                            <td class="admin-traffic-num">${formatNumber(p.views)}</td>
                            <td class="admin-traffic-num">${formatNumber(p.landings)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
};

const renderChannelsBreakdown = (channels = []) => {
    if (!Array.isArray(channels) || channels.length === 0) {
        return '<p class="admin-empty">No channel data available yet.</p>';
    }
    return `
        <div class="admin-traffic-bars-list">
            ${channels.map((ch) => `
                <div class="admin-traffic-progress-item">
                    <div class="admin-traffic-progress-head">
                        <span>
                            <span class="admin-traffic-badge ${CHANNEL_BADGE_CLASS[ch.channel] || 'direct'}">${escapeHtml(ch.label)}</span>
                        </span>
                        <span class="admin-traffic-num">${formatNumber(ch.visitors)} visitors · ${formatNumber(ch.views)} views (${ch.sharePct}%)</span>
                    </div>
                    <div class="admin-traffic-progress-track">
                        <div class="admin-traffic-progress-fill ${CHANNEL_BADGE_CLASS[ch.channel] || 'direct'}" style="width:${Math.max(4, Number(ch.sharePct) || 0)}%"></div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
};

const renderDevicesBreakdown = (devices = []) => {
    if (!Array.isArray(devices) || devices.length === 0) {
        return '<p class="admin-empty">No device data available yet.</p>';
    }
    return `
        <div class="admin-traffic-bars-list">
            ${devices.map((d) => `
                <div class="admin-traffic-progress-item">
                    <div class="admin-traffic-progress-head">
                        <strong>${escapeHtml(d.deviceType)}</strong>
                        <span class="admin-traffic-num">${formatNumber(d.visitors)} visitors (${formatNumber(d.organicVisitors)} organic) · ${d.sharePct}%</span>
                    </div>
                    <div class="admin-traffic-progress-track">
                        <div class="admin-traffic-progress-fill device" style="width:${Math.max(4, Number(d.sharePct) || 0)}%"></div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
};

const renderRecentVisitsTable = (recentVisits = []) => {
    if (!Array.isArray(recentVisits) || recentVisits.length === 0) {
        return '<p class="admin-empty">No recent visits logged in this filter.</p>';
    }
    return `
        <div class="admin-table-wrap">
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Visited At</th>
                        <th>Page</th>
                        <th>Channel</th>
                        <th>Source / Referrer</th>
                        <th>Device</th>
                        <th>Visitor Type</th>
                    </tr>
                </thead>
                <tbody>
                    ${recentVisits.map((v) => `
                        <tr>
                            <td class="admin-lead-date">${escapeHtml(formatDateTime(v.visitedAt))}</td>
                            <td>
                                <div class="admin-traffic-page-path">${escapeHtml(v.path)}</div>
                            </td>
                            <td>
                                <span class="admin-traffic-badge ${CHANNEL_BADGE_CLASS[v.trafficChannel] || 'direct'}">
                                    ${escapeHtml(v.channelLabel || v.trafficChannel)}
                                </span>
                            </td>
                            <td>
                                <strong>${escapeHtml(v.trafficSource || 'Direct')}</strong>
                                ${v.referrerHost ? `<div class="admin-traffic-page-name">${escapeHtml(v.referrerHost)}</div>` : ''}
                            </td>
                            <td>${escapeHtml(v.deviceType || 'Desktop')}</td>
                            <td>
                                <span class="admin-traffic-visitor-tag">
                                    ${v.isNewVisitor ? 'New' : 'Returning'}${v.isLanding ? ' · Landing' : ''}
                                </span>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
};

const renderTrafficBody = () => {
    if (isLoading && !trafficData) {
        return '<p class="admin-empty">Loading visitor analytics...</p>';
    }
    if (loadError) {
        return `<p class="admin-empty" style="color:#ef4444">${escapeHtml(loadError)}</p>`;
    }
    if (!trafficData) {
        return '<p class="admin-empty">No traffic data loaded yet.</p>';
    }

    const summary = trafficData.summary || {};

    return `
        ${renderKpiCards(summary)}

        <div class="admin-traffic-panel">
            <div class="admin-traffic-panel-head">
                <h4>Daily Visitors &amp; Organic Trend</h4>
                <span class="admin-leads-count">${formatNumber(summary.organicTotalVisitors)} total organic visitors</span>
            </div>
            ${renderDailyTrendChart(trafficData.dailyTrend)}
        </div>

        <div class="admin-traffic-grid-2">
            <div class="admin-traffic-panel">
                <div class="admin-traffic-panel-head">
                    <h4>Search Engines &amp; Sources</h4>
                </div>
                ${renderSourcesTable(trafficData.sources)}
            </div>
            <div class="admin-traffic-panel">
                <div class="admin-traffic-panel-head">
                    <h4>Channels &amp; Devices</h4>
                </div>
                <div class="admin-traffic-subblock">
                    <h5>Acquisition Channels (All Traffic)</h5>
                    ${renderChannelsBreakdown(trafficData.channels)}
                </div>
                <div class="admin-traffic-subblock" style="margin-top:18px">
                    <h5>Device Split</h5>
                    ${renderDevicesBreakdown(trafficData.devices)}
                </div>
            </div>
        </div>

        <div class="admin-traffic-panel">
            <div class="admin-traffic-panel-head">
                <h4>Top Pages (Organic &amp; Overall Visitors)</h4>
            </div>
            ${renderTopPagesTable(trafficData.topPages)}
        </div>

        <div class="admin-traffic-panel">
            <div class="admin-traffic-panel-head">
                <h4>Recent Visitor Hits</h4>
                <span class="admin-leads-count">Latest ${Array.isArray(trafficData.recentVisits) ? trafficData.recentVisits.length : 0}</span>
            </div>
            ${renderRecentVisitsTable(trafficData.recentVisits)}
        </div>
    `;
};

export const renderTrafficSection = () => `
    <div class="admin-card">
        <div class="admin-leads-header">
            <div>
                <h3 style="margin-bottom:4px">Traffic &amp; Organic Visitors</h3>
                <p style="color:var(--text-secondary);font-size:14px;margin:0">Database-saved page visitors, organic search attribution, landing pages, and engagement metrics.</p>
            </div>
            <div class="admin-orders-filters">
                <select id="traffic-days-filter" class="form-group-input admin-orders-filter-select" aria-label="Date range">
                    <option value="1" ${selectedDays === '1' ? 'selected' : ''}>Today (24h)</option>
                    <option value="7" ${selectedDays === '7' ? 'selected' : ''}>Last 7 Days</option>
                    <option value="30" ${selectedDays === '30' ? 'selected' : ''}>Last 30 Days</option>
                    <option value="90" ${selectedDays === '90' ? 'selected' : ''}>Last 90 Days</option>
                    <option value="all" ${selectedDays === 'all' ? 'selected' : ''}>All Time</option>
                </select>
                <select id="traffic-channel-filter" class="form-group-input admin-orders-filter-select" aria-label="Traffic channel">
                    <option value="all" ${selectedChannel === 'all' ? 'selected' : ''}>All Channels</option>
                    <option value="organic_search" ${selectedChannel === 'organic_search' ? 'selected' : ''}>Organic Search Only</option>
                    <option value="organic_all" ${selectedChannel === 'organic_all' ? 'selected' : ''}>All Organic (Search + Social)</option>
                    <option value="direct" ${selectedChannel === 'direct' ? 'selected' : ''}>Direct</option>
                    <option value="referral" ${selectedChannel === 'referral' ? 'selected' : ''}>Referral</option>
                    <option value="paid" ${selectedChannel === 'paid' ? 'selected' : ''}>Paid Campaigns</option>
                </select>
                <button type="button" class="admin-btn-sm" id="refresh-traffic-btn">
                    <i class="fas fa-rotate-right"></i> Refresh
                </button>
            </div>
        </div>
        <div id="traffic-analytics-body">${renderTrafficBody()}</div>
    </div>
`;

export const loadTrafficData = async () => {
    const refreshBtn = document.getElementById('refresh-traffic-btn');
    isLoading = true;
    loadError = '';
    if (refreshBtn) setButtonLoadingState(refreshBtn, true);

    try {
        trafficData = await api.fetchAdminTraffic({
            days: selectedDays,
            channel: selectedChannel,
        });
    } catch (error) {
        console.error('Failed to load traffic analytics:', error);
        loadError = 'Could not load traffic metrics right now. Please try refreshing.';
    } finally {
        isLoading = false;
        if (refreshBtn) setButtonLoadingState(refreshBtn, false);
        const bodyEl = document.getElementById('traffic-analytics-body');
        if (bodyEl) bodyEl.innerHTML = renderTrafficBody();
    }
};

export const bindTrafficListeners = (container) => {
    container.addEventListener('click', async (e) => {
        if (e.target.closest('#refresh-traffic-btn')) {
            await loadTrafficData();
        }
    });

    container.addEventListener('change', async (e) => {
        if (e.target.id === 'traffic-days-filter') {
            selectedDays = e.target.value || '30';
            await loadTrafficData();
        } else if (e.target.id === 'traffic-channel-filter') {
            selectedChannel = e.target.value || 'all';
            await loadTrafficData();
        }
    });
};
