export const REDIS_STREAMS = {
	DRAWING_EVENTS: 'drawing:events',
	COMPLETED_DRAWING_EVENTS: 'drawing:completed',
} as const;

export const REDIS_CONSUMER_GROUPS = {
	PERSISTENCE: 'persistenceGroup',
	ONBOARDING: 'onboardingGroup',
} as const;

export const REDIS_CLIENTS = {
	MAIN: 'mainClient',
} as const;

export const REDIS_KEY_TYPES = {
	METADATA: 'metadata',
	CACHED_SNAPSHOT: 'cached:snapshot',
	INFLIGHT_AWAITING_PROCESSING: 'inflight-awaiting-processing',
	PERSISTED_AWAITING_SNAPSHOT: 'persisted-awaiting-snapshot',
	SNAPSHOTTED_AWAITING_PERSIST: 'snapshotted-awaiting-persist',
} as const;

export const REDIS_KEYS = {
	activeRooms: {
		// List of room IDs that need snapshot processing
		snapshotPendingActiveRooms: () => `snapshot:active:rooms`,

		// List of room IDs that need persistance processing
		persistencePendingActiveRooms: () => `persistance:active:rooms`,
	},

	roomData: {
		// Newly received data waiting for both persistence and snapshot
		inflightAwaitingProcessing: (roomId: string) =>
			`room:${roomId}:inflight-awaiting-processing`,

		// Persisted to DB, will be deleted once snapshotted
		persistedAwaitingSnapshot: (roomId: string) =>
			`room:${roomId}:persisted-awaiting-snapshot`,

		// Snapshotted but not yet persisted to DB
		snapshottedAwaitingPersist: (roomId: string) =>
			`room:${roomId}:snapshotted-awaiting-persist`,

		cachedSnapshots: (roomId: string) => `room:${roomId}:cached:snapshot`,
		roomMetaData: (roomId: string) => `room:${roomId}:metadata`,
	},
} as const;
