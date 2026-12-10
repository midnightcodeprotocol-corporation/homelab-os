import { useState } from 'react';
import { Network } from 'lucide-react';
import { saveLauncherPreferences, useLauncherPrefs } from '../stores/viewMode';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

const LAYOUTS = [
  { id: 'top-down', label: 'Top-down', description: 'Hierarchical map flowing from gateway to devices.' },
  { id: 'flow-canvas', label: 'Flow canvas', description: 'Left-to-right flow for wide screens.' },
  { id: 'radial', label: 'Radial', description: 'Place the root device at the center.' },
  { id: 'clean-tree', label: 'Clean tree', description: 'A restrained parent-child hierarchy.' },
  { id: 'service-mesh', label: 'Service mesh', description: 'Emphasize configured links with a technical canvas.' },
] as const;

export function TopologySettingsCard({ csrfToken }: { csrfToken: string }) {
  const { topologyPrefs, updateTopologyPrefs } = useLauncherPrefs();
  const [message, setMessage] = useState<string | null>(null);

  async function update(patch: Partial<typeof topologyPrefs>) {
    updateTopologyPrefs(patch);
    if (!csrfToken) {
      setMessage('Topology display preference saved on this device.');
      return;
    }
    try {
      await saveLauncherPreferences(csrfToken);
      setMessage('Topology display preference saved.');
    } catch {
      setMessage('Topology display preference saved locally; sync is unavailable.');
    }
  }

  return (
    <Card
      title="Topology Viewer"
      subtitle="Choose how the existing network inventory is presented. This does not probe or change network devices."
      action={<Network className="h-4 w-4 text-accent" aria-hidden="true" />}
    >
      <div className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Diagram layout</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {LAYOUTS.map((layout) => (
              <label key={layout.id} className="tactile-card flex cursor-pointer items-start gap-3 rounded-xl p-3">
                <input
                  type="radio"
                  name="topology-layout"
                  value={layout.id}
                  checked={topologyPrefs.diagramStyle === layout.id}
                  onChange={() => void update({ diagramStyle: layout.id })}
                  className="mt-0.5 accent-[var(--color-accent)]"
                />
                <span>
                  <span className="block text-sm font-medium text-text">{layout.label}</span>
                  <span className="mt-0.5 block text-xs text-muted">{layout.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Viewer skin</legend>
          <div className="flex flex-wrap gap-2">
            {(['standard', 'neon'] as const).map((skin) => (
              <Button
                key={skin}
                type="button"
                variant={topologyPrefs.skin === skin ? 'primary' : 'secondary'}
                aria-pressed={topologyPrefs.skin === skin}
                onClick={() => void update({ skin })}
              >
                {skin === 'standard' ? 'Standard' : 'Neon'}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted">Neon adds accent-lit links and nodes; it does not imply additional device connectivity.</p>
        </fieldset>
        {message && <p role="status" aria-live="polite" className="status-banner-ok rounded-lg px-3 py-2 text-xs">{message}</p>}
      </div>
    </Card>
  );
}
