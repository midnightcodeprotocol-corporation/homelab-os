import type {
  AdapterDescriptor,
  AppSettings,
  BackgroundAsset,
  DashboardOverview,
  DashboardPreferences,
  DashboardPreferencesPayload,
  HealthResponse,
  IntegrationConfig,
  IntegrationPayload,
  IntegrationPatch,
  LauncherShortcut,
  LauncherShortcutPayload,
  LauncherShortcutPatch,
  LoginPayload,
  QuickNote,
  ServiceItem,
  ServicePayload,
  ServicePatch,
  SetupPayload,
  SystemInfoResponse,
  UserProfile,
  WeatherOut,
  WidgetResult,
} from '../types/system';

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; csrfToken?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.csrfToken) {
    headers['X-CSRF-Token'] = options.csrfToken;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : `HTTP ${res.status}`;
    throw new Error(detail);
  }
  return data as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/api/v1/health');
}

export function fetchSystemInfo(): Promise<SystemInfoResponse> {
  return request<SystemInfoResponse>('/api/v1/system/info');
}

export function fetchMe(): Promise<UserProfile> {
  return request<UserProfile>('/api/v1/auth/me');
}

export function submitSetup(payload: SetupPayload): Promise<UserProfile> {
  return request<UserProfile>('/api/v1/auth/setup', { method: 'POST', body: payload });
}

export function fetchSetupBackups(): Promise<Array<{ filename: string; size_bytes: number }>> {
  return request('/api/v1/auth/setup/backups');
}

export function uploadSetupBackup(file: File): Promise<{ filename: string }> {
  const formData = new FormData();
  formData.append('file', file);
  return fetch('/api/v1/auth/setup/backups/upload', { method: 'POST', body: formData })
    .then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : `HTTP ${response.status}`);
      return data as { filename: string };
    });
}

export function submitLogin(payload: LoginPayload): Promise<UserProfile> {
  return request<UserProfile>('/api/v1/auth/login', { method: 'POST', body: payload });
}

export function submitLogout(csrfToken: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/api/v1/auth/logout', {
    method: 'POST',
    body: {},
    csrfToken,
  });
}

export function fetchSettings(): Promise<AppSettings> {
  return request<AppSettings>('/api/v1/settings');
}

export function updateSettings(
  payload: Partial<AppSettings>,
  csrfToken: string,
): Promise<AppSettings> {
  return request<AppSettings>('/api/v1/settings', {
    method: 'PUT',
    body: payload,
    csrfToken,
  });
}

export function fetchDashboardPreferences(): Promise<DashboardPreferences> {
  return request<DashboardPreferences>('/api/v1/dashboard/preferences');
}

export function updateDashboardPreferences(
  payload: DashboardPreferencesPayload,
  csrfToken: string,
): Promise<DashboardPreferences> {
  return request<DashboardPreferences>('/api/v1/dashboard/preferences', {
    method: 'PUT',
    body: payload,
    csrfToken,
  });
}

async function requestMultipart<T>(path: string, formData: FormData, csrfToken: string): Promise<T> {
  const headers: Record<string, string> = { 'X-CSRF-Token': csrfToken };
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : `HTTP ${res.status}`;
    throw new Error(detail);
  }
  return data as T;
}

export function uploadBackground(file: File, csrfToken: string): Promise<BackgroundAsset> {
  const formData = new FormData();
  formData.append('file', file);
  return requestMultipart<BackgroundAsset>('/api/v1/dashboard/background/upload', formData, csrfToken);
}

export function fetchBackgroundUrl(url: string, csrfToken: string): Promise<BackgroundAsset> {
  return request<BackgroundAsset>('/api/v1/dashboard/background/fetch-url', {
    method: 'POST',
    body: { url },
    csrfToken,
  });
}

export function fetchRecentBackgrounds(): Promise<BackgroundAsset[]> {
  return request<BackgroundAsset[]>('/api/v1/dashboard/background/recent');
}

