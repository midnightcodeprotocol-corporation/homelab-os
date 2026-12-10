import { useEffect, useMemo, useRef, useState } from 'react';
import dagre from 'dagre';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useNodesInitialized,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { NetworkDevice } from '../services/api';
import type { TopologyPrefs } from '../presets/schema';

const NODE_WIDTH = 212;
const NODE_HEIGHT = 76;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

function FitViewOnReady({ layoutKey }: { layoutKey: string }) {
  const nodesInitialized = useNodesInitialized();
  const { fitView } = useReactFlow();
  const fitViewRef = useRef(fitView);

  useEffect(() => {
    fitViewRef.current = fitView;
  }, [fitView]);

  useEffect(() => {
    if (!nodesInitialized) return;
    let cancelled = false;
    const fit = () => {
      if (cancelled) return;
      void fitViewRef.current({ padding: 0.12, maxZoom: 1.1, duration: 0 });
    };
    // Node dimensions can settle after the first frame, so retry briefly.
    const frame = window.requestAnimationFrame(fit);
    const firstPass = window.setTimeout(fit, 120);
    const secondPass = window.setTimeout(fit, 400);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(firstPass);
      window.clearTimeout(secondPass);
    };
  }, [layoutKey, nodesInitialized]);

  return null;
}

function layoutTopology(
  devices: NetworkDevice[],
  prefs: TopologyPrefs,
  reduceMotion: boolean,
  selectable: boolean,
): { nodes: Node[]; edges: Edge[] } {
  const graph = new dagre.graphlib.Graph();
  const direction = prefs.diagramStyle === 'flow-canvas' ? 'LR' : 'TB';
  const spacing =
    prefs.diagramStyle === 'clean-tree'
      ? { nodesep: 34, ranksep: 54 }
      : prefs.diagramStyle === 'flow-canvas'
        ? { nodesep: 54, ranksep: 92 }
        : { nodesep: 48, ranksep: 78 };
  graph.setGraph({ rankdir: direction, ...spacing, marginx: 32, marginy: 32 });
  graph.setDefaultEdgeLabel(() => ({}));
  const knownSlugs = new Set(devices.map((device) => device.slug));
  for (const device of devices) graph.setNode(device.slug, { width: NODE_WIDTH, height: NODE_HEIGHT });

  const edges: Edge[] = [];
  for (const device of devices) {
    const targets = new Set(device.links ?? []);
    if (device.parent_slug) targets.add(device.parent_slug);
    for (const target of targets) {
      if (!target || !knownSlugs.has(target) || target === device.slug) continue;
      graph.setEdge(target, device.slug);
      edges.push({
        id: `${target}->${device.slug}`,
        source: target,
        target: device.slug,
        type:
          prefs.diagramStyle === 'clean-tree'
            ? 'step'
            : prefs.diagramStyle === 'service-mesh' || prefs.diagramStyle === 'flow-canvas'
              ? 'smoothstep'
              : 'default',
        animated: !reduceMotion && prefs.skin === 'neon' && device.online === true,
        style: {
          stroke: prefs.skin === 'neon' ? 'var(--color-accent)' : 'var(--color-border)',
          strokeWidth: prefs.skin === 'neon' ? 2 : 1.5,
        },
      });
    }
  }
  dagre.layout(graph);

  const nodes: Node[] = devices.map((device) => {
    const point = graph.node(device.slug) ?? { x: 0, y: 0 };
    const status = device.is_planned
      ? 'var(--color-status-info)'
      : device.online === true
        ? 'var(--color-status-online)'
        : device.online === false
          ? 'var(--color-status-critical)'
          : 'var(--color-muted)';
    return {
      id: device.slug,
      position: { x: point.x - NODE_WIDTH / 2, y: point.y - NODE_HEIGHT / 2 },
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      data: {
        label: (
          <div className={`topology-node${prefs.skin === 'neon' ? ' topology-node--neon' : ''}`} style={{ '--node-status': status } as React.CSSProperties}>
            <span className="topology-node__status" aria-hidden="true" />
            <span className="topology-node__body">
              <strong>{device.name}</strong>
              <small>{device.ip_address || device.device_type}</small>
            </span>
            {device.services.length > 0 && <span className="topology-node__count">{device.services.length}</span>}
          </div>
        ),
      },
      style: { width: NODE_WIDTH, height: NODE_HEIGHT, border: 0, padding: 0, background: 'transparent', cursor: selectable ? 'pointer' : undefined },
      draggable: false,
      selectable,
      connectable: false,
    };
  });

  if (prefs.diagramStyle === 'radial' && nodes.length > 1) {
    const root = devices.find((device) => !device.parent_slug || !knownSlugs.has(device.parent_slug));
    if (root) {
      const center = nodes.find((node) => node.id === root.slug);
      const satellites = nodes.filter((node) => node.id !== root.slug);
      if (center) center.position = { x: 430, y: 300 };
      const radius = Math.max(190, satellites.length * 30);
      satellites.forEach((node, index) => {
        const angle = (Math.PI * 2 * index) / satellites.length - Math.PI / 2;
        node.position = { x: 430 + Math.cos(angle) * radius, y: 300 + Math.sin(angle) * radius };
      });
    }
  }

  // The viewer only draws configured parent relationships; the service-mesh
  // style changes presentation without fabricating network links.
  return { nodes, edges };
}

