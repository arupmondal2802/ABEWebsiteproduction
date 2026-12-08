// Shared organic traffic attribution, input sanitization, and analytics aggregation.
// Runs identically in browser, Node.js, and Cloudflare Workers (zero Node-only imports).

export const CHANNEL_LABELS = {
    organic_search: 'Organic Search',
    organic_social: 'Organic Social',
    direct: 'Direct',
    referral: 'Referral',
    paid: 'Paid Campaign',
};

const SEARCH_ENGINES = [
    { pattern: /(?:^|\.)google\.[a-z.]+$/i, source: 'Google' },
    { pattern: /(?:^|\.)bing\.com$/i, source: 'Bing' },
    { pattern: /(?:^|\.)duckduckgo\.com$/i, source: 'DuckDuckGo' },
    { pattern: /(?:^|\.)yahoo\.com$/i, source: 'Yahoo' },
    { pattern: /(?:^|\.)brave\.com$/i, source: 'Brave Search' },
    { pattern: /(?:^|\.)ecosia\.org$/i, source: 'Ecosia' },
    { pattern: /(?:^|\.)yandex\.[a-z.]+$/i, source: 'Yandex' },
    { pattern: /(?:^|\.)baidu\.com$/i, source: 'Baidu' },
    { pattern: /(?:^|\.)qwant\.com$/i, source: 'Qwant' },
    { pattern: /(?:^|\.)startpage\.com$/i, source: 'Startpage' },
    { pattern: /(?:^|\.)perplexity\.ai$/i, source: 'Perplexity' },
    { pattern: /(?:^|\.)chatgpt\.com$|(?:^|\.)openai\.com$/i, source: 'ChatGPT' },
];

const SOCIAL_HOSTS = [
    { pattern: /(?:^|\.)instagram\.com$/i, source: 'Instagram' },
    { pattern: /(?:^|\.)facebook\.com$|^(?:l|m|web)\.facebook\.com$|(?:^|\.)fb\.com$/i, source: 'Facebook' },
    { pattern: /(?:^|\.)youtube\.com$|(?:^|\.)youtu\.be$/i, source: 'YouTube' },
    { pattern: /(?:^|\.)whatsapp\.com$|(?:^|\.)wa\.me$/i, source: 'WhatsApp' },
    { pattern: /(?:^|\.)linkedin\.com$|(?:^|\.)lnkd\.in$/i, source: 'LinkedIn' },
    { pattern: /^(?:t\.co|(?:www\.)?(?:twitter|x)\.com)$/i, source: 'X / Twitter' },
    { pattern: /(?:^|\.)pinterest\.[a-z.]+$/i, source: 'Pinterest' },
    { pattern: /(?:^|\.)reddit\.com$/i, source: 'Reddit' },
];

const PAID_MEDIUMS = new Set([
    'cpc',
    'ppc',
    'paid',
    'paid_search',
    'paid-search',
    'paidsocial',
    'paid_social',
    'paid-social',
    'display',
    'cpm',
    'banner',
    'ad',
    'ads',
]);

export const extractReferrerHost = (referrerUrl = '') => {
    const raw = String(referrerUrl || '').trim();
    if (!raw) return '';
    try {
        return new URL(raw).hostname.toLowerCase();
    } catch {
        return '';
    }
};

const matchHostSource = (host, rules) => {
    if (!host) return null;
    for (const rule of rules) {
        if (rule.pattern.test(host)) return rule.source;
    }
    return null;
};

const titleCaseSource = (value) => {
    const clean = String(value || '').trim();
    if (!clean) return 'Direct';
    return clean.charAt(0).toUpperCase() + clean.slice(1);
};

