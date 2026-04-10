import { useEffect, useRef, useCallback, useState } from 'react';
import { zoom, ZoomBehavior } from 'd3-zoom';
import { select, Selection } from 'd3-selection';
import { drag } from 'd3-drag';
import { useVaultStore } from '../../stores/vaultStore';
import { useGraphStore } from '../../stores/graphStore';
import type { GraphNode, GraphEdge } from '../../lib/ipc';
import './GraphView.css';

interface NodePosition {
  id: string;
  x: number;
  y: number;
}

const TAG_COLORS = [
  '#8aadf4', '#a6da95', '#f5a97f', '#ee99a0',
  '#c6a0f6', '#91d7e3', '#f0c6c6', '#eed49f',
];

function tagColor(tag: string): string {
  let hash = 0;
  for (const ch of tag) hash = (hash * 31 + ch.charCodeAt(0)) & 0xffff;
  return TAG_COLORS[hash % TAG_COLORS.length];
}

export default function GraphView() {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const positionsRef = useRef<Map<string, NodePosition>>(new Map());
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const { graphData } = useVaultStore();
  const { setActiveFile } = useVaultStore();
  const { filters, pinnedNodes, localNodeId, pinNode, unpinNode, unpinAll, setLocalNode } = useGraphStore();

  // Derived graph data after applying filters
  const { filteredNodes, filteredEdges, connectedIds } = useMemo(graphData, filters, localNodeId);

  const renderGraph = useCallback(() => {
    const svg = svgRef.current;
    const g = gRef.current;
    if (!svg || !g) return;

    const positions = positionsRef.current;
    const gSel = select(g);

    // Update edges
    const edgeSel = gSel.selectAll<SVGLineElement, GraphEdge>('line.edge')
      .data(filteredEdges, (d) => `${d.source}-${d.target}`);

    edgeSel.enter()
      .append('line')
      .attr('class', 'edge')
      .merge(edgeSel)
      .attr('x1', (d) => positions.get(d.source)?.x ?? 0)
      .attr('y1', (d) => positions.get(d.source)?.y ?? 0)
      .attr('x2', (d) => positions.get(d.target)?.x ?? 0)
      .attr('y2', (d) => positions.get(d.target)?.y ?? 0)
      .classed('dimmed', (d) => hoveredId !== null && d3Id(d.source) !== hoveredId && d3Id(d.target) !== hoveredId);

    edgeSel.exit().remove();

    // Update nodes
    const nodeSel = gSel.selectAll<SVGGElement, GraphNode>('g.node')
      .data(filteredNodes, (d) => d.id);

    const nodeEnter = nodeSel.enter()
      .append('g')
      .attr('class', 'node')
      .call(
        drag<SVGGElement, GraphNode>()
          .on('start', function (_event, d) {
            pinNode(d.id);
          })
          .on('drag', function (event, d) {
            workerRef.current?.postMessage({ type: 'pin', id: d.id, x: event.x, y: event.y });
          })
          .on('end', function (_event, _d) {
            // Keep pinned on drag end
          })
      )
      .on('click', (_event, d) => {
        setActiveFile(d.path);
        setLocalNode(d.id);
      })
      .on('dblclick', (_event, d) => {
        unpinNode(d.id);
        workerRef.current?.postMessage({ type: 'unpin', id: d.id });
      })
      .on('mouseenter', (_event, d) => setHoveredId(d.id))
      .on('mouseleave', () => setHoveredId(null));

    nodeEnter.append('circle');
    nodeEnter.append('text');

    const nodeUpdate = nodeEnter.merge(nodeSel);

    nodeUpdate.select('circle')
      .attr('r', (d) => nodeRadius(d))
      .attr('fill', (d) => d.tags[0] ? tagColor(d.tags[0]) : '#8aadf4')
      .classed('pinned', (d) => pinnedNodes.has(d.id))
      .classed('dimmed', (d) => hoveredId !== null && d.id !== hoveredId && !connectedIds.has(d.id));

    nodeUpdate.select('text')
      .text((d) => d.title)
      .attr('dy', (d) => nodeRadius(d) + 12)
      .classed('dimmed', (d) => hoveredId !== null && d.id !== hoveredId && !connectedIds.has(d.id));

    nodeUpdate
      .attr('transform', (d) => {
        const pos = positions.get(d.id);
        return pos ? `translate(${pos.x},${pos.y})` : 'translate(0,0)';
      });

    nodeSel.exit().remove();
  }, [filteredNodes, filteredEdges, hoveredId, pinnedNodes, connectedIds, pinNode, unpinNode, setActiveFile, setLocalNode]);

  // Initialize Web Worker and D3 zoom
  useEffect(() => {
    const svg = svgRef.current;
    const g = gRef.current;
    if (!svg || !g) return;

    // Set up zoom
    const svgSel = select(svg) as Selection<SVGSVGElement, unknown, null, undefined>;
    const zoomBehavior: ZoomBehavior<SVGSVGElement, unknown> = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 5])
      .on('zoom', (event) => {
        select(g).attr('transform', event.transform.toString());
      });
    svgSel.call(zoomBehavior);

    // Double-click background to unpin all
    svgSel.on('dblclick.zoom', null); // remove d3 zoom dblclick
    svgSel.on('dblclick', () => {
      unpinAll();
      workerRef.current?.postMessage({ type: 'unpin-all' });
    });

    return () => {
      svgSel.on('zoom', null).on('dblclick', null);
    };
  }, [unpinAll]);

  // Create/restart worker when graph data changes
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || filteredNodes.length === 0) return;

    workerRef.current?.terminate();
    const worker = new Worker(new URL('./graphWorker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    const { width, height } = svg.getBoundingClientRect();

    worker.onmessage = (e) => {
      if (e.data.type === 'tick') {
        for (const pos of e.data.positions) {
          positionsRef.current.set(pos.id, pos);
        }
        renderGraph();
      }
    };

    worker.postMessage({
      type: 'init',
      nodes: filteredNodes.map((n) => ({ id: n.id, radius: nodeRadius(n) })),
      edges: filteredEdges,
      width,
      height,
    });

    return () => worker.terminate();
  }, [filteredNodes, filteredEdges, renderGraph]);

  // Re-render when hover/pinned state changes
  useEffect(() => {
    renderGraph();
  }, [hoveredId, pinnedNodes, renderGraph]);

  const { filters: f, setTagFilter, toggleOrphans, setLocalDepth } = useGraphStore();
  const allTags = useVaultStore((s) => s.tags);

  return (
    <div className="graph-view">
      <svg ref={svgRef} className="graph-svg">
        <g ref={gRef} />
      </svg>

      <div className="graph-controls">
        <div className="control-group">
          <label>Show orphans</label>
          <input
            type="checkbox"
            checked={f.showOrphans}
            onChange={toggleOrphans}
          />
        </div>
        <div className="control-group">
          <label>Depth</label>
          <select
            value={f.localDepth}
            onChange={(e) => setLocalDepth(Number(e.target.value))}
          >
            <option value={0}>Global</option>
            <option value={1}>1 hop</option>
            <option value={2}>2 hops</option>
            <option value={3}>3 hops</option>
          </select>
        </div>
        {allTags.length > 0 && (
          <div className="control-group">
            <label>Tags</label>
            <select
              multiple
              value={f.selectedTags}
              onChange={(e) => {
                const selected = Array.from(e.target.selectedOptions, (o) => o.value);
                setTagFilter(selected);
              }}
              size={Math.min(allTags.length, 5)}
            >
              {allTags.map((t) => (
                <option key={t.tag} value={t.tag}>
                  #{t.tag} ({t.count})
                </option>
              ))}
            </select>
          </div>
        )}
        {localNodeId && (
          <button className="clear-local" onClick={() => setLocalNode(null)}>
            Clear local graph
          </button>
        )}
      </div>

      <div className="graph-stats">
        {filteredNodes.length} nodes · {filteredEdges.length} edges
      </div>
    </div>
  );
}

