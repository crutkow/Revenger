import { describe, expect, it } from 'vitest';
import type { NavGraph } from './blueprintTypes';
import { assignStations, nearestNavIndex, navAdjacency, routeTo, searchFrom } from './navigation';

/** A corridor of five nodes 16 px apart: 0 - 1 - 2 - 3 - 4, plus an isolated node 5. */
const nav: NavGraph = {
  nodes: [0, 1, 2, 3, 4, 5].map((i) => ({
    node: { x: i, y: 0 },
    x: i * 16,
    y: i === 5 ? 100 : 0,
  })),
  links: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
  ],
};

describe('nav search', () => {
  it('snaps positions to nodes', () => {
    expect(nearestNavIndex(nav, { x: 32, y: 0 })).toBe(2);
    expect(nearestNavIndex(nav, { x: 32.5, y: 0.5 })).toBe(2);
    expect(nearestNavIndex(nav, { x: 40, y: 0 })).toBeUndefined();
  });

  it('finds the shortest route and marks unreachable nodes', () => {
    const search = searchFrom(navAdjacency(nav), 0);
    expect(search.dist[3]).toBe(3);
    expect(search.dist[5]).toBe(Infinity);
    expect(routeTo(nav, search, 3).map((p) => p.x)).toEqual([0, 16, 32, 48]);
    expect(routeTo(nav, search, 0)).toEqual([{ x: 0, y: 0 }]);
  });
});

describe('assignStations', () => {
  it('gives each station to the closest crew member', () => {
    const result = assignStations(
      nav,
      [
        { x: 0, y: 0 },
        { x: 64, y: 0 },
      ],
      [
        { x: 48, y: 0 },
        { x: 16, y: 0 },
      ],
    );
    expect(result).toHaveLength(2);
    expect(result.find((a) => a.station === 0)?.crew).toBe(1);
    expect(result.find((a) => a.station === 1)?.crew).toBe(0);
    expect(result.find((a) => a.station === 0)?.route.at(-1)).toEqual({ x: 48, y: 0 });
  });

  it('assigns every crew member at most once', () => {
    const result = assignStations(
      nav,
      [{ x: 0, y: 0 }],
      [
        { x: 16, y: 0 },
        { x: 48, y: 0 },
      ],
    );
    expect(result).toEqual([{ crew: 0, station: 0, route: expect.any(Array) as unknown }]);
  });

  it('leaves crew standing on the station with a one point route', () => {
    const [assignment] = assignStations(nav, [{ x: 32, y: 0 }], [{ x: 32, y: 0 }]);
    expect(assignment?.route).toEqual([{ x: 32, y: 0 }]);
  });

  it('skips unreachable stations', () => {
    expect(assignStations(nav, [{ x: 0, y: 0 }], [{ x: 80, y: 100 }])).toEqual([]);
  });
});
