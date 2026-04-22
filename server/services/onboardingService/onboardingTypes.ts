export type OnboardingStage =
	| 'snapshots_only'
	| 'snapshots_and_persisted'
	| 'complete_with_inflight'
	| 'ERROR_MISMATCH';

export interface OnboardingDebugInfo {
	stage: OnboardingStage;
	totalEventCount: number;
	currentTotal: number;
	snapshotEventCount: number;
	snapshotPairCount: number;
	ttlSet: number;
	persistedEventCount: number;
	inflightEventCount: number;
	mismatch: number;
}

export type DebugArrayTuple = [
	stage: string,
	totalEventCount: number,
	currentTotal: number,
	snapshotEventCount: number,
	snapshotPairCount: number,
	ttlSet: number,
	persistedEventCount: number,
	inflightEventCount: number,
	mismatch: number,
];

export type OnboardingDataTuple = [
	metaDataExists: number,
	snapshots: string[],
	persistedNotSnapshotted: string[],
	inflightAwaitingProcessing: string[],
	debug: DebugArrayTuple,
];

export interface CacheMiss {
	key: string; // its a dynamic key derived using REDIS_KEYS.roomdata used for rehydrating the cache
	data: any;
}