function nodeRadius(n: GraphNode): number {
  return Math.max(6, Math.min(20, 6 + n.link_count * 1.5));
}

function d3Id(id: string | { id: string }): string {
  return typeof id === 'string' ? id : id.id;
}

/** Apply filters and compute local graph neighborhood */
function useMemo(
  graphData: { nodes: GraphNode[]; edges: GraphEdge[] } | null,
  filters: { selectedTags: string[]; showOrphans: boolean; localDepth: number },
  localNodeId: string | null
) {
  if (!graphData) return { filteredNodes: [], filteredEdges: [], connectedIds: new Set<string>() };

  let nodes = graphData.nodes;
  let edges = graphData.edges;

  // Tag filter
  if (filters.selectedTags.length > 0) {
    const tagged = new Set(
      nodes.filter((n) => n.tags.some((t) => filters.selectedTags.includes(t))).map((n) => n.id)
    );
    nodes = nodes.filter((n) => tagged.has(n.id));
    edges = edges.filter((e) => tagged.has(d3Id(e.source)) && tagged.has(d3Id(e.target)));
  }

  // Local graph filter
  if (localNodeId && filters.localDepth > 0) {
    const inNeighborhood = new Set<string>([localNodeId]);
    for (let hop = 0; hop < filters.localDepth; hop++) {
      const frontier = new Set<string>();
      for (const e of edges) {
        const src = d3Id(e.source);
        const tgt = d3Id(e.target);
        if (inNeighborhood.has(src)) frontier.add(tgt);
        if (inNeighborhood.has(tgt)) frontier.add(src);
      }
      frontier.forEach((id) => inNeighborhood.add(id));
    }
    nodes = nodes.filter((n) => inNeighborhood.has(n.id));
    edges = edges.filter((e) => inNeighborhood.has(d3Id(e.source)) && inNeighborhood.has(d3Id(e.target)));
  }

  // Orphan filter
  if (!filters.showOrphans) {
    const connected = new Set<string>();
    edges.forEach((e) => { connected.add(d3Id(e.source)); connected.add(d3Id(e.target)); });
    nodes = nodes.filter((n) => connected.has(n.id));
  }

  // Compute ids connected to hovered node (used by renderGraph for dimming)
  const connectedIds = new Set<string>();

  return { filteredNodes: nodes, filteredEdges: edges, connectedIds };
}