export function deleteBackground(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/v1/dashboard/background/recent/${id}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function fetchLauncherShortcuts(): Promise<LauncherShortcut[]> {
  return request<LauncherShortcut[]>('/api/v1/dashboard/shortcuts');
}

export function createLauncherShortcut(
  payload: LauncherShortcutPayload,
  csrfToken: string,
): Promise<LauncherShortcut> {
  return request<LauncherShortcut>('/api/v1/dashboard/shortcuts', {
    method: 'POST',
    body: payload,
    csrfToken,
  });
}

export function updateLauncherShortcut(
  id: number,
  payload: LauncherShortcutPatch,
  csrfToken: string,
): Promise<LauncherShortcut> {
  return request<LauncherShortcut>(`/api/v1/dashboard/shortcuts/${id}`, {
    method: 'PATCH',
    body: payload,
    csrfToken,
  });
}

export function deleteLauncherShortcut(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/v1/dashboard/shortcuts/${id}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function reorderLauncherShortcuts(ids: number[], csrfToken: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/api/v1/dashboard/shortcuts/reorder', {
    method: 'POST',
    body: ids,
    csrfToken,
  });
}

export function fetchWeather(): Promise<WeatherOut> {
  return request<WeatherOut>('/api/v1/dashboard/weather');
}

export function fetchDashboardOverview(): Promise<DashboardOverview> {
  return request<DashboardOverview>('/api/v1/dashboard/overview');
}

export function fetchQuickNotes(): Promise<QuickNote[]> {
  return request<QuickNote[]>('/api/v1/quick-notes');
}

export function createQuickNote(content: string, csrfToken: string): Promise<QuickNote> {
  return request<QuickNote>('/api/v1/quick-notes', {
    method: 'POST',
    body: { content },
    csrfToken,
  });
}

