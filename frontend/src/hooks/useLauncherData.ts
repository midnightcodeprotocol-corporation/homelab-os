import { useEffect, useState } from 'react';
import {
  fetchDashboardOverview,
  fetchDockerOverview,
  fetchHealth,
  fetchMonitorHosts,
  fetchNetworkTopology,
  fetchNotificationEvents,
  fetchQuickNotes,
  fetchServices,
  fetchStorageOverview,
  fetchVirtualizationOverview,
  fetchWeather,
  fetchWidgets,
  type MonitorHost,
  type NetworkDevice,
  type NotificationEvent,
} from '../services/api';
import type {
  AppSettings,
  DashboardOverview,
  QuickNote,
  ServiceItem,
  WeatherOut,
  WidgetResult,
} from '../types/system';

export interface DockerSummary {
  total: number;
  running: number;
}

export interface ProxmoxSummary {
  nodes: number;
  guests: number;
}

export interface StorageSummary {
  pools: number;
  datastores: number;
}

export interface NewsItem {
  id: number;
  title: string;
  url: string;
  points: number;
}

export interface LauncherData {
  services: ServiceItem[];
  weather: WeatherOut | null;
  host: MonitorHost | null;
  notes: QuickNote[];
  overview: DashboardOverview | null;
  docker: DockerSummary | null;
  proxmox: ProxmoxSummary | null;
  storage: StorageSummary | null;
  integrations: WidgetResult[];
  alerts: NotificationEvent[];
  news: NewsItem[];
  networkDevices: NetworkDevice[];
  apiLatencyMs: number | null;
  loading: boolean;
}