const STYLE_LABELS: Record<TopologyPrefs['diagramStyle'], string> = {
  'top-down': 'Top-down',
  'flow-canvas': 'Flow canvas',
  radial: 'Radial',
  'clean-tree': 'Clean tree',
  'service-mesh': 'Service mesh',
};

export function TopologyViewer({
  devices,
  prefs,
  motionEnabled = true,
  onSelectDevice,
}: {
  devices: NetworkDevice[];
  prefs: TopologyPrefs;
  motionEnabled?: boolean;
  onSelectDevice?: (slug: string) => void;
}) {
  const reduceMotion = usePrefersReducedMotion();
  const allowMotion = motionEnabled && !reduceMotion;
  const { nodes, edges } = useMemo(
    () => layoutTopology(devices, prefs, !allowMotion, Boolean(onSelectDevice)),
    [devices, prefs, allowMotion, onSelectDevice],
  );
  if (!devices.length) return null;

  const geometryKey = nodes
    .map((node) => `${node.id}@${Math.round(node.position.x)},${Math.round(node.position.y)}`)
    .join('|');
  const accessibleLabel = `Network topology: ${devices.length} devices, ${STYLE_LABELS[prefs.diagramStyle]} layout${prefs.skin === 'neon' ? ', Neon skin' : ''}`;
  return (
    <section className="space-y-3" aria-label={accessibleLabel}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted" aria-live="polite">
        <span>{STYLE_LABELS[prefs.diagramStyle]} layout</span>
        <span aria-hidden="true">·</span>
        <span>{devices.length} devices</span>
        {prefs.skin === 'neon' && <span className="topology-neon-label">Neon</span>}
      </div>
      <div className={`topology-canvas${prefs.skin === 'neon' ? ' topology-canvas--neon' : ''}`} role="region" aria-label={`${accessibleLabel}, interactive canvas`}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          fitView
          fitViewOptions={{ padding: '10%', maxZoom: 1.1 }}
          minZoom={0.2}
          maxZoom={1.5}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={Boolean(onSelectDevice)}
          onNodeClick={onSelectDevice ? (_event, node) => onSelectDevice(node.id) : undefined}
        >
          <FitViewOnReady layoutKey={`${prefs.diagramStyle}:${prefs.skin}:${geometryKey}`} />
          <Background variant={prefs.diagramStyle === 'service-mesh' ? BackgroundVariant.Lines : BackgroundVariant.Dots} gap={24} size={1} />
          {devices.length > 8 && (
            <MiniMap
              pannable
              zoomable
              style={{ width: 128, height: 96 }}
              nodeColor={() => prefs.skin === 'neon' ? 'var(--color-accent)' : 'var(--color-muted)'}
            />
          )}
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <p className="sr-only" aria-live="polite">
        {accessibleLabel}. Links show configured parent and additional device relationships only.
      </p>
    </section>
  );
}
