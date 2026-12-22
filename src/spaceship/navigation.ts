import type { NavGraph, PxPoint } from './blueprintTypes';

/**
 * Pure pathfinding over the nav graph and crew station assignment (issue #11). No Phaser here.
 * Positions are pixels relative to the ship pivot, like `NavGraph`.
 */

/** Largest distance in pixels between a position and the nav node it is snapped to. */
const SNAP_PX = 1;

/** Index of the nav node at (or within `maxDistPx` of) a position, or undefined. */
export function nearestNavIndex(
  nav: NavGraph,
  p: PxPoint,
  maxDistPx: number = SNAP_PX,
): number | undefined {
  let best: number | undefined;
  let bestDist = maxDistPx;
  nav.nodes.forEach((node, i) => {
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d <= bestDist) {
      best = i;
      bestDist = d;
    }
  });
  return best;
}

/** Neighbour lists of the nav graph, indexed like `nav.nodes`. */
export function navAdjacency(nav: NavGraph): number[][] {
  const adjacency = nav.nodes.map(() => [] as number[]);
  for (const [a, b] of nav.links) {
    adjacency[a]?.push(b);
    adjacency[b]?.push(a);
  }
  return adjacency;
}

export interface NavSearch {
  /** Steps from the start node, `Infinity` when unreachable. */
  dist: number[];
  /** Previous node on the shortest path, -1 for the start and unreachable nodes. */
  parent: number[];
}

/** Breadth-first search from one node over the whole graph. */
export function searchFrom(adjacency: readonly (readonly number[])[], from: number): NavSearch {
  const dist = adjacency.map(() => Infinity);
  const parent = adjacency.map(() => -1);
  dist[from] = 0;
  const queue = [from];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current === undefined) break;
    const next = (dist[current] ?? Infinity) + 1;
    for (const neighbour of adjacency[current] ?? []) {
      if (Number.isFinite(dist[neighbour] ?? Infinity)) continue;
      dist[neighbour] = next;
      parent[neighbour] = current;
      queue.push(neighbour);
    }
  }
  return { dist, parent };
}

/** Route from the search start to `to` as pixel positions, both ends included. */
export function routeTo(nav: NavGraph, search: NavSearch, to: number): PxPoint[] {
  const route: PxPoint[] = [];
  for (let i = to; i >= 0; i = search.parent[i] ?? -1) {
    const node = nav.nodes[i];
    if (!node) break;
    route.push({ x: node.x, y: node.y });
  }
  return route.reverse();
}

export interface StationAssignment {
  /** Index into the `starts` list. */
  crew: number;
  /** Index into the `stations` list. */
  station: number;
  /** Walk route from the crew start to the station, both ends included. */
  route: PxPoint[];
}

/**
 * Gives every station to the closest free crew member (by walking distance). The closest
 * (crew, station) pair is assigned first, then the next closest of the remaining ones, and so
 * on. Crew without a reachable free station and stations nobody can reach stay unassigned.
 */
export function assignStations(
  nav: NavGraph,
  starts: readonly PxPoint[],
  stations: readonly PxPoint[],
): StationAssignment[] {
  const adjacency = navAdjacency(nav);
  const stationNodes = stations.map((station) => nearestNavIndex(nav, station));

  interface Candidate {
    crew: number;
    station: number;
    dist: number;
    search: NavSearch;
  }
  const candidates: Candidate[] = [];
  starts.forEach((start, crew) => {
    const from = nearestNavIndex(nav, start);
    if (from === undefined) return;
    const search = searchFrom(adjacency, from);
    stationNodes.forEach((to, station) => {
      const dist = to === undefined ? Infinity : (search.dist[to] ?? Infinity);
      if (Number.isFinite(dist)) candidates.push({ crew, station, dist, search });
    });
  });
  candidates.sort((a, b) => a.dist - b.dist || a.crew - b.crew || a.station - b.station);

  const usedCrew = new Set<number>();
  const usedStations = new Set<number>();
  const result: StationAssignment[] = [];
  for (const { crew, station, search } of candidates) {
    const to = stationNodes[station];
    if (to === undefined || usedCrew.has(crew) || usedStations.has(station)) continue;
    usedCrew.add(crew);
    usedStations.add(station);
    result.push({ crew, station, route: routeTo(nav, search, to) });
  }
  return result;
}
