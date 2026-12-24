/**
 * @coreheist/rules: the single source of truth for the game's rules.
 *
 * Pure and deterministic. The client, the server and the simulator all import it;
 * none of them re-implements a rule.
 */
export const RULESET_VERSION = '0.1';

export { apply, canLeap, createMatch, moveBudget, moveLeft, RulesError, validateDeck, validateSquad } from './engine.ts';
export { Recorder, replayRecording } from './recording.ts';
export type { Recording } from './recording.ts';
export { pathTo, searchPaths, stepCost } from './movement.ts';
export type { PathNode } from './movement.ts';
export { attackForecast, leapOptions, moveOptions, threatTiles } from './plan.ts';
export type { AttackForecast, MoveOption } from './plan.ts';
export { view } from './view.ts';
export type { CoreView, EnemyView, MatchView, OwnUnitView } from './view.ts';
export { crosses, disjointRoutes, key, MapError, neighbours, parseBoard, same, steps, tileAt } from './board.ts';
export { lineOfSight, seenTiles } from './sight.ts';
export { isCatalogMap, MAP_POOL, MAPS } from './maps.ts';
export { GENERATED_PREFIX, generateMap, isGenerated } from './mapgen.ts';
export { CARD_IDS, CLASS_IDS, CLASSES, RULES } from './ruleset.ts';
export { callsign, CALLSIGN_COUNT, isCallsign } from './callsigns.ts';
export { isSignal, SIGNAL_IDS } from './signals.ts';
export type { SignalId } from './signals.ts';
export * from './types.ts';
