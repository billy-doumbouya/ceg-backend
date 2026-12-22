const { BetaAnalyticsDataClient } = require("@google-analytics/data");
const { GoogleAuth } = require("google-auth-library");

function createAuthClient() {
  const {
    GA_OAUTH_CLIENT_ID,
    GA_OAUTH_CLIENT_SECRET,
    GA_OAUTH_REFRESH_TOKEN,
  } = process.env;

  if (GA_OAUTH_CLIENT_ID && GA_OAUTH_CLIENT_SECRET && GA_OAUTH_REFRESH_TOKEN) {
    return new GoogleAuth({
      credentials: {
        type: "authorized_user",
        client_id: GA_OAUTH_CLIENT_ID,
        client_secret: GA_OAUTH_CLIENT_SECRET,
        refresh_token: GA_OAUTH_REFRESH_TOKEN,
      },
      scopes: ["https://www.googleapis.com/auth/analytics.readonly"],
    });
  }

  const error = new Error(
    "Configurez GA_OAUTH_CLIENT_ID, GA_OAUTH_CLIENT_SECRET et GA_OAUTH_REFRESH_TOKEN",
  );
  error.code = "GA_NOT_CONFIGURED";
  throw error;
}

function createClient() {
  return new BetaAnalyticsDataClient({ auth: createAuthClient() });
}

async function runReport(client, propertyId, request) {
  const [response] = await client.runReport({
    property: `properties/${propertyId}`,
    ...request,
  });
  return response;
}

async function getDashboardData() {
  const propertyId = process.env.GA_PROPERTY_ID;
  if (!propertyId || !/^\d+$/.test(propertyId)) {
    const error = new Error("GA_PROPERTY_ID doit contenir l'ID numérique de propriété GA4");
    error.code = "GA_NOT_CONFIGURED";
    throw error;
  }

  const client = createClient();

  const summaryResponse = await runReport(client, propertyId, {
    dateRanges: [{ startDate: "30daysAgo", endDate: "today" }],
    metrics: [
      { name: "activeUsers" },
      { name: "sessions" },
      { name: "screenPageViews" },
    ],
  });

  const dailyResponse = await runReport(client, propertyId, {
    dateRanges: [{ startDate: "30daysAgo", endDate: "today" }],
    dimensions: [{ name: "date" }],
    metrics: [
      { name: "activeUsers" },
      { name: "screenPageViews" },
      { name: "sessions" },
    ],
    orderBys: [{ dimension: { dimensionName: "date" } }],
  });

  const pagesResponse = await runReport(client, propertyId, {
    dateRanges: [{ startDate: "30daysAgo", endDate: "today" }],
    dimensions: [{ name: "pagePath" }],
    metrics: [{ name: "screenPageViews" }, { name: "activeUsers" }],
    orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
    limit: 10,
  });

  const countriesResponse = await runReport(client, propertyId, {
    dateRanges: [{ startDate: "30daysAgo", endDate: "today" }],
    dimensions: [{ name: "country" }],
    metrics: [{ name: "sessions" }, { name: "activeUsers" }],
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit: 8,
  });

  const trafficSourcesResponse = await runReport(client, propertyId, {
    dateRanges: [{ startDate: "30daysAgo", endDate: "today" }],
    dimensions: [{ name: "sessionSourceMedium" }],
    metrics: [{ name: "sessions" }, { name: "activeUsers" }],
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit: 8,
  });

  const realtimeResponse = await runRealtimeReport(client, propertyId, {
    dimensions: [{ name: "unifiedScreenName" }],
    metrics: [{ name: "activeUsers" }],
  });

  const summaryRow = summaryResponse.rows?.[0];
  const summary = {
    activeUsers: Number(summaryRow?.metricValues?.[0]?.value || 0),
    sessions: Number(summaryRow?.metricValues?.[1]?.value || 0),
    pageViews: Number(summaryRow?.metricValues?.[2]?.value || 0),
  };

  const daily = (dailyResponse.rows || []).map((row) => {
    const rawDate = row.dimensionValues[0].value;
    return {
      date: `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`,
      users: Number(row.metricValues[0].value || 0),
      pageViews: Number(row.metricValues[1].value || 0),
      sessions: Number(row.metricValues[2].value || 0),
    };
  });

  const topPages = (pagesResponse.rows || []).map((row) => ({
    path: row.dimensionValues[0].value,
    pageViews: Number(row.metricValues[0].value || 0),
    users: Number(row.metricValues[1].value || 0),
  }));

  const countries = (countriesResponse.rows || []).map((row) => ({
    country: row.dimensionValues[0].value,
    sessions: Number(row.metricValues[0].value || 0),
    users: Number(row.metricValues[1].value || 0),
  }));

  const trafficSources = (trafficSourcesResponse.rows || []).map((row) => ({
    source: row.dimensionValues[0].value,
    sessions: Number(row.metricValues[0].value || 0),
    users: Number(row.metricValues[1].value || 0),
  }));

  const realtimeUsers = (realtimeResponse.rows || []).reduce(
    (total, row) => total + Number(row.metricValues?.[0]?.value || 0),
    0,
  );

  return {
    period: "30daysAgo",
    summary: { ...summary, realtimeUsers },
    daily,
    topPages,
    countries,
    trafficSources,
  };
}

async function runRealtimeReport(client, propertyId, request) {
  const [response] = await client.runRealtimeReport({
    property: `properties/${propertyId}`,
    ...request,
  });
  return response;
}

module.exports = { getDashboardData };