export const classifyTrafficAttribution = ({
    referrerUrl = '',
    currentHost = '',
    utmSource = '',
    utmMedium = '',
    utmCampaign = '',
    hasPaidClickId = false,
} = {}) => {
    const refHostRaw = extractReferrerHost(referrerUrl);
    const selfHost = String(currentHost || '').toLowerCase();
    const isInternalRef = Boolean(
        refHostRaw &&
        selfHost &&
        (refHostRaw === selfHost || refHostRaw === `www.${selfHost}` || `www.${refHostRaw}` === selfHost)
    );
    const referrerHost = isInternalRef ? '' : refHostRaw;

    const cleanUtmSource = String(utmSource || '').trim().slice(0, 120);
    const cleanUtmMedium = String(utmMedium || '').trim().toLowerCase().slice(0, 120);
    const cleanUtmCampaign = String(utmCampaign || '').trim().slice(0, 150);

    const searchSource = matchHostSource(referrerHost, SEARCH_ENGINES);
    const socialSource = matchHostSource(referrerHost, SOCIAL_HOSTS);

    if (hasPaidClickId || PAID_MEDIUMS.has(cleanUtmMedium)) {
        return {
            trafficChannel: 'paid',
            trafficSource: cleanUtmSource ? titleCaseSource(cleanUtmSource) : (searchSource || socialSource || 'Paid Ad'),
            referrerHost,
            utmSource: cleanUtmSource,
            utmMedium: cleanUtmMedium,
            utmCampaign: cleanUtmCampaign,
        };
    }

    if (cleanUtmMedium === 'organic' || searchSource) {
        return {
            trafficChannel: 'organic_search',
            trafficSource: searchSource || (cleanUtmSource ? titleCaseSource(cleanUtmSource) : 'Search Engine'),
            referrerHost,
            utmSource: cleanUtmSource,
            utmMedium: cleanUtmMedium,
            utmCampaign: cleanUtmCampaign,
        };
    }

    if (socialSource || cleanUtmMedium === 'social' || cleanUtmMedium === 'organic_social') {
        return {
            trafficChannel: 'organic_social',
            trafficSource: socialSource || (cleanUtmSource ? titleCaseSource(cleanUtmSource) : 'Social Media'),
            referrerHost,
            utmSource: cleanUtmSource,
            utmMedium: cleanUtmMedium,
            utmCampaign: cleanUtmCampaign,
        };
    }

    if (referrerHost || cleanUtmSource) {
        return {
            trafficChannel: 'referral',
            trafficSource: referrerHost || titleCaseSource(cleanUtmSource),
            referrerHost,
            utmSource: cleanUtmSource,
            utmMedium: cleanUtmMedium,
            utmCampaign: cleanUtmCampaign,
        };
    }

    return {
        trafficChannel: 'direct',
        trafficSource: 'Direct',
        referrerHost: '',
        utmSource: '',
        utmMedium: '',
        utmCampaign: '',
    };
};

const VALID_CHANNELS = new Set(['organic_search', 'organic_social', 'direct', 'referral', 'paid']);
const VALID_DEVICES = new Set(['Mobile', 'Tablet', 'Desktop']);

export const sanitizePageVisitPayload = (raw = {}) => {
    const visitorId = String(raw.visitorId || '').trim().slice(0, 64);
    const sessionId = String(raw.sessionId || '').trim().slice(0, 64);
    let path = String(raw.path || '/').trim().split('?')[0].slice(0, 300) || '/';
    if (!path.startsWith('/')) path = `/${path}`;

    if (!visitorId || !sessionId) return null;
    if (path === '/admin' || path.startsWith('/admin/')) return null;

    const rawChannel = String(raw.trafficChannel || '').trim();
    const trafficChannel = VALID_CHANNELS.has(rawChannel) ? rawChannel : 'direct';
    const rawDevice = String(raw.deviceType || '').trim();
    const deviceType = VALID_DEVICES.has(rawDevice) ? rawDevice : 'Desktop';

    return {
        visitorId,
        sessionId,
        path,
        pageName: String(raw.pageName || '').trim().slice(0, 100) || 'page',
        referrerHost: String(raw.referrerHost || '').trim().toLowerCase().slice(0, 200),
        referrerUrl: String(raw.referrerUrl || '').trim().slice(0, 500),
        trafficChannel,
        trafficSource: String(raw.trafficSource || 'Direct').trim().slice(0, 120) || 'Direct',
        utmSource: String(raw.utmSource || '').trim().slice(0, 120),
        utmMedium: String(raw.utmMedium || '').trim().slice(0, 120),
        utmCampaign: String(raw.utmCampaign || '').trim().slice(0, 150),
        deviceType,
        isNewVisitor: raw.isNewVisitor !== false,
        isLanding: Boolean(raw.isLanding),
        visitedAt: raw.visitedAt ? new Date(raw.visitedAt) : new Date(),
    };
};

const toIsoDateKey = (dateObj) => {
    const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
};

const matchesChannelFilter = (rowChannel, filter) => {
    if (!filter || filter === 'all') return true;
    if (filter === 'organic_all') return rowChannel === 'organic_search' || rowChannel === 'organic_social';
    return rowChannel === filter;
};

