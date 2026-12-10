export interface HealthResponse {
  status: string;
  database: string;
  version: string;
}

export interface SystemInfoResponse {
  name: string;
  version: string;
  timezone: string;
  database_backend: string;
  setup_required: boolean;
}

export interface UserProfile {
  id: number;
  username: string;
  role: 'owner' | 'admin' | 'operator' | 'viewer' | string;
  csrf_token: string;
}

export interface SetupPayload {
  setup_token: string;
  username: string;
  password: string;
  timezone: string;
  language: string;
  first_time_user?: boolean;
  restore_backup_filename?: string | null;
  tutorial_enabled?: boolean;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface AppSettings {
  timezone: string;
  language: 'en' | 'id' | string;
  theme: 'dark' | 'light' | string;
  accent_color: string;
  weather_enabled: boolean;
  weather_provider: string;
  weather_location: string;
  weather_lat: number | null;
  weather_lon: number | null;
  show_weather_widget: boolean;
  show_notes_widget: boolean;
  show_shortcuts_widget: boolean;
  tutorial_enabled: boolean;
}

export type BackgroundSourceType = 'upload' | 'url' | 'preset';

export interface BackgroundAsset {
  id: number;
  filename: string;
  url_path: string;
  source_type: BackgroundSourceType;
  original_url: string;
  created_at: string;
}

export interface DashboardPreferences {
  background_type: 'image' | 'gradient' | 'solid';
  background_url: string;
  preset_id: string;
  blur_px: number;
  dim_opacity: number;
  card_opacity: number;
  tile_opacity: number;
  recent_backgrounds: BackgroundAsset[];
  layout: Record<string, unknown>;
}

export interface DashboardPreferencesPayload {
  background_type?: 'image' | 'gradient' | 'solid';
  background_url?: string;
  preset_id?: string;
  blur_px?: number;
  dim_opacity?: number;
  card_opacity?: number;
  tile_opacity?: number;
  layout?: Record<string, unknown>;
}

export type ShortcutIconType = 'lucide' | 'favicon' | 'upload' | 'letter';

export interface LauncherShortcut {
  id: number;
  user_id: number;
  title: string;
  url: string;
  ip_address: string;
  category: string;
  icon_type: ShortcutIconType;
  icon_value: string;
  is_favorite: boolean;
  sort_order: number;
  open_in_new_tab: boolean;
}

export interface LauncherShortcutPayload {
  title: string;
  url: string;
  ip_address?: string;
  category?: string;
  icon_type?: ShortcutIconType;
  icon_value?: string;
  is_favorite?: boolean;
  sort_order?: number;
  open_in_new_tab?: boolean;
}

export type LauncherShortcutPatch = Partial<LauncherShortcutPayload>;

export interface WeatherOut {
  enabled: boolean;
  status: 'ok' | 'disabled' | 'unconfigured' | 'error' | string;
  provider: string;
  location: string;
  temperature_c: number | null;
  weather_code: number | null;
  condition: string;
}

export interface QuickNote {
  id: number;
  author: string;
  content: string;
  created_at: string;
}

export interface DashboardOverview {
  services_total: number;
  services_online: number;
  hosts_total: number;
  hosts_online: number;
  notes_count: number;
  users_count: number;
  audit_events_count: number;
}

export interface ServiceItem {
  id: number;
  name: string;
  description: string;
  url: string;
  ip_address: string;
  group_name: string;
  icon: string;
  tags: string[];
  is_favorite: boolean;
  is_planned: boolean;
  probe_kind: 'none' | 'http' | 'tcp' | string;
  probe_target: string;
  verify_ssl: boolean;
  metadata: Record<string, string>;
  last_status: 'unknown' | 'up' | 'down' | string;
  last_latency_ms: number | null;
  last_checked_at: string | null;
}

export interface ServicePayload {
  name: string;
  description: string;
  url: string;
  ip_address?: string;
  group_name: string;
  icon?: string;
  tags: string[];
  is_favorite: boolean;
  is_planned: boolean;
  probe_kind: 'none' | 'http' | 'tcp';
  probe_target?: string;
  verify_ssl: boolean;
  metadata?: Record<string, string>;
}

export type ServicePatch = Partial<ServicePayload>;

export interface AdapterDescriptor {
  adapter_type: string;
  display_name: string;
  category: string;
  capabilities: string[];
  config_fields: string[];
  secret_fields: string[];
}

export interface IntegrationConfig {
  id: number;
  name: string;
  adapter_type: string;
  enabled: boolean;
  base_url: string;
  verify_ssl: boolean;
  timeout_seconds: number;
  cache_ttl_seconds: number;
  poll_interval_sec: number;
  config: Record<string, unknown>;
  secret_keys_set: string[];
  last_health_status: string;
  last_health_message: string;
  last_checked_at: string | null;
}

export interface IntegrationPayload {
  name: string;
  adapter_type: string;
  enabled: boolean;
  base_url: string;
  verify_ssl: boolean;
  timeout_seconds: number;
  cache_ttl_seconds: number;
  config: Record<string, unknown>;
  secrets: Record<string, string | null>;
  poll_interval_sec?: number;
}

export interface IntegrationPatch {
  name?: string;
  adapter_type?: string;
  type?: string;
  base_url?: string;
  verify_ssl?: boolean;
  poll_interval_sec?: number;
  timeout_seconds?: number;
  cache_ttl_seconds?: number;
  enabled?: boolean;
  config?: Record<string, unknown>;
  secrets?: Record<string, string | null>;
  username?: string | null;
  password?: string | null;
  api_token?: string | null;
  api_key?: string | null;
}

export interface WidgetMetric {
  label: string;
  value: string;
}

export interface WidgetResult {
  integration_id: number;
  name: string;
  adapter_type: string;
  status: string;
  error: string;
  metrics: WidgetMetric[];
  cached: boolean;
}