function sortServices(items: ServiceItem[]): ServiceItem[] {
  return items
    .filter((s) => !s.is_planned)
    .sort((a, b) => {
      if (a.is_favorite !== b.is_favorite) {
        return a.is_favorite ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
}

async function fetchTopTechNews(): Promise<NewsItem[]> {
  try {
    const res = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json');
    if (!res.ok) return [];
    const ids = (await res.json()) as number[];
    const topIds = ids.slice(0, 4);
    const items = await Promise.all(
      topIds.map(async (id) => {
        const itemRes = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
        if (!itemRes.ok) return null;
        const data = (await itemRes.json()) as {
          id: number;
          title?: string;
          url?: string;
          score?: number;
        };
        if (!data?.title) return null;
        return {
          id: data.id,
          title: data.title,
          url: data.url || `https://news.ycombinator.com/item?id=${data.id}`,
          points: data.score ?? 0,
        };
      }),
    );
    return items.filter((i): i is NewsItem => i !== null);
  } catch {
    return [];
  }
}

export function useLauncherData(settings: AppSettings): LauncherData {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [weather, setWeather] = useState<WeatherOut | null>(null);
  const [host, setHost] = useState<MonitorHost | null>(null);
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [docker, setDocker] = useState<DockerSummary | null>(null);
  const [proxmox, setProxmox] = useState<ProxmoxSummary | null>(null);
  const [storage, setStorage] = useState<StorageSummary | null>(null);
  const [integrations, setIntegrations] = useState<WidgetResult[]>([]);
  const [alerts, setAlerts] = useState<NotificationEvent[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [networkDevices, setNetworkDevices] = useState<NetworkDevice[]>([]);
  const [apiLatencyMs, setApiLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const weatherAllowed = Boolean(settings.weather_enabled && settings.show_weather_widget);

  // Services, notes, overview, docker, proxmox, storage, integrations, alerts: 30s polling
  useEffect(() => {
    let active = true;

    async function loadLauncherMeta() {
      const t0 = performance.now();
      const healthPromise = fetchHealth().then(() => {
        if (active) setApiLatencyMs(Math.max(1, Math.round(performance.now() - t0)));
      });

      const [
        svcRes,
        notesRes,
        overviewRes,
        dockerRes,
        proxmoxRes,
        storageRes,
        widgetsRes,
        alertsRes,
        networkRes,
      ] = await Promise.allSettled([
        fetchServices(),
        fetchQuickNotes(),
        fetchDashboardOverview(),
        fetchDockerOverview(),
        fetchVirtualizationOverview(),
        fetchStorageOverview(),
        fetchWidgets(),
        fetchNotificationEvents(),
        fetchNetworkTopology(),
        healthPromise,
      ]);

      if (!active) return;

      if (svcRes.status === 'fulfilled') {
        setServices(sortServices(svcRes.value));
      }
      if (notesRes.status === 'fulfilled') {
        setNotes(notesRes.value);
      }
      if (overviewRes.status === 'fulfilled') {
        setOverview(overviewRes.value);
      }
      if (dockerRes.status === 'fulfilled') {
        let total = 0;
        let running = 0;
        for (const item of dockerRes.value) {
          for (const ep of item.endpoints ?? []) {
            for (const c of ep.containers ?? []) {
              total += 1;
              const stateStr = String(c.state ?? c.status ?? '').toLowerCase();
              if (stateStr.includes('running') || stateStr === 'up') {
                running += 1;
              }
            }
          }
        }
        setDocker({ total, running });
      }
      if (proxmoxRes.status === 'fulfilled') {
        let nodes = 0;
        let guests = 0;
        for (const item of proxmoxRes.value) {
          nodes += item.nodes?.length ?? 0;
          guests += item.guests?.length ?? 0;
        }
        setProxmox({ nodes, guests });
      }
      if (storageRes.status === 'fulfilled') {
        let pools = 0;
        let datastores = 0;
        for (const t of storageRes.value.truenas ?? []) {
          pools += t.pools?.length ?? 0;
        }
        for (const p of storageRes.value.pbs ?? []) {
          datastores += p.datastores?.length ?? 0;
        }
        setStorage({ pools, datastores });
      }
      if (widgetsRes.status === 'fulfilled') {
        setIntegrations(widgetsRes.value);
      }
      if (alertsRes.status === 'fulfilled') {
        setAlerts(alertsRes.value);
      }
      if (networkRes.status === 'fulfilled') {
        setNetworkDevices(networkRes.value.devices);
      }
      setLoading(false);
    }

    void loadLauncherMeta();
    const timer = window.setInterval(() => {
      void loadLauncherMeta();
    }, 30_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Tech news feed (10-minute refresh, safe fallback if offline)
  useEffect(() => {
    let active = true;
    const loadNews = async () => {
      const items = await fetchTopTechNews();
      if (active && items.length > 0) setNews(items);
    };
    void loadNews();
    const timer = window.setInterval(() => {
      void loadNews();
    }, 600_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Weather: only when enabled in settings and status === 'ok'
  useEffect(() => {
    if (!weatherAllowed) {
      return;
    }

    let active = true;

    async function loadWeather() {
      try {
        const data = await fetchWeather();
        if (!active) return;
        setWeather(data.status === 'ok' ? data : null);
      } catch {
        if (active) setWeather(null);
      }
    }

    void loadWeather();
    const timer = window.setInterval(() => {
      void loadWeather();
    }, 300_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [weatherAllowed]);

  // Primary online monitor host: initial load + 10s polling
  useEffect(() => {
    let active = true;

    async function loadHosts() {
      try {
        const hosts = await fetchMonitorHosts();
        if (!active) return;
        const onlineHost = hosts.find((h) => Boolean(h.latest?.online)) ?? null;
        setHost(onlineHost);
      } catch {
        // Keep last known host metrics on transient failure
      }
    }

    void loadHosts();
    const timer = window.setInterval(() => {
      void loadHosts();
    }, 10_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return {
    services,
    weather: weatherAllowed ? weather : null,
    host,
    notes,
    overview,
    docker,
    proxmox,
    storage,
    integrations,
    alerts,
    news,
    networkDevices,
    apiLatencyMs,
    loading,
  };
}