export const normalizeVisitRow = (row) => ({
    id: row.id,
    visitedAt: row.visitedAt instanceof Date
        ? row.visitedAt.toISOString()
        : (row.visited_at instanceof Date ? row.visited_at.toISOString() : String(row.visitedAt || row.visited_at || new Date().toISOString())),
    visitorId: String(row.visitorId ?? row.visitor_id ?? ''),
    sessionId: String(row.sessionId ?? row.session_id ?? ''),
    path: String(row.path ?? '/'),
    pageName: String(row.pageName ?? row.page_name ?? ''),
    referrerHost: String(row.referrerHost ?? row.referrer_host ?? ''),
    referrerUrl: String(row.referrerUrl ?? row.referrer_url ?? ''),
    trafficChannel: String(row.trafficChannel ?? row.traffic_channel ?? 'direct'),
    trafficSource: String(row.trafficSource ?? row.traffic_source ?? 'Direct'),
    utmSource: String(row.utmSource ?? row.utm_source ?? ''),
    utmMedium: String(row.utmMedium ?? row.utm_medium ?? ''),
    utmCampaign: String(row.utmCampaign ?? row.utm_campaign ?? ''),
    deviceType: String(row.deviceType ?? row.device_type ?? 'Desktop'),
    isNewVisitor: Boolean(row.isNewVisitor ?? row.is_new_visitor ?? false),
    isLanding: Boolean(row.isLanding ?? row.is_landing ?? false),
});