export function deleteQuickNote(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/v1/quick-notes/${id}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export type PlannerTaskStatus = 'todo' | 'doing' | 'done';
export type PlannerTaskPriority = 'low' | 'medium' | 'high';

export interface PlannerTask {
  id: number;
  title: string;
  notes: string;
  status: PlannerTaskStatus;
  priority: PlannerTaskPriority;
  due_date: string | null;
  sort_order: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlannerTaskInput {
  title: string;
  notes?: string;
  status?: PlannerTaskStatus;
  priority?: PlannerTaskPriority;
  due_date?: string | null;
  sort_order?: number;
}

export interface PlannerFocusSummary {
  today_minutes: number;
  today_sessions: number;
  recent: Array<{ id: number; minutes: number; created_at: string }>;
}

export function fetchPlannerTasks(): Promise<{ tasks: PlannerTask[] }> {
  return request<{ tasks: PlannerTask[] }>('/api/v1/planner/tasks');
}

export function createPlannerTask(payload: PlannerTaskInput, csrfToken: string): Promise<PlannerTask> {
  return request<PlannerTask>('/api/v1/planner/tasks', {
    method: 'POST',
    body: payload,
    csrfToken,
  });
}

export function patchPlannerTask(
  id: number,
  payload: Partial<PlannerTaskInput>,
  csrfToken: string,
): Promise<PlannerTask> {
  return request<PlannerTask>(`/api/v1/planner/tasks/${id}`, {
    method: 'PATCH',
    body: payload,
    csrfToken,
  });
}

export function deletePlannerTask(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/v1/planner/tasks/${id}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function fetchPlannerFocus(): Promise<PlannerFocusSummary> {
  return request<PlannerFocusSummary>('/api/v1/planner/focus');
}

export function logPlannerFocus(minutes: number, csrfToken: string): Promise<{ id: number; minutes: number; created_at: string }> {
  return request('/api/v1/planner/focus', {
    method: 'POST',
    body: { minutes },
    csrfToken,
  });
}

export function fetchServices(params?: {
  q?: string;
  group?: string;
  favorite?: boolean;
  tag?: string;
}): Promise<ServiceItem[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.group) qs.set('group', params.group);
  if (params?.favorite !== undefined) qs.set('favorite', String(params.favorite));
  if (params?.tag) qs.set('tag', params.tag);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return request<ServiceItem[]>(`/api/v1/services${suffix}`);
}

export function createService(payload: ServicePayload, csrfToken: string): Promise<ServiceItem> {
  return request<ServiceItem>('/api/v1/services', {
    method: 'POST',
    body: payload,
    csrfToken,
  });
}

export function updateService(
  id: number,
  payload: ServicePayload,
  csrfToken: string,
): Promise<ServiceItem> {
  return request<ServiceItem>(`/api/v1/services/${id}`, {
    method: 'PUT',
    body: payload,
    csrfToken,
  });
}

export function patchService(
  id: number,
  payload: ServicePatch,
  csrfToken: string,
): Promise<ServiceItem> {
  return request<ServiceItem>(`/api/v1/services/${id}`, {
    method: 'PATCH',
    body: payload,
    csrfToken,
  });
}

export function toggleServiceFavorite(id: number, csrfToken: string): Promise<ServiceItem> {
  return request<ServiceItem>(`/api/v1/services/${id}/favorite`, {
    method: 'PATCH',
    body: {},
    csrfToken,
  });
}

export function deleteService(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/v1/services/${id}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function probeServices(csrfToken: string): Promise<ServiceItem[]> {
  return request<ServiceItem[]>('/api/v1/services/probe', {
    method: 'POST',
    body: {},
    csrfToken,
  });
}

export function importServicesYaml(
  yamlContent: string,
  csrfToken: string,
): Promise<{ imported: number; skipped: number; groups: string[] }> {
  return request<{ imported: number; skipped: number; groups: string[] }>(
    '/api/v1/services/import-yaml',
    {
      method: 'POST',
      body: { yaml_content: yamlContent },
      csrfToken,
    },
  );
}

export function fetchAdapterTypes(): Promise<AdapterDescriptor[]> {
  return request<AdapterDescriptor[]>('/api/v1/integrations/types');
}

export function fetchIntegrations(): Promise<IntegrationConfig[]> {
  return request<IntegrationConfig[]>('/api/v1/integrations');
}

export function createIntegration(
  payload: IntegrationPayload,
  csrfToken: string,
): Promise<IntegrationConfig> {
  return request<IntegrationConfig>('/api/v1/integrations', {
    method: 'POST',
    body: payload,
    csrfToken,
  });
}

export function toggleIntegration(id: number, csrfToken: string): Promise<IntegrationConfig> {
  return request<IntegrationConfig>(`/api/v1/integrations/${id}/toggle`, {
    method: 'PATCH',
    body: {},
    csrfToken,
  });
}

export function patchIntegration(
  id: number,
  payload: IntegrationPatch,
  csrfToken: string,
): Promise<IntegrationConfig> {
  return request<IntegrationConfig>(`/api/v1/integrations/${id}`, {
    method: 'PATCH',
    body: payload,
    csrfToken,
  });
}

export function testIntegration(
  id: number,
  csrfToken: string,
  payload?: IntegrationPatch,
): Promise<{ id: number; name: string; status: string; message: string }> {
  return request<{ id: number; name: string; status: string; message: string }>(
    `/api/v1/integrations/${id}/test`,
    {
      method: 'POST',
      body: payload ?? {},
      csrfToken,
    },
  );
}

export function deleteIntegration(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/v1/integrations/${id}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function fetchWidgets(force = false): Promise<WidgetResult[]> {
  return request<WidgetResult[]>(`/api/v1/widgets${force ? '?force=true' : ''}`);
}

export function fetchVirtualizationOverview(): Promise<
  Array<{
    integration_id: number;
    name: string;
    status: string;
    error: string;
    nodes: Array<Record<string, unknown>>;
    guests: Array<Record<string, unknown>>;
  }>
> {
  return request('/api/v1/virtualization/overview');
}

export function controlProxmoxGuest(
  integrationId: number,
  node: string,
  guestType: string,
  vmid: number,
  action: 'start' | 'shutdown' | 'reboot',
  csrfToken: string,
): Promise<{ ok: boolean; action: string; target: string }> {
  return request(
    `/api/v1/virtualization/${integrationId}/guests/${encodeURIComponent(node)}/${encodeURIComponent(guestType)}/${vmid}/${action}`,
    { method: 'POST', body: {}, csrfToken },
  );
}

export function fetchStorageOverview(): Promise<{
  truenas: Array<{
    integration_id: number;
    name: string;
    status: string;
    error: string;
    pools: Array<Record<string, unknown>>;
  }>;
  pbs: Array<{
    integration_id: number;
    name: string;
    status: string;
    error: string;
    datastores: Array<Record<string, unknown>>;
  }>;
}> {
  return request('/api/v1/storage/overview');
}

export function fetchDockerOverview(): Promise<
  Array<{
    integration_id: number;
    name: string;
    status: string;
    error: string;
    endpoints: Array<{
      endpoint_id: number;
      name: string;
      containers: Array<Record<string, unknown>>;
    }>;
  }>
> {
  return request('/api/v1/docker/overview');
}

export function controlDockerContainer(
  integrationId: number,
  endpointId: number,
  containerId: string,
  action: 'start' | 'stop' | 'restart',
  csrfToken: string,
): Promise<{ ok: boolean; action: string; target: string }> {
  return request(
    `/api/v1/docker/${integrationId}/containers/${endpointId}/${encodeURIComponent(containerId)}/${action}`,
    { method: 'POST', body: {}, csrfToken },
  );
}

export interface TempSensor {
  id: string;
  label: string;
  temp_c: number;
  kind: string;
}

export interface MetricSample {
  timestamp: string;
  online: boolean;
  cpu_pct: number | null;
  mem_pct: number | null;
  mem_used_bytes: number | null;
  mem_total_bytes: number | null;
  disk_pct: number | null;
  disk_used_bytes: number | null;
  disk_total_bytes: number | null;
  temp_c: number | null;
  temp_sensors?: TempSensor[];
  net_rx_bps: number | null;
  net_tx_bps: number | null;
  uptime_seconds: number | null;
  load_1m: number | null;
  error: string;
}

export interface MonitorHost {
  id: number;
  name: string;
  source_type: 'local' | 'proxmox' | 'prometheus' | string;
  host_address: string;
  integration_id: number | null;
  node_name: string;
  prom_instance: string;
  enabled: boolean;
  cpu_alert_pct: number;
  mem_alert_pct: number;
  disk_alert_pct: number;
  latest: MetricSample | null;
  alerts: string[];
}

export function fetchMonitorHosts(): Promise<MonitorHost[]> {
  return request<MonitorHost[]>('/api/v1/monitor/hosts');
}

export function createMonitorHost(
  payload: {
    name: string;
    source_type: 'local' | 'proxmox' | 'prometheus';
    host_address: string;
    integration_id: number | null;
    node_name: string;
    prom_instance: string;
    cpu_alert_pct: number;
    mem_alert_pct: number;
    disk_alert_pct: number;
  },
  csrfToken: string,
): Promise<MonitorHost> {
  return request<MonitorHost>('/api/v1/monitor/hosts', {
    method: 'POST',
    body: payload,
    csrfToken,
  });
}

export function deleteMonitorHost(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/v1/monitor/hosts/${id}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function collectMetricsNow(csrfToken: string): Promise<{ collected: number }> {
  return request<{ collected: number }>('/api/v1/monitor/collect', {
    method: 'POST',
    body: {},
    csrfToken,
  });
}

export function fetchHostHistory(hostId: number, rangeSeconds: number): Promise<MetricSample[]> {
  return request<MetricSample[]>(
    `/api/v1/monitor/hosts/${hostId}/history?range_seconds=${rangeSeconds}`,
  );
}

export interface NetworkDevice {
  id: number;
  slug: string;
  name: string;
  ip_address: string;
  mac_address: string;
  device_type: string;
  parent_slug: string;
  links: string[];
  probe_port: number | null;
  is_gateway: boolean;
  is_planned: boolean;
  dns_server: string;
  notes: string;
  online: boolean | null;
  services: Array<{ name: string; url: string; status: string; planned: boolean }>;
}

export function fetchNetworkTopology(): Promise<{
  devices: NetworkDevice[];
  discovered_hosts: Array<{
    ip_address: string;
    services: Array<{ name: string; url: string; status: string; planned: boolean }>;
  }>;
}> {
  return request('/api/v1/network/topology');
}

export function createNetworkDevice(
  payload: {
    slug: string;
    name: string;
    ip_address: string;
    mac_address: string;
    device_type: string;
    parent_slug: string;
    links?: string[];
    probe_port: number | null;
    is_gateway: boolean;
    notes: string;
  },
  csrfToken: string,
): Promise<{ id: number; slug: string; name: string }> {
  return request('/api/v1/network/devices', { method: 'POST', body: payload, csrfToken });
}

export function deleteNetworkDevice(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request(`/api/v1/network/devices/${id}`, { method: 'DELETE', csrfToken });
}

export interface NetworkDevicePatch {
  name?: string;
  device_type?: string;
  ip_address?: string;
  mac_address?: string;
  parent_slug?: string;
  links?: string[];
  notes?: string;
}

export type NetworkDevicePatchResult = {
  id: number;
  slug: string;
  name: string;
  device_type: string;
  ip_address: string;
  mac_address: string;
  parent_slug: string;
  links: string[];
  notes: string;
};

export function patchNetworkDevice(
  id: number,
  payload: NetworkDevicePatch,
  csrfToken: string,
): Promise<NetworkDevicePatchResult> {
  return request(`/api/v1/network/devices/${id}`, { method: 'PATCH', body: payload, csrfToken });
}

export function importNetworkYaml(
  yamlContent: string,
  csrfToken: string,
): Promise<{ imported: number }> {
  return request('/api/v1/network/import-yaml', {
    method: 'POST',
    body: { yaml_content: yamlContent },
    csrfToken,
  });
}

export interface PowerNode {
  id: number;
  name: string;
  ip_address: string;
  mac_address: string;
  broadcast_ip: string;
  check_port: number;
  shutdown_method: string;
  integration_id: number | null;
  pve_node: string;
  online: boolean;
}

export interface PowerLog {
  id: number;
  node_name: string;
  action: string;
  actor: string;
  status: string;
  detail: string;
  created_at: string;
}

export function fetchPowerNodes(): Promise<{ nodes: PowerNode[]; history: PowerLog[] }> {
  return request('/api/v1/power/nodes');
}

export function createPowerNode(
  payload: {
    name: string;
    ip_address: string;
    mac_address: string;
    broadcast_ip: string;
    check_port: number;
    shutdown_method: 'none' | 'proxmox';
    integration_id: number | null;
    pve_node: string;
  },
  csrfToken: string,
): Promise<{ id: number; name: string }> {
  return request('/api/v1/power/nodes', { method: 'POST', body: payload, csrfToken });
}

export function deletePowerNode(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request(`/api/v1/power/nodes/${id}`, { method: 'DELETE', csrfToken });
}

export function wakePowerNode(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request(`/api/v1/power/nodes/${id}/wake`, { method: 'POST', body: {}, csrfToken });
}

export function executePowerAction(
  id: number,
  action: 'shutdown' | 'reboot',
  confirmName: string,
  csrfToken: string,
): Promise<{ ok: boolean }> {
  return request(`/api/v1/power/nodes/${id}/power`, {
    method: 'POST',
    body: { action, confirm_name: confirmName },
    csrfToken,
  });
}

export interface RunbookItem {
  id: number;
  slug: string;
  title: string;
  category: string;
  tags: string[];
  content: string;
  html: string;
  tasks_total: number;
  tasks_done: number;
  author: string;
  updated_at: string;
}

export function fetchRunbooks(q = ''): Promise<RunbookItem[]> {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  return request<RunbookItem[]>(`/api/v1/runbooks${qs}`);
}

export function createRunbook(
  payload: { title: string; category: string; tags: string[]; content: string },
  csrfToken: string,
): Promise<RunbookItem> {
  return request<RunbookItem>('/api/v1/runbooks', { method: 'POST', body: payload, csrfToken });
}

export function updateRunbook(
  slug: string,
  payload: { title: string; category: string; tags: string[]; content: string },
  csrfToken: string,
): Promise<RunbookItem> {
  return request<RunbookItem>(`/api/v1/runbooks/${encodeURIComponent(slug)}`, {
    method: 'PUT',
    body: payload,
    csrfToken,
  });
}

export function deleteRunbook(slug: string, csrfToken: string): Promise<{ ok: boolean }> {
  return request(`/api/v1/runbooks/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function fetchRunbookRevisions(
  slug: string,
): Promise<Array<{ id: number; edited_by: string; content: string; created_at: string }>> {
  return request(`/api/v1/runbooks/${encodeURIComponent(slug)}/revisions`);
}

export interface NotificationChannel {
  id: number;
  name: string;
  provider: 'gotify' | 'telegram' | 'web' | string;
  enabled: boolean;
  config: Record<string, unknown>;
  secret_keys_set: string[];
}

export interface NotificationEvent {
  id: number;
  channel_name: string;
  provider: string;
  severity: string;
  title: string;
  message: string;
  status: string;
  is_read: boolean;
  detail: string;
  created_at: string;
}

export function fetchNotificationChannels(): Promise<NotificationChannel[]> {
  return request('/api/v1/notifications/channels');
}

export function createNotificationChannel(
  payload: {
    name: string;
    provider: 'gotify' | 'telegram' | 'web';
    enabled: boolean;
    config: Record<string, unknown>;
    secrets: Record<string, string>;
  },
  csrfToken: string,
): Promise<NotificationChannel> {
  return request('/api/v1/notifications/channels', {
    method: 'POST',
    body: payload,
    csrfToken,
  });
}

export function toggleNotificationChannel(
  id: number,
  csrfToken: string,
): Promise<NotificationChannel> {
  return request(`/api/v1/notifications/channels/${id}/toggle`, {
    method: 'PATCH',
    body: {},
    csrfToken,
  });
}

export function deleteNotificationChannel(
  id: number,
  csrfToken: string,
): Promise<{ ok: boolean }> {
  return request(`/api/v1/notifications/channels/${id}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function dispatchNotification(
  payload: { title: string; message: string; severity: 'info' | 'warning' | 'critical' },
  csrfToken: string,
): Promise<{ dispatched: number }> {
  return request('/api/v1/notifications/dispatch', {
    method: 'POST',
    body: payload,
    csrfToken,
  });
}

export function fetchNotificationEvents(): Promise<NotificationEvent[]> {
  return request('/api/v1/notifications/events');
}

export function markNotificationRead(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request(`/api/v1/notifications/events/${id}/read`, {
    method: 'PATCH',
    body: {},
    csrfToken,
  });
}

export interface AutomationRule {
  id: number;
  name: string;
  slug: string;
  enabled: boolean;
  trigger_type: 'manual' | 'schedule' | 'webhook' | string;
  interval_minutes: number;
  action_type: 'probe_services' | 'collect_metrics' | 'send_notification' | 'wake_node' | string;
  action_config: Record<string, unknown>;
  runbook_slug: string;
  has_webhook_secret: boolean;
  last_run_at: string | null;
}

export interface AutomationExecution {
  id: number;
  rule_id: number;
  rule_name: string;
  trigger_source: string;
  actor: string;
  status: string;
  detail: string;
  executed_at: string;
}

export function fetchAutomationRules(): Promise<AutomationRule[]> {
  return request('/api/v1/automation/rules');
}

export function createAutomationRule(
  payload: {
    name: string;
    enabled: boolean;
    trigger_type: 'manual' | 'schedule' | 'webhook';
    interval_minutes: number;
    action_type: 'probe_services' | 'collect_metrics' | 'send_notification' | 'wake_node';
    action_config: Record<string, unknown>;
    runbook_slug: string;
    webhook_secret: string;
  },
  csrfToken: string,
): Promise<AutomationRule> {
  return request('/api/v1/automation/rules', { method: 'POST', body: payload, csrfToken });
}

export function toggleAutomationRule(id: number, csrfToken: string): Promise<AutomationRule> {
  return request(`/api/v1/automation/rules/${id}/toggle`, {
    method: 'PATCH',
    body: {},
    csrfToken,
  });
}

export function runAutomationRule(id: number, csrfToken: string): Promise<AutomationExecution> {
  return request(`/api/v1/automation/rules/${id}/run`, { method: 'POST', body: {}, csrfToken });
}

export function deleteAutomationRule(id: number, csrfToken: string): Promise<{ ok: boolean }> {
  return request(`/api/v1/automation/rules/${id}`, { method: 'DELETE', csrfToken });
}

export function fetchAutomationExecutions(): Promise<AutomationExecution[]> {
  return request('/api/v1/automation/executions');
}

export interface AdminUser {
  id: number;
  username: string;
  role: string;
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface AuditLogItem {
  id: number;
  actor: string;
  action: string;
  target: string;
  status: string;
  detail: string;
  created_at: string;
}

export function fetchAdminUsers(): Promise<AdminUser[]> {
  return request('/api/v1/admin/users');
}

export function createAdminUser(
  payload: { username: string; password: string; role: string },
  csrfToken: string,
): Promise<AdminUser> {
  return request('/api/v1/admin/users', { method: 'POST', body: payload, csrfToken });
}

export function updateAdminUser(
  id: number,
  payload: { role?: string; is_active?: boolean; password?: string },
  csrfToken: string,
): Promise<AdminUser> {
  return request(`/api/v1/admin/users/${id}`, { method: 'PATCH', body: payload, csrfToken });
}

export function fetchAuditLogs(): Promise<AuditLogItem[]> {
  return request('/api/v1/audit-logs?limit=100');
}

export function fetchBackups(): Promise<Array<{ filename: string; size_bytes: number }>> {
  return request('/api/v1/admin/backups');
}

export function exportBackup(csrfToken: string): Promise<{ filename: string }> {
  return request('/api/v1/admin/backups/export', { method: 'POST', body: {}, csrfToken });
}

export function restoreBackup(
  filename: string,
  csrfToken: string,
): Promise<{ restored: Record<string, number>; pre_restore_backup: string }> {
  return request('/api/v1/admin/backups/restore', {
    method: 'POST',
    body: { filename },
    csrfToken,
  });
}

export function uploadBackup(file: File, csrfToken: string): Promise<{ filename: string }> {
  const formData = new FormData();
  formData.append('file', file);
  return requestMultipart<{ filename: string }>('/api/v1/admin/backups/upload', formData, csrfToken);
}

export function downloadBackupUrl(filename: string): string {
  return `/api/v1/admin/backups/${encodeURIComponent(filename)}/download`;
}

export function fetchDiagnostics(): Promise<{
  version: string;
  environment: string;
  database_backend: string;
  registered_adapters: string[];
  counts: Record<string, number>;
}> {
  return request('/api/v1/admin/diagnostics');
}

export function askAssistant(
  question: string,
  csrfToken: string,
): Promise<{ answer: string; sources: string[]; privileged_actions_blocked: boolean }> {
  return request('/api/v1/assistant/ask', {
    method: 'POST',
    body: { question },
    csrfToken,
  });
}
