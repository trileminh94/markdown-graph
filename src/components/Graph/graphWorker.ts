/**
 * Web Worker: runs D3 force simulation off the main thread.
 * Receives graph data, posts back node positions on each tick.
 */
import * as d3Force from 'd3-force';

interface WorkerNode extends d3Force.SimulationNodeDatum {
  id: string;
  radius: number;
  pinned?: boolean;
  fx?: number | null;
  fy?: number | null;
}

interface WorkerEdge extends d3Force.SimulationLinkDatum<WorkerNode> {
  source: string;
  target: string;
}

interface InitMessage {
  type: 'init';
  nodes: Array<{ id: string; radius: number }>;
  edges: Array<{ source: string; target: string }>;
  width: number;
  height: number;
}

interface PinMessage {
  type: 'pin';
  id: string;
  x: number;
  y: number;
}

interface UnpinMessage {
  type: 'unpin';
  id: string;
}

interface UnpinAllMessage {
  type: 'unpin-all';
}

type InMessage = InitMessage | PinMessage | UnpinMessage | UnpinAllMessage;

let simulation: d3Force.Simulation<WorkerNode, WorkerEdge> | null = null;
let nodes: WorkerNode[] = [];

self.onmessage = (e: MessageEvent<InMessage>) => {
  const msg = e.data;

  if (msg.type === 'init') {
    if (simulation) simulation.stop();

    nodes = msg.nodes.map((n) => ({
      id: n.id,
      radius: n.radius,
      x: Math.random() * msg.width,
      y: Math.random() * msg.height,
    }));

    const links: WorkerEdge[] = msg.edges.map((e) => ({
      source: e.source,
      target: e.target,
    }));

    simulation = d3Force
      .forceSimulation<WorkerNode, WorkerEdge>(nodes)
      .force('link', d3Force.forceLink<WorkerNode, WorkerEdge>(links).id((d) => d.id).distance(80).strength(0.5))
      .force('charge', d3Force.forceManyBody().strength(-120))
      .force('center', d3Force.forceCenter(msg.width / 2, msg.height / 2))
      .force('collision', d3Force.forceCollide<WorkerNode>().radius((d) => d.radius + 4))
      .alphaDecay(0.02)
      .on('tick', () => {
        self.postMessage({
          type: 'tick',
          positions: nodes.map((n) => ({ id: n.id, x: n.x ?? 0, y: n.y ?? 0 })),
        });
      })
      .on('end', () => {
        self.postMessage({ type: 'end' });
      });
    return;
  }

  if (msg.type === 'pin') {
    const node = nodes.find((n) => n.id === msg.id);
    if (node) {
      node.fx = msg.x;
      node.fy = msg.y;
      simulation?.alphaTarget(0.3).restart();
    }
    return;
  }

  if (msg.type === 'unpin') {
    const node = nodes.find((n) => n.id === msg.id);
    if (node) {
      node.fx = null;
      node.fy = null;
      simulation?.alphaTarget(0).restart();
    }
    return;
  }

  if (msg.type === 'unpin-all') {
    nodes.forEach((n) => { n.fx = null; n.fy = null; });
    simulation?.alphaTarget(0).restart();
    return;
  }
};