export const aggregateTrafficMetrics = (rawRows = [], { days = 30, channel = 'all' } = {}) => {
    const now = Date.now();
    const numericDays = days === 'all' ? null : Math.max(1, parseInt(days, 10) || 30);
    const cutoffMs = numericDays ? now - numericDays * 24 * 60 * 60 * 1000 : 0;

    const normalized = rawRows
        .map(normalizeVisitRow)
        .filter((r) => {
            if (!r.visitorId || !r.sessionId) return false;
            const ts = new Date(r.visitedAt).getTime();
            if (Number.isNaN(ts)) return false;
            return !cutoffMs || ts >= cutoffMs;
        })
        .sort((a, b) => new Date(b.visitedAt).getTime() - new Date(a.visitedAt).getTime());

    const totalVisitorsSet = new Set();
    const totalSessionsSet = new Set();
    const organicSearchVisitorsSet = new Set();
    const organicSearchSessionsSet = new Set();
    const organicTotalVisitorsSet = new Set();
    const organicTotalSessionsSet = new Set();
    const newVisitorsSet = new Set();
    const organicNewVisitorsSet = new Set();

    const sessionViewCounts = new Map();
    const sessionChannelMap = new Map();
    const organicCheckoutSessions = new Set();
    const organicOrderSessions = new Set();

    let organicSearchViews = 0;
    let organicSocialViews = 0;

    const channelAgg = new Map();
    const sourceAgg = new Map();
    const pageAgg = new Map();
    const deviceAgg = new Map();
    const dailyAgg = new Map();

    // Seed continuous date buckets for trend readability (capped to 30 days on chart)
    const trendDays = numericDays ? Math.min(numericDays, 30) : 14;
    for (let i = trendDays - 1; i >= 0; i--) {
        const d = new Date(now - i * 24 * 60 * 60 * 1000);
        const key = toIsoDateKey(d);
        if (key) {
            dailyAgg.set(key, {
                date: key,
                organicSearchViews: 0,
                organicSearchVisitors: new Set(),
                organicAllViews: 0,
                organicAllVisitors: new Set(),
                totalViews: 0,
                totalVisitors: new Set(),
            });
        }
    }

    for (const r of normalized) {
        const isOrgSearch = r.trafficChannel === 'organic_search';
        const isOrgSocial = r.trafficChannel === 'organic_social';
        const isOrgAny = isOrgSearch || isOrgSocial;

        totalVisitorsSet.add(r.visitorId);
        totalSessionsSet.add(r.sessionId);
        if (r.isNewVisitor) newVisitorsSet.add(r.visitorId);

        if (isOrgSearch) {
            organicSearchViews += 1;
            organicSearchVisitorsSet.add(r.visitorId);
            organicSearchSessionsSet.add(r.sessionId);
        }
        if (isOrgSocial) {
            organicSocialViews += 1;
        }
        if (isOrgAny) {
            organicTotalVisitorsSet.add(r.visitorId);
            organicTotalSessionsSet.add(r.sessionId);
            if (r.isNewVisitor) organicNewVisitorsSet.add(r.visitorId);
            if (r.path === '/my-order' || r.path === '/order-details' || r.path === '/payment-method') {
                organicCheckoutSessions.add(r.sessionId);
            }
            if (r.path === '/order-confirmation') {
                organicOrderSessions.add(r.sessionId);
            }
        }

        sessionViewCounts.set(r.sessionId, (sessionViewCounts.get(r.sessionId) || 0) + 1);
        if (!sessionChannelMap.has(r.sessionId)) {
            sessionChannelMap.set(r.sessionId, r.trafficChannel);
        }

        // Channel breakdown (always across full date window so shares make sense)
        if (!channelAgg.has(r.trafficChannel)) {
            channelAgg.set(r.trafficChannel, {
                channel: r.trafficChannel,
                label: CHANNEL_LABELS[r.trafficChannel] || r.trafficChannel,
                views: 0,
                visitors: new Set(),
                sessions: new Set(),
            });
        }
        const chBucket = channelAgg.get(r.trafficChannel);
        chBucket.views += 1;
        chBucket.visitors.add(r.visitorId);
        chBucket.sessions.add(r.sessionId);

        // Daily trend
        const dateKey = toIsoDateKey(r.visitedAt);
        if (dateKey) {
            if (!dailyAgg.has(dateKey)) {
                dailyAgg.set(dateKey, {
                    date: dateKey,
                    organicSearchViews: 0,
                    organicSearchVisitors: new Set(),
                    organicAllViews: 0,
                    organicAllVisitors: new Set(),
                    totalViews: 0,
                    totalVisitors: new Set(),
                });
            }
            const dayBucket = dailyAgg.get(dateKey);
            dayBucket.totalViews += 1;
            dayBucket.totalVisitors.add(r.visitorId);
            if (isOrgSearch) {
                dayBucket.organicSearchViews += 1;
                dayBucket.organicSearchVisitors.add(r.visitorId);
            }
            if (isOrgAny) {
                dayBucket.organicAllViews += 1;
                dayBucket.organicAllVisitors.add(r.visitorId);
            }
        }

        // Filtered aggregations below honor `channel` filter
        if (!matchesChannelFilter(r.trafficChannel, channel)) continue;

        // Source / Search engine breakdown
        const srcKey = `${r.trafficChannel}::${r.trafficSource || 'Direct'}`;
        if (!sourceAgg.has(srcKey)) {
            sourceAgg.set(srcKey, {
                source: r.trafficSource || 'Direct',
                channel: r.trafficChannel,
                channelLabel: CHANNEL_LABELS[r.trafficChannel] || r.trafficChannel,
                views: 0,
                visitors: new Set(),
                sessions: new Set(),
            });
        }
        const sBucket = sourceAgg.get(srcKey);
        sBucket.views += 1;
        sBucket.visitors.add(r.visitorId);
        sBucket.sessions.add(r.sessionId);

        // Top Pages
        if (!pageAgg.has(r.path)) {
            pageAgg.set(r.path, {
                path: r.path,
                pageName: r.pageName || r.path,
                views: 0,
                visitors: new Set(),
                organicViews: 0,
                organicVisitors: new Set(),
                landings: 0,
            });
        }
        const pBucket = pageAgg.get(r.path);
        pBucket.views += 1;
        pBucket.visitors.add(r.visitorId);
        if (isOrgAny) {
            pBucket.organicViews += 1;
            pBucket.organicVisitors.add(r.visitorId);
        }
        if (r.isLanding) pBucket.landings += 1;

        // Devices
        const dev = r.deviceType || 'Desktop';
        if (!deviceAgg.has(dev)) {
            deviceAgg.set(dev, {
                deviceType: dev,
                views: 0,
                visitors: new Set(),
                organicVisitors: new Set(),
            });
        }
        const dBucket = deviceAgg.get(dev);
        dBucket.views += 1;
        dBucket.visitors.add(r.visitorId);
        if (isOrgAny) dBucket.organicVisitors.add(r.visitorId);
    }

    // Bounce rate for organic sessions (1-page sessions / total organic sessions)
    let organicSinglePageSessions = 0;
    for (const sessId of organicSearchSessionsSet) {
        if ((sessionViewCounts.get(sessId) || 0) <= 1) {
            organicSinglePageSessions += 1;
        }
    }
    const organicBounceRatePct = organicSearchSessionsSet.size > 0
        ? Math.round((organicSinglePageSessions / organicSearchSessionsSet.size) * 100)
        : 0;

    const totalViews = normalized.length;
    const totalVisitors = totalVisitorsSet.size;
    const totalSessions = totalSessionsSet.size;
    const organicSearchVisitors = organicSearchVisitorsSet.size;
    const organicSearchSessions = organicSearchSessionsSet.size;
    const organicTotalVisitors = organicTotalVisitorsSet.size;
    const organicTotalViews = organicSearchViews + organicSocialViews;

    const organicSharePct = totalVisitors > 0
        ? Math.round((organicSearchVisitors / totalVisitors) * 100)
        : 0;
    const organicTotalSharePct = totalVisitors > 0
        ? Math.round((organicTotalVisitors / totalVisitors) * 100)
        : 0;

    const avgPagesPerOrganicSession = organicSearchSessions > 0
        ? Number((organicSearchViews / organicSearchSessions).toFixed(1))
        : 0;
    const avgPagesPerSession = totalSessions > 0
        ? Number((totalViews / totalSessions).toFixed(1))
        : 0;

    const filteredRows = normalized.filter((r) => matchesChannelFilter(r.trafficChannel, channel));
    const filteredViewsCount = filteredRows.length || 1;

    const channels = Array.from(channelAgg.values())
        .map((c) => ({
            channel: c.channel,
            label: c.label,
            views: c.views,
            visitors: c.visitors.size,
            sessions: c.sessions.size,
            sharePct: totalViews > 0 ? Math.round((c.views / totalViews) * 100) : 0,
        }))
        .sort((a, b) => b.visitors - a.visitors || b.views - a.views);

    const sources = Array.from(sourceAgg.values())
        .map((s) => ({
            source: s.source,
            channel: s.channel,
            channelLabel: s.channelLabel,
            views: s.views,
            visitors: s.visitors.size,
            sessions: s.sessions.size,
            sharePct: Math.round((s.views / filteredViewsCount) * 100),
        }))
        .sort((a, b) => b.visitors - a.visitors || b.views - a.views)
        .slice(0, 15);

    const topPages = Array.from(pageAgg.values())
        .map((p) => ({
            path: p.path,
            pageName: p.pageName,
            views: p.views,
            visitors: p.visitors.size,
            organicViews: p.organicViews,
            organicVisitors: p.organicVisitors.size,
            landings: p.landings,
            sharePct: Math.round((p.views / filteredViewsCount) * 100),
        }))
        .sort((a, b) => b.organicVisitors - a.organicVisitors || b.views - a.views)
        .slice(0, 20);

    const devices = Array.from(deviceAgg.values())
        .map((d) => ({
            deviceType: d.deviceType,
            views: d.views,
            visitors: d.visitors.size,
            organicVisitors: d.organicVisitors.size,
            sharePct: Math.round((d.views / filteredViewsCount) * 100),
        }))
        .sort((a, b) => b.visitors - a.visitors || b.views - a.views);

    const dailyTrend = Array.from(dailyAgg.values())
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-30)
        .map((d) => ({
            date: d.date,
            organicSearchViews: d.organicSearchViews,
            organicSearchVisitors: d.organicSearchVisitors.size,
            organicAllViews: d.organicAllViews,
            organicAllVisitors: d.organicAllVisitors.size,
            totalViews: d.totalViews,
            totalVisitors: d.totalVisitors.size,
        }));

    const recentVisits = filteredRows.slice(0, 50).map((r) => ({
        visitedAt: r.visitedAt,
        path: r.path,
        pageName: r.pageName,
        trafficChannel: r.trafficChannel,
        channelLabel: CHANNEL_LABELS[r.trafficChannel] || r.trafficChannel,
        trafficSource: r.trafficSource,
        referrerHost: r.referrerHost,
        deviceType: r.deviceType,
        isLanding: r.isLanding,
        isNewVisitor: r.isNewVisitor,
    }));

    return {
        summary: {
            totalViews,
            totalVisitors,
            totalSessions,
            newVisitors: newVisitorsSet.size,
            returningVisitors: Math.max(0, totalVisitors - newVisitorsSet.size),
            organicSearchVisitors,
            organicSearchViews,
            organicSearchSessions,
            organicSocialVisitors: organicTotalVisitors - organicSearchVisitors,
            organicSocialViews,
            organicTotalVisitors,
            organicTotalViews,
            organicNewVisitors: organicNewVisitorsSet.size,
            organicSharePct,
            organicTotalSharePct,
            organicBounceRatePct,
            avgPagesPerOrganicSession,
            avgPagesPerSession,
            organicCheckoutStarts: organicCheckoutSessions.size,
            organicOrderConfirmations: organicOrderSessions.size,
        },
        channels,
        sources,
        topPages,
        devices,
        dailyTrend,
        recentVisits,
    };
};